import FamilyControls
import SwiftUI
import UIKit

/**
 * The few words around Apple's picker. They live here (not in the app's
 * i18n-js catalog) because this sheet is native; the picker's own content is
 * localized by iOS. No privacy promise in native text on purpose: a native
 * string only changes with a new build, the screen in RN changes by OTA.
 */
struct PickerTexts {
  let header: String
  let cancel: String
  let done: String

  static func forLang(_ lang: String) -> PickerTexts {
    if lang == "en" {
      return PickerTexts(header: "Pick the apps you want to keep an eye on", cancel: "Cancel", done: "Done")
    }
    return PickerTexts(header: "Escolha os apps que você quer acompanhar", cancel: "Cancelar", done: "Pronto")
  }
}

/// Apple's FamilyActivityPicker with explicit Cancel / Done.
@available(iOS 16.0, *)
struct PercevaPickerSheet: View {
  @State private var selection: FamilyActivitySelection
  private let texts: PickerTexts
  private let onFinish: (FamilyActivitySelection?) -> Void

  init(initial: FamilyActivitySelection, texts: PickerTexts, onFinish: @escaping (FamilyActivitySelection?) -> Void) {
    _selection = State(initialValue: initial)
    self.texts = texts
    self.onFinish = onFinish
  }

  var body: some View {
    NavigationView {
      FamilyActivityPicker(headerText: texts.header, footerText: nil, selection: $selection)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button(texts.cancel) {
              onFinish(nil)
            }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button(texts.done) {
              onFinish(selection)
            }
          }
        }
    }
    .navigationViewStyle(.stack)
  }
}

@available(iOS 16.0, *)
enum PickerPresenter {
  /**
   * Presents the picker over `presenter` and calls `completion` exactly once:
   * with the new selection (Done) or nil (Cancel). Swipe-to-dismiss is
   * disabled (isModalInPresentation), so the JS promise can't hang on a sheet
   * that was dragged away without either button.
   */
  @MainActor
  static func present(
    from presenter: UIViewController,
    lang: String,
    completion: @escaping (FamilyActivitySelection?) -> Void
  ) {
    var finished = false
    weak var hostRef: UIViewController?

    let sheet = PercevaPickerSheet(initial: SelectionStore.load(), texts: PickerTexts.forLang(lang)) { result in
      if finished {
        return
      }
      finished = true
      guard let host = hostRef else {
        completion(result)
        return
      }
      host.dismiss(animated: true) {
        completion(result)
      }
    }

    let host = UIHostingController(rootView: sheet)
    host.isModalInPresentation = true
    hostRef = host
    presenter.present(host, animated: true, completion: nil)
  }
}
