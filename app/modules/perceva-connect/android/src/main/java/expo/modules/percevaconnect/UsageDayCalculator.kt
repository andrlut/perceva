package expo.modules.percevaconnect

import android.annotation.TargetApi
import android.app.usage.UsageEvents
import android.app.usage.UsageEventsQuery
import android.app.usage.UsageStatsManager
import android.os.Build

/** Foreground time of one local day, already clipped to [startMs, endMs]. */
internal class DayUsage(
  /** Union of the foreground time of every app outside the excluded set. */
  val totalMs: Long,
  /** Per package, excluded set removed, only values > 0. */
  val perApp: Map<String, Long>,
  /**
   * The event history reaches back to before the day began (or begins at a
   * boot), so the system did not prune part of this day. False on the oldest
   * day the system still keeps: its numbers would be an undercount.
   */
  val covered: Boolean,
)

/**
 * Turns the raw UsageStats event stream into "minutes per app" and "minutes
 * on screen" for one local day. queryUsageStats(INTERVAL_DAILY) is NOT used on
 * purpose: it widens the window to whole UTC buckets and counts apps left
 * "resumed" with the screen off.
 *
 * Rules (when in doubt, count less):
 *  - a session opens on ACTIVITY_RESUMED and closes on ACTIVITY_PAUSED, with a
 *    per-package counter so split screen / two windows of one app don't close
 *    early. ACTIVITY_STOPPED is ignored: it can arrive after the NEXT resume.
 *  - screen off, keyguard shown and shutdown close every session (credited);
 *    a startup closes them uncredited (the end before the shutdown is unknown).
 *  - the query starts LOOKBACK_MS before midnight so an app already open at
 *    00:00 is caught; every interval is clipped to [startMs, endMs].
 *  - the total is the union of non-excluded sessions, so two apps side by
 *    side count once; the per-app numbers may add up to more than the total.
 */
internal object UsageDayCalculator {
  // By value, so the same code reads API 26..36: ACTIVITY_RESUMED (29+) shares
  // its value with MOVE_TO_FOREGROUND (<29), ACTIVITY_PAUSED with MOVE_TO_BACKGROUND.
  private const val RESUMED = 1
  private const val PAUSED = 2
  private const val SCREEN_NON_INTERACTIVE = 16 // API 28+
  private const val KEYGUARD_SHOWN = 17 // API 28+
  private const val DEVICE_SHUTDOWN = 26 // API 29+
  private const val DEVICE_STARTUP = 27 // API 29+

  /** How far before midnight the query starts, to see the app open across 00:00. */
  const val LOOKBACK_MS = 12L * 60 * 60 * 1000

  /** A startup this close to the first event means the history begins at a boot, not at a prune. */
  private const val BOOT_SLACK_MS = 10L * 60 * 1000

  /**
   * Events in [fromMs, toMs]. null = the framework gave no result (AOSP returns
   * an empty list instead; the real "locked since boot" guard is the
   * isUserUnlocked check in PercevaConnectModule.dayUsage).
   */
  @Suppress("DEPRECATION")
  fun query(usm: UsageStatsManager, fromMs: Long, toMs: Long): UsageEvents? {
    if (Build.VERSION.SDK_INT >= 35) {
      try {
        return queryWithEventsQuery(usm, fromMs, toMs)
      } catch (_: LinkageError) {
        // An OEM image without the API 35 class: the long-standing overload below works everywhere.
      }
    }
    // queryEvents(long, long) is only marked for deprecation in a future SDK
    // (API level 10000); on every released level it is the supported call.
    return usm.queryEvents(fromMs, toMs)
  }

  /**
   * Android 15+ overload. No event-type filter on purpose: the coverage check
   * below needs the system's steady background events (bucket changes, flushes)
   * to tell "nobody touched the phone before midnight" from "pruned history".
   */
  @TargetApi(35)
  private fun queryWithEventsQuery(usm: UsageStatsManager, fromMs: Long, toMs: Long): UsageEvents? =
    usm.queryEvents(UsageEventsQuery.Builder(fromMs, toMs).build())

  fun compute(events: UsageEvents, startMs: Long, endMs: Long, excluded: Set<String>): DayUsage {
    val perApp = HashMap<String, Long>()
    val openCount = HashMap<String, Int>() // package -> activities currently RESUMED
    val openSince = HashMap<String, Long>() // package -> start of the open session
    val seen = HashSet<String>() // packages with any RESUMED/PAUSED in the window
    var blackoutSeen = false
    var foregroundOpen = 0 // non-excluded packages with an open session
    var foregroundSince = 0L
    var total = 0L
    var anyEvent = false
    var firstTs = 0L
    var historyStartsAtBoot = false

    fun clip(from: Long, to: Long): Long = maxOf(0L, minOf(to, endMs) - maxOf(from, startMs))

    fun credit(pkg: String, from: Long, to: Long) {
      val d = clip(from, to)
      if (d > 0) perApp[pkg] = (perApp[pkg] ?: 0L) + d
    }

    fun closeAll(ts: Long, keep: Boolean) {
      if (keep) {
        for ((pkg, since) in openSince) credit(pkg, since, ts)
        if (foregroundOpen > 0) total += clip(foregroundSince, ts)
      }
      openSince.clear()
      openCount.clear()
      foregroundOpen = 0
      blackoutSeen = true
    }

    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      if (!events.getNextEvent(event)) break
      val ts = event.timeStamp
      if (!anyEvent) {
        anyEvent = true
        firstTs = ts
      }
      if (ts > endMs) break
      val pkg: String? = event.packageName
      when (event.eventType) {
        RESUMED -> if (pkg != null) {
          val count = openCount[pkg] ?: 0
          if (count == 0) {
            openSince[pkg] = ts
            if (pkg !in excluded) {
              if (foregroundOpen == 0) foregroundSince = ts
              foregroundOpen++
            }
          }
          openCount[pkg] = count + 1
          seen.add(pkg)
        }

        PAUSED -> if (pkg != null) {
          val count = openCount[pkg] ?: 0
          if (count > 1) {
            openCount[pkg] = count - 1
          } else if (count == 1) {
            openCount.remove(pkg)
            openSince.remove(pkg)?.let { since -> credit(pkg, since, ts) }
            if (pkg !in excluded && foregroundOpen > 0) {
              foregroundOpen--
              if (foregroundOpen == 0) total += clip(foregroundSince, ts)
            }
          } else if (pkg !in seen && !blackoutSeen && ts > startMs) {
            // Orphan PAUSED: in front since before the lookback and the screen never
            // went off in between. Credited to the app only; adding it to the total
            // would be a guess.
            credit(pkg, startMs, ts)
          }
          seen.add(pkg)
        }

        SCREEN_NON_INTERACTIVE, KEYGUARD_SHOWN, DEVICE_SHUTDOWN -> closeAll(ts, keep = true)

        DEVICE_STARTUP -> {
          closeAll(ts, keep = false)
          if (ts - firstTs <= BOOT_SLACK_MS) historyStartsAtBoot = true
        }
      }
    }

    // Still in front when the window ends (today: usually Perceva itself, open while
    // reading). endMs is min(next midnight, now), so this never counts the future.
    for ((pkg, since) in openSince) credit(pkg, since, endMs)
    if (foregroundOpen > 0) total += clip(foregroundSince, endMs)

    val apps = HashMap<String, Long>()
    for ((pkg, ms) in perApp) {
      if (ms > 0 && pkg !in excluded) apps[pkg] = ms
    }
    val covered = anyEvent && (firstTs <= startMs || historyStartsAtBoot)
    return DayUsage(totalMs = total, perApp = apps, covered = covered)
  }
}
