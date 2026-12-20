import DeviceActivity
import FamilyControls
import ManagedSettings
import SwiftUI

// The Screen Time report extension of Perceva (iOS 16+).
//
// iOS asks this extension to draw the view the app embeds through
// DeviceActivityReport (modules/perceva-screen-time, ScreenTimeReportHostView).
// Apple runs it in a sandbox with no network and no way to write anything out,
// so the minutes computed here live and die here: they never reach the app's
// JS, our server or any AI (DPLA 3.3.3(P) forbids moving them anyway). Keep it
// that way: no logging of durations, no attempts to persist them.
//
// It can't read the app's i18n or theme either: texts are pt/en below, picked
// by the context name, and the look is fixed (light text on the dark app).
// Changing anything in this folder needs a new native build; OTA can't reach it.

// MARK: - Contexts (keep in sync with ReportContent in ScreenTimeReportHostView.swift)

extension DeviceActivityReport.Context {
  static let percevaTodayPT = Self("perceva.today.pt")
  static let percevaTodayEN = Self("perceva.today.en")
}

@main
struct PercevaScreenTimeReport: DeviceActivityReportExtension {
  var body: some DeviceActivityReportScene {
    TodayReportScene(context: .percevaTodayPT, lang: .pt) { model in
      TodayReportView(model: model)
    }
    TodayReportScene(context: .percevaTodayEN, lang: .en) { model in
      TodayReportView(model: model)
    }
  }
}

// MARK: - Language

enum ReportLang {
  case pt
  case en

  var totalCaption: String {
    return self == .en ? "Screen time" : "Tempo de tela"
  }

  var pickedCaption: String {
    return self == .en ? "Apps you picked" : "Apps que você escolheu"
  }

  var pickedNoUse: String {
    return self == .en ? "Not used on this day." : "Sem uso neste dia."
  }
}

// MARK: - Picked apps (read-only here)

/// Reads what the app saved (modules/perceva-screen-time/ios/real/SelectionStore.swift).
/// Same key, same group: group.<app bundle id>, and this extension's bundle id
/// is <app bundle id>.ScreenTimeReport (expo-target.config.js).
enum PickedSelection {
  static let key = "perceva.screenTime.selection.v1"

  static var appGroup: String {
    let suffix = ".ScreenTimeReport"
    let ownId = Bundle.main.bundleIdentifier ?? ""
    let appId = ownId.hasSuffix(suffix) ? String(ownId.dropLast(suffix.count)) : ownId
    return "group." + appId
  }

  static func load() -> FamilyActivitySelection {
    guard let data = UserDefaults(suiteName: appGroup)?.data(forKey: key),
          let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    else {
      return FamilyActivitySelection()
    }
    return selection
  }
}

// MARK: - Scene

struct PickedAppTime: Identifiable {
  let token: ApplicationToken
  let seconds: TimeInterval

  var id: ApplicationToken {
    return token
  }
}

struct TodayReportModel {
  let lang: ReportLang
  var totalSeconds: TimeInterval = 0
  var hasSelection = false
  var apps: [PickedAppTime] = []
}

struct TodayReportScene: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context
  let lang: ReportLang
  let content: (TodayReportModel) -> TodayReportView

  /// The extension has a tight memory ceiling (~100 MB reported); a short
  /// list is all the card needs.
  private static let maxApps = 12

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> TodayReportModel {
    let picked = PickedSelection.load()
    var model = TodayReportModel(lang: lang)
    model.hasSelection = !picked.applicationTokens.isEmpty || !picked.categoryTokens.isEmpty
    var perApp: [ApplicationToken: TimeInterval] = [:]

    for await activity in data {
      for await segment in activity.activitySegments {
        // Total of the day: every app, every category.
        model.totalSeconds += segment.totalActivityDuration
        if !model.hasSelection {
          continue
        }
        for await category in segment.categories {
          // Picking a whole category picks every app in it; the picker can
          // also turn two apps of one category into the category (iOS 26).
          var categoryPicked = false
          if let categoryToken = category.category.token {
            categoryPicked = picked.categoryTokens.contains(categoryToken)
          }
          for await usage in category.applications {
            guard let token = usage.application.token else {
              continue
            }
            if categoryPicked || picked.applicationTokens.contains(token) {
              perApp[token, default: 0] += usage.totalActivityDuration
            }
          }
        }
      }
    }

    let sorted = perApp
      .map { PickedAppTime(token: $0.key, seconds: $0.value) }
      .sorted { $0.seconds > $1.seconds }
    model.apps = Array(sorted.prefix(TodayReportScene.maxApps))
    return model
  }
}

// MARK: - View

enum ReportPalette {
  static let text = Color.white
  static let muted = Color.white.opacity(0.62)
  static let divider = Color.white.opacity(0.12)
}

enum DurationText {
  /// "0 min", "45 min", "2 h", "2 h 15 min" — the same in pt and en.
  static func format(_ seconds: TimeInterval) -> String {
    let minutes = max(0, Int(seconds / 60))
    let hours = minutes / 60
    let rest = minutes % 60
    if hours == 0 {
      return "\(rest) min"
    }
    if rest == 0 {
      return "\(hours) h"
    }
    return "\(hours) h \(rest) min"
  }
}

struct TodayReportView: View {
  let model: TodayReportModel

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      VStack(alignment: .leading, spacing: 2) {
        Text(model.lang.totalCaption)
          .font(.footnote)
          .foregroundColor(ReportPalette.muted)
        Text(DurationText.format(model.totalSeconds))
          .font(.system(size: 34, weight: .bold, design: .rounded))
          .foregroundColor(ReportPalette.text)
      }

      if model.hasSelection {
        Rectangle()
          .fill(ReportPalette.divider)
          .frame(height: 1)
        Text(model.lang.pickedCaption)
          .font(.footnote)
          .foregroundColor(ReportPalette.muted)
        if model.apps.isEmpty {
          Text(model.lang.pickedNoUse)
            .font(.subheadline)
            .foregroundColor(ReportPalette.muted)
        } else {
          ForEach(model.apps) { app in
            HStack(spacing: 10) {
              Label(app.token)
                .labelStyle(.titleAndIcon)
                .font(.subheadline)
                .foregroundColor(ReportPalette.text)
                .lineLimit(1)
              Spacer(minLength: 8)
              Text(DurationText.format(app.seconds))
                .font(.subheadline.monospacedDigit())
                .foregroundColor(ReportPalette.text)
            }
          }
        }
      }

      Spacer(minLength: 0)
    }
    .padding(16)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Color.clear)
    .environment(\.colorScheme, .dark)
  }
}
