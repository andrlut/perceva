# Screen Time on iPhone (Conectividades), behind the build switch
# PERCEVA_SCREEN_TIME_IOS.
#
# Expo autolinks every folder under app/modules, so this pod is part of EVERY
# iOS build. What it compiles is decided here, at `pod install` time:
#
#   switch OFF (default) -> only stub/: a module named "PercevaScreenTime" that
#                           says isEnabled = false and answers "unavailable".
#                           No FamilyControls, no DeviceActivity, nothing that
#                           needs an Apple entitlement. A build without the
#                           switch can't break or be rejected because of this.
#   switch ON  (=1)      -> real/: authorization, the FamilyActivityPicker and
#                           the native view that embeds Apple's
#                           DeviceActivityReport (the numbers are drawn by the
#                           extension in app/targets/screen-time-report and
#                           never reach JS).
#
# The same variable drives app/app.config.ts (extension target, App Group,
# family-controls entitlement), so both sides always agree. To turn it on, put
# "PERCEVA_SCREEN_TIME_IOS": "1" in the `env` of the eas.json build profile:
# EAS applies the profile env to the config read by eas-cli AND to the
# `pod install` on the build machine.
#
# Do NOT turn it on before Apple marks "Family Controls (Distribution)" as
# Assigned for the app AND for the extension bundle id (see app.config.ts):
# without it the ad hoc / App Store profiles can't be signed.

screen_time_on = ENV['PERCEVA_SCREEN_TIME_IOS'] == '1'

Pod::Spec.new do |s|
  s.name           = 'PercevaScreenTime'
  s.version        = '1.0.0'
  s.summary        = 'Perceva: Screen Time (FamilyControls + DeviceActivityReport host)'
  s.description    = 'Local Expo module of Perceva. Compiles a stub unless PERCEVA_SCREEN_TIME_IOS=1.'
  s.author         = ''
  s.homepage       = 'https://perceva.app'
  s.license        = { :type => 'UNLICENSED' }
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  if screen_time_on
    s.source_files = 'real/**/*.swift'
    # All three exist since iOS 15, so linking them never breaks the 15.1
    # deployment target; the APIs that need iOS 16 are guarded in Swift.
    s.frameworks = 'FamilyControls', 'DeviceActivity', 'SwiftUI'
    # The selection lives in the App Group's UserDefaults (required-reason API).
    s.resource_bundles = { 'PercevaScreenTime_privacy' => ['real/PrivacyInfo.xcprivacy'] }
  else
    s.source_files = 'stub/**/*.swift'
  end
end
