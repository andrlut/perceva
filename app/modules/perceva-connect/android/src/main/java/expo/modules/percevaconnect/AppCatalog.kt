package expo.modules.percevaconnect

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.os.Build
import android.util.Base64
import android.util.LruCache
import java.io.ByteArrayOutputStream

/** Name + small icon of one installed app, as the picker and the day list show it. */
internal class AppEntry(val label: String, val iconBase64: String?)

/**
 * What the PackageManager knows about other apps: labels, icons, launchers.
 * Every lookup here depends on package visibility, which the module manifest
 * opens with <queries> MAIN/LAUNCHER and MAIN/HOME. An app outside both (no
 * drawer icon: system services, overlays) can't be named; the JS falls back
 * to its package name.
 */
internal class AppCatalog(private val context: Context) {
  private val pm: PackageManager
    get() = context.packageManager

  // Icons are the heavy part (a few KB each as base64); keep them for the
  // process lifetime so reopening the screen doesn't re-render them.
  private val entries = LruCache<String, AppEntry>(MAX_CACHED_APPS)

  /**
   * Packages whose foreground time is NOT app time: every launcher (time on
   * the home screen), System UI (shade, lock screen) and the framework's own
   * "android" package (chooser, system dialogs). Left out of the total and of
   * the per-app list.
   */
  fun excludedFromTotals(): Set<String> {
    val out = HashSet<String>()
    out.addAll(ALWAYS_EXCLUDED)
    for (ri in queryActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))) {
      // Settings ships a fallback HOME activity (priority -1000) that only runs
      // while the device boots; time in Settings is real app time.
      if (ri.priority < 0) continue
      val pkg = ri.activityInfo?.packageName ?: continue
      out.add(pkg)
    }
    out.remove(SETTINGS_PACKAGE)
    out.remove(context.packageName)
    return out
  }

  /**
   * Apps with an icon in the drawer, one entry per package, without Perceva
   * itself and without launchers. Labels only: icons for ~150 apps would be
   * megabytes across the bridge in one call, so the JS fetches them in
   * batches through [appsInfo].
   */
  fun launchableApps(): List<Map<String, Any?>> {
    val excluded = excludedFromTotals()
    val self = context.packageName
    val labels = LinkedHashMap<String, String>()
    for (ri in queryActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER))) {
      val activity = ri.activityInfo ?: continue
      val pkg = activity.packageName ?: continue
      if (pkg == self || pkg in excluded || labels.containsKey(pkg)) continue
      val label = cleanLabel(
        try {
          pm.getApplicationLabel(activity.applicationInfo)
        } catch (_: Exception) {
          ri.loadLabel(pm)
        },
        pkg,
      )
      labels[pkg] = label
    }
    return labels.map { (pkg, label) -> mapOf("packageName" to pkg, "label" to label) }
  }

  /** Label + PNG icon (base64, ICON_PX square) per package; null fields when not visible/installed. */
  fun appsInfo(packages: List<String>): List<Map<String, Any?>> =
    packages.asSequence().distinct().take(MAX_BATCH).map { pkg ->
      val entry = entries.get(pkg) ?: resolve(pkg)?.also { entries.put(pkg, it) }
      mapOf(
        "packageName" to pkg,
        "label" to entry?.label,
        "icon" to entry?.iconBase64,
      )
    }.toList()

  private fun resolve(pkg: String): AppEntry? {
    val info = try {
      applicationInfo(pkg)
    } catch (_: PackageManager.NameNotFoundException) {
      // Uninstalled since, or hidden by package visibility.
      return null
    }
    val label = cleanLabel(pm.getApplicationLabel(info), pkg)
    val icon = try {
      renderIcon(pm.getApplicationIcon(info))
    } catch (_: Exception) {
      null
    }
    return AppEntry(label, icon)
  }

  @Suppress("DEPRECATION")
  private fun applicationInfo(pkg: String): ApplicationInfo =
    if (Build.VERSION.SDK_INT >= 33) {
      pm.getApplicationInfo(pkg, PackageManager.ApplicationInfoFlags.of(0L))
    } else {
      pm.getApplicationInfo(pkg, 0)
    }

  @Suppress("DEPRECATION")
  private fun queryActivities(intent: Intent): List<ResolveInfo> =
    try {
      if (Build.VERSION.SDK_INT >= 33) {
        pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
      } else {
        pm.queryIntentActivities(intent, 0)
      }
    } catch (_: Exception) {
      // A dead package-manager binder must not take the whole read down.
      emptyList()
    }

  /**
   * Draws any drawable (adaptive icons included) into a small square PNG.
   * The drawable may be shared with other users of the same resources, so its
   * bounds are restored after drawing.
   */
  private fun renderIcon(drawable: Drawable): String? {
    val bitmap = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    return try {
      val previous = drawable.copyBounds()
      drawable.setBounds(0, 0, ICON_PX, ICON_PX)
      drawable.draw(Canvas(bitmap))
      drawable.setBounds(previous)
      val out = ByteArrayOutputStream()
      if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)) {
        null
      } else {
        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
      }
    } catch (_: Exception) {
      null
    } finally {
      bitmap.recycle()
    }
  }

  private fun cleanLabel(raw: CharSequence?, pkg: String): String =
    raw?.toString()?.trim()?.takeIf { it.isNotEmpty() } ?: pkg

  private companion object {
    /** ~27 dp on a 3x screen: sharp in a list row, ~3-8 KB per icon as base64. */
    const val ICON_PX = 80
    const val MAX_CACHED_APPS = 400
    const val MAX_BATCH = 200
    const val SETTINGS_PACKAGE = "com.android.settings"
    val ALWAYS_EXCLUDED = setOf(
      "android",
      "com.android.systemui",
      // Default launchers of the most common phones, in case the HOME query is
      // filtered on some image: Samsung One UI Home and Pixel Launcher.
      "com.sec.android.app.launcher",
      "com.google.android.apps.nexuslauncher",
    )
  }
}
