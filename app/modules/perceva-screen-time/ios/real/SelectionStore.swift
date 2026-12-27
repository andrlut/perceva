import FamilyControls
import Foundation

/**
 * The apps/categories the person picked, as Apple's opaque tokens
 * (FamilyActivitySelection is Codable). JS never sees them: it only gets the
 * count. They live in the App Group so the report extension can draw the time
 * of each picked app.
 *
 * Only the APP writes. Apple runs the report extension in a read-only sandbox
 * (writes to the group fail silently there), so the extension just reads this
 * key. Keep `key` and the group rule in sync with
 * app/targets/screen-time-report/PercevaScreenTimeReport.swift.
 */
enum SelectionStore {
  static let key = "perceva.screenTime.selection.v1"

  /// group.<app bundle id>, written into Info.plist by app.config.ts.
  static var appGroup: String {
    if let group = Bundle.main.object(forInfoDictionaryKey: "PercevaAppGroup") as? String, !group.isEmpty {
      return group
    }
    return "group." + (Bundle.main.bundleIdentifier ?? "")
  }

  private static var defaults: UserDefaults? {
    return UserDefaults(suiteName: appGroup)
  }

  static func load() -> FamilyActivitySelection {
    guard let data = defaults?.data(forKey: key),
          let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    else {
      return FamilyActivitySelection()
    }
    return selection
  }

  static func save(_ selection: FamilyActivitySelection) {
    guard let data = try? JSONEncoder().encode(selection) else {
      return
    }
    defaults?.set(data, forKey: key)
  }

  static func clear() {
    defaults?.removeObject(forKey: key)
  }

  /// Apps + categories. Websites are not counted: the report doesn't draw them.
  static func pickedCount() -> Int {
    let selection = load()
    return selection.applicationTokens.count + selection.categoryTokens.count
  }
}
