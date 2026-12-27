import DeviceActivity
import ExpoModulesCore
import SwiftUI
import UIKit

/**
 * What the host asks the extension to draw. The context name carries the
 * language because the extension can't read the app's i18n settings; keep the
 * two names in sync with app/targets/screen-time-report/PercevaScreenTimeReport.swift.
 */
@available(iOS 16.0, *)
enum ReportContent {
  static func make(lang: String, dayKey: String) -> AnyView {
    let context = DeviceActivityReport.Context(lang == "en" ? "perceva.today.en" : "perceva.today.pt")
    let filter = DeviceActivityFilter(
      segment: .daily(during: dayInterval(for: dayKey)),
      users: .all,
      devices: .init([.iPhone])
    )
    return AnyView(
      DeviceActivityReport(context, filter: filter)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.clear)
    )
  }

  /// The local calendar day of 'YYYY-MM-DD'; today when the key is missing or malformed.
  static func dayInterval(for dayKey: String) -> DateInterval {
    let calendar = Calendar.current
    var start = calendar.startOfDay(for: Date())
    let parts = dayKey.split(separator: "-").compactMap { Int($0) }
    if parts.count == 3,
       let parsed = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) {
      start = calendar.startOfDay(for: parsed)
    }
    let end = calendar.date(byAdding: .day, value: 1, to: start) ?? start.addingTimeInterval(86_400)
    return DateInterval(start: start, end: end)
  }
}

/**
 * Native view that embeds Apple's DeviceActivityReport. The report is a remote
 * view rendered by OUR extension in Apple's sandbox: this process never sees
 * a single minute, it only says which day and which language to draw.
 *
 * The remote content doesn't tell RN its height, so the RN side gives this
 * view a fixed height (components/connect/ScreenTimeReportView.tsx). One
 * report per screen: the community reports crashes with 3+ on screen.
 */
final class ScreenTimeReportHostView: ExpoView {
  var lang = "pt"
  var dayKey = ""

  private var renderedKey: String?
  private var hosting: UIViewController?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    clipsToBounds = true
  }

  /// Runs after every batch of prop updates; rebuilds only when day or language changed.
  func refresh() {
    guard #available(iOS 16.0, *) else {
      return
    }
    let key = lang + "|" + dayKey
    if key == renderedKey {
      return
    }
    renderedKey = key
    let content = ReportContent.make(lang: lang, dayKey: dayKey)

    if let existing = hosting as? UIHostingController<AnyView> {
      existing.rootView = content
      return
    }

    let controller = UIHostingController(rootView: content)
    controller.view.backgroundColor = .clear
    // The app is dark; the extension inherits this trait.
    controller.overrideUserInterfaceStyle = .dark
    controller.view.frame = bounds
    controller.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    hosting = controller
    addSubview(controller.view)
    attachToParentController()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      if hosting == nil {
        refresh()
      }
      attachToParentController()
    } else {
      detachFromParentController()
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    hosting?.view.frame = bounds
  }

  // UIHostingController needs a parent view controller for its lifecycle
  // (appearance, trait changes) — same containment the SwiftUI views of
  // ExpoModulesCore do.
  private func attachToParentController() {
    guard let controller = hosting, controller.parent == nil, window != nil,
          let parent = enclosingViewController(),
          !(parent is UINavigationController)
    else {
      return
    }
    parent.addChild(controller)
    controller.didMove(toParent: parent)
  }

  private func detachFromParentController() {
    guard let controller = hosting, controller.parent != nil else {
      return
    }
    controller.willMove(toParent: nil)
    controller.removeFromParent()
  }

  private func enclosingViewController() -> UIViewController? {
    var responder: UIResponder? = next
    while let current = responder {
      if let controller = current as? UIViewController {
        return controller
      }
      responder = current.next
    }
    return nil
  }
}
