import ExpoModulesCore
import FamilyControls
import UIKit

/**
 * Screen Time on iPhone — compiled only with PERCEVA_SCREEN_TIME_IOS=1
 * (PercevaScreenTime.podspec). The stub in ../stub has the same surface.
 *
 * What crosses to JS, on purpose, is only: whether the feature exists here,
 * the authorization status and HOW MANY apps/categories are picked. Minutes
 * never do: Apple keeps them inside the DeviceActivityReport extension
 * (read-only sandbox), and DPLA 3.3.3(P) forbids moving them off the device.
 *
 * Everything that touches FamilyControls or UIKit runs inside
 * `Task { @MainActor in }`: AuthorizationCenter is an ObservableObject driving
 * system UI, and newer SDKs annotate it for the main actor.
 */
public class PercevaScreenTimeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PercevaScreenTime")

    // This binary carries the real implementation (built with the switch on).
    Constant("isEnabled") { true }

    // DeviceActivityReport and requestAuthorization(for: .individual) are iOS 16+;
    // the app itself still runs from iOS 15.1.
    Constant("osSupported") { () -> Bool in
      if #available(iOS 16.0, *) {
        return true
      }
      return false
    }

    AsyncFunction("authorizationStatus") { (promise: Promise) in
      // Assigned to `_` so this closure returns Void (a bare `Task {}` would be
      // its implicit return value).
      _ = Task { @MainActor in
        promise.resolve(ScreenTimeAuthorization.status())
      }
    }

    // Shows the system sheet (Face ID / passcode the first time). A cancel or
    // a refusal is not an error for us: the status afterwards says what happened.
    AsyncFunction("requestAuthorization") { (promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve("unavailable")
        return
      }
      Task { @MainActor in
        do {
          try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        } catch {
          // Cancelled, Screen Time off, restricted device: fall through to the status.
        }
        promise.resolve(ScreenTimeAuthorization.status())
      }
    }

    // Presents Apple's picker; resolves with the number picked (0 = nothing).
    AsyncFunction("pickApps") { (lang: String, promise: Promise) in
      guard #available(iOS 16.0, *) else {
        promise.resolve(SelectionStore.pickedCount())
        return
      }
      Task { @MainActor in
        guard let presenter = self.appContext?.utilities?.currentViewController() else {
          promise.resolve(SelectionStore.pickedCount())
          return
        }
        PickerPresenter.present(from: presenter, lang: lang) { picked in
          if let picked = picked {
            SelectionStore.save(picked)
          }
          promise.resolve(SelectionStore.pickedCount())
        }
      }
    }

    AsyncFunction("pickedCount") { () -> Int in
      return SelectionStore.pickedCount()
    }

    // Forgets the picked apps (the person turned the source off in Perceva).
    // Revoking the Screen Time authorization itself is done in iOS Settings.
    AsyncFunction("clearSelection") { () -> Int in
      SelectionStore.clear()
      return 0
    }

    View(ScreenTimeReportHostView.self) {
      Prop("lang") { (view: ScreenTimeReportHostView, value: String?) in
        view.lang = value == "en" ? "en" : "pt"
      }
      Prop("dayKey") { (view: ScreenTimeReportHostView, value: String?) in
        view.dayKey = value ?? ""
      }
      OnViewDidUpdateProps { (view: ScreenTimeReportHostView) in
        view.refresh()
      }
    }
  }
}

enum ScreenTimeAuthorization {
  @MainActor
  static func status() -> String {
    let status = AuthorizationCenter.shared.authorizationStatus
    switch status {
    case .notDetermined:
      return "notDetermined"
    case .denied:
      return "denied"
    case .approved:
      return "approved"
    @unknown default:
      // iOS 26.4 added .approvedWithDataAccess (EU export), still an approval.
      return String(describing: status).hasPrefix("approved") ? "approved" : "denied"
    }
  }
}
