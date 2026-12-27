package expo.modules.percevaconnect

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.os.UserManager
import android.provider.Settings
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeParseException
import java.util.concurrent.Executors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel

internal class NoUsageAccessException :
  CodedException("ERR_NO_USAGE_ACCESS", "Usage access is not granted", null)

internal class UserLockedException :
  CodedException("ERR_USER_LOCKED", "The device has not been unlocked since boot", null)

internal class BadDateException :
  CodedException("ERR_BAD_DATE", "Expected a local date as YYYY-MM-DD", null)

internal class NoContextException :
  CodedException("ERR_NO_CONTEXT", "The Android context is not available", null)

/**
 * Conectividades on Android, the parts no library does: the day's screen time
 * from UsageStats (see UsageDayCalculator), the apps' names and icons for the
 * picker, and the Health Connect privacy activity (manifest only).
 *
 * Everything stays on the device. Nothing in here logs values, minutes or
 * package names: they are personal data (the inventory of apps counts as
 * sensitive on the Play).
 *
 * Reached from JS only through requireOptionalNativeModule('PercevaConnect')
 * (modules/perceva-connect/index.ts), so binaries without it keep working.
 */
class PercevaConnectModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw NoContextException()

  private var cacheInstance: UsageDayCache? = null
  private val cache: UsageDayCache
    get() = cacheInstance ?: UsageDayCache(context).also { cacheInstance = it }

  private var catalogInstance: AppCatalog? = null
  private val catalog: AppCatalog
    get() = catalogInstance ?: AppCatalog(context).also { catalogInstance = it }

  /**
   * The heavy reads (a day of usage events, icons, the launcher list) run on
   * a thread of their own: Expo's default queue is ONE thread shared by every
   * module, and a first load asks for ~15 days at once. One thread keeps the
   * lazy cache/catalog creation and the order of the calls safe.
   */
  private val usageDispatcher = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
  private val usageScope = CoroutineScope(usageDispatcher + SupervisorJob())

  override fun definition() = ModuleDefinition {
    Name("PercevaConnect")

    AsyncFunction<Boolean>("hasUsageAccess") {
      hasUsageAccess(context)
    }

    // Main thread: it starts an activity from the current one.
    AsyncFunction<Boolean>("openUsageAccessSettings") {
      openUsageAccessSettings()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("getDayUsage") { date: String ->
      dayUsage(date)
    }.runOnQueue(usageScope)

    AsyncFunction("getAppsInfo") { packages: List<String> ->
      catalog.appsInfo(packages)
    }.runOnQueue(usageScope)

    AsyncFunction<List<Map<String, Any?>>>("listLaunchableApps") {
      catalog.launchableApps()
    }.runOnQueue(usageScope)

    AsyncFunction<Unit>("clearUsageCache") {
      cache.clear()
    }.runOnQueue(usageScope)

    OnDestroy {
      usageScope.cancel()
      usageDispatcher.close()
    }
  }

  // ---------------------------------------------------------------------------
  // Access
  // ---------------------------------------------------------------------------

  /**
   * The "Acesso ao uso" special access lives in AppOps. MODE_DEFAULT means the
   * op defers to the manifest permission, which is how UsageStatsService itself
   * decides.
   */
  private fun hasUsageAccess(ctx: Context): Boolean {
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = usageOpMode(ops, ctx.packageName)
    return if (mode == AppOpsManager.MODE_DEFAULT) {
      ctx.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) ==
        PackageManager.PERMISSION_GRANTED
    } else {
      mode == AppOpsManager.MODE_ALLOWED
    }
  }

  @Suppress("DEPRECATION")
  private fun usageOpMode(ops: AppOpsManager, pkg: String): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), pkg)
    } else {
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), pkg)
    }

  /**
   * Opens Settings › Acesso ao uso. Android 10+ AOSP Settings accepts
   * "package:<pkg>" and lands on Perceva's own switch (undocumented; OEMs may
   * ignore it), otherwise the plain list. Started from the current activity
   * when there is one, so the page joins Perceva's task and Back returns to
   * the app; without one, from the app context with NEW_TASK.
   * Returns false only when no settings page could be opened.
   */
  private fun openUsageAccessSettings(): Boolean {
    val ctx = context
    val activity = appContext.currentActivity

    fun launch(intent: Intent): Boolean =
      try {
        if (activity != null) {
          activity.startActivity(intent)
        } else {
          ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        true
      } catch (_: ActivityNotFoundException) {
        false
      } catch (_: SecurityException) {
        false
      }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
      launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + ctx.packageName)))
    ) {
      return true
    }
    return launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
  }

  // ---------------------------------------------------------------------------
  // The day
  // ---------------------------------------------------------------------------

  /**
   * One local calendar day ('YYYY-MM-DD' in the device's time zone):
   * [local midnight, min(next midnight, now)].
   *
   *  complete = the day is over (the number won't change).
   *  known    = false when the system no longer holds that day's events (or
   *             holds only part of it) and the cache doesn't have it; the
   *             totals are then 0 and must be read as "no data", never as 0.
   *             Today is always known.
   */
  private fun dayUsage(date: String): Map<String, Any?> {
    val ctx = context
    val day = try {
      LocalDate.parse(date)
    } catch (_: DateTimeParseException) {
      throw BadDateException()
    }
    if (!hasUsageAccess(ctx)) throw NoUsageAccessException()

    val zone = ZoneId.systemDefault()
    val startMs = day.atStartOfDay(zone).toInstant().toEpochMilli()
    val nextMidnightMs = day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
    val now = System.currentTimeMillis()

    if (startMs >= now) return dayResult(date, 0L, emptyMap(), complete = false, known = false)
    val complete = nextMidnightMs <= now

    if (complete) {
      cache.get(date)?.let { cached ->
        return dayResult(date, cached.totalMs, cached.perApp, complete = true, known = true)
      }
    }

    val userManager = ctx.getSystemService(Context.USER_SERVICE) as? UserManager
    if (userManager != null && !userManager.isUserUnlocked) throw UserLockedException()

    val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: throw NoUsageAccessException()
    val endMs = minOf(nextMidnightMs, now)
    val queryStart = maxOf(0L, startMs - UsageDayCalculator.LOOKBACK_MS)
    val events = UsageDayCalculator.query(usm, queryStart, endMs) ?: throw UserLockedException()
    val usage = UsageDayCalculator.compute(events, startMs, endMs, catalog.excludedFromTotals())

    val known = !complete || usage.covered
    if (!known) return dayResult(date, 0L, emptyMap(), complete = true, known = false)

    if (complete) {
      cache.put(date, CachedDay(usage.totalMs, usage.perApp), LocalDate.now(zone))
    }
    return dayResult(date, usage.totalMs, usage.perApp, complete, known = true)
  }

  private fun dayResult(
    date: String,
    totalMs: Long,
    perApp: Map<String, Long>,
    complete: Boolean,
    known: Boolean,
  ): Map<String, Any?> =
    mapOf(
      "date" to date,
      "totalMs" to totalMs.toDouble(),
      "apps" to perApp.entries
        .sortedByDescending { it.value }
        .map { mapOf("packageName" to it.key, "ms" to it.value.toDouble()) },
      "complete" to complete,
      "known" to known,
    )
}
