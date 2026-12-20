package expo.modules.percevaconnect

import android.content.Context
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.IOException
import java.time.LocalDate
import java.util.TreeMap

/** A finished, fully covered day as it was computed. */
internal class CachedDay(val totalMs: Long, val perApp: Map<String, Long>)

/**
 * Finished days, kept on the device. The system keeps usage events for only a
 * few days, so without this the week view would empty out by itself.
 *
 * - Lives in noBackupFilesDir: out of Android Auto Backup (Expo leaves
 *   allowBackup on), so usage never reaches the person's Google Drive backup.
 * - Only PAST days whose history was complete are written; today never is.
 * - At most MAX_DAYS days, the oldest dropped first.
 * - Never read without usage access: the module checks access before touching it.
 *
 * Calls arrive on the single expo.modules AsyncFunction thread; @Synchronized
 * is belt and braces.
 */
internal class UsageDayCache(context: Context) {
  private val file = AtomicFile(File(context.noBackupFilesDir, FILE_NAME))
  private var days: TreeMap<String, CachedDay>? = null

  @Synchronized
  fun get(dateKey: String): CachedDay? = load()[dateKey]

  @Synchronized
  fun put(dateKey: String, day: CachedDay, today: LocalDate) {
    val map = load()
    map[dateKey] = day
    // 'YYYY-MM-DD' keys sort chronologically as plain strings.
    map.headMap(today.minusDays(MAX_DAYS.toLong()).toString()).clear()
    while (map.size > MAX_DAYS) map.pollFirstEntry()
    save(map)
  }

  /** Forget every stored day (the person disconnected screen time or revoked consent). */
  @Synchronized
  fun clear() {
    days = TreeMap()
    file.delete()
  }

  private fun load(): TreeMap<String, CachedDay> {
    days?.let { return it }
    val map = TreeMap<String, CachedDay>()
    try {
      val root = JSONObject(String(file.readFully(), Charsets.UTF_8))
      if (root.optInt("v") == FORMAT_VERSION) {
        val stored = root.optJSONObject("days")
        if (stored != null) {
          val keys = stored.keys()
          while (keys.hasNext()) {
            val key = keys.next()
            val o = stored.optJSONObject(key) ?: continue
            val apps = HashMap<String, Long>()
            val a = o.optJSONObject("a")
            if (a != null) {
              val pkgs = a.keys()
              while (pkgs.hasNext()) {
                val pkg = pkgs.next()
                val ms = a.optLong(pkg)
                if (ms > 0) apps[pkg] = ms
              }
            }
            map[key] = CachedDay(o.optLong("t"), apps)
          }
        }
      }
    } catch (_: FileNotFoundException) {
      // First run: nothing stored yet.
    } catch (_: Exception) {
      // Unreadable (partial write from an old build, manual edit): start over
      // rather than serve numbers we can't trust.
      file.delete()
      map.clear()
    }
    days = map
    return map
  }

  private fun save(map: TreeMap<String, CachedDay>) {
    val stored = JSONObject()
    for ((key, day) in map) {
      val apps = JSONObject()
      for ((pkg, ms) in day.perApp) apps.put(pkg, ms)
      stored.put(key, JSONObject().put("t", day.totalMs).put("a", apps))
    }
    val root = JSONObject().put("v", FORMAT_VERSION).put("days", stored)
    var out: FileOutputStream? = null
    try {
      out = file.startWrite()
      out.write(root.toString().toByteArray(Charsets.UTF_8))
      file.finishWrite(out)
    } catch (_: IOException) {
      // Disk full or similar: the day is recomputed next time while the system
      // still has its events. Never fatal for the read that triggered it.
      if (out != null) file.failWrite(out)
    }
  }

  private companion object {
    const val FILE_NAME = "perceva-connect-usage-days.json"
    const val FORMAT_VERSION = 1
    const val MAX_DAYS = 40
  }
}
