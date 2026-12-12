package expo.modules.percevaconnect

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Target of Health Connect's privacy policy link (the rationale intent on
 * Android 13 and older, the VIEW_PERMISSION_USAGE alias on 14+; both declared
 * in this module's AndroidManifest.xml). Google requires the link to show the
 * SAME policy as the store listing, so it opens the site's policy page in the
 * browser instead of booting the app. No UI of its own: translucent theme,
 * finish() right away.
 */
class PrivacyPolicyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY_POLICY_URL))
          .addCategory(Intent.CATEGORY_BROWSABLE)
      )
    } catch (_: ActivityNotFoundException) {
      // No browser on the device: nothing sensible to show, just go back.
    } catch (_: SecurityException) {
      // Some OEM browsers refuse foreign launches; same outcome.
    }
    finish()
  }

  companion object {
    /** Same URL as the store listings and app/premium.tsx. */
    const val PRIVACY_POLICY_URL = "https://perceva.app/privacy"
  }
}
