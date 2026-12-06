import ExpoModulesCore

/**
 * Compiled when PERCEVA_SCREEN_TIME_IOS is NOT "1" (see PercevaScreenTime.podspec).
 *
 * Same module name and the same functions as the real one, so the JS side
 * (modules/perceva-screen-time/index.ts) has a single code path: it reads
 * `isEnabled == false` and reports 'notInBuild'. Nothing here touches
 * FamilyControls or DeviceActivity, so this binary needs no entitlement.
 * There is no native view: JS never asks for it while isEnabled is false.
 */
public class PercevaScreenTimeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PercevaScreenTime")

    Constant("isEnabled") { false }
    Constant("osSupported") { false }

    AsyncFunction("authorizationStatus") { () -> String in
      return "unavailable"
    }

    AsyncFunction("requestAuthorization") { () -> String in
      return "unavailable"
    }

    AsyncFunction("pickApps") { (_: String) -> Int in
      return 0
    }

    AsyncFunction("pickedCount") { () -> Int in
      return 0
    }

    AsyncFunction("clearSelection") { () -> Int in
      return 0
    }
  }
}
