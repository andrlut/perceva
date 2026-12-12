/**
 * Android apps the screen-time picker suggests on top (when installed), and
 * the ones pre-picked on the FIRST connection. Package names are public app
 * identifiers, not personal data; they never leave the device and are never
 * tracked.
 *
 * TikTok ships under two packages (global build and the one some regions
 * get), so both are listed; WhatsApp Business is its own package.
 */
export const SUGGESTED_APP_PACKAGES: readonly string[] = [
  'com.instagram.android', // Instagram
  'com.zhiliaoapp.musically', // TikTok
  'com.ss.android.ugc.trill', // TikTok (regional build)
  'com.facebook.katana', // Facebook
  'com.whatsapp', // WhatsApp
  'com.whatsapp.w4b', // WhatsApp Business
  'com.google.android.youtube', // YouTube
  'com.twitter.android', // X
  'com.kwai.video', // Kwai
  'com.instagram.barcelona', // Threads
  'com.snapchat.android', // Snapchat
  'com.netflix.mediaclient', // Netflix
  'com.pinterest', // Pinterest
  'com.linkedin.android', // LinkedIn
  'org.telegram.messenger', // Telegram
  'com.discord', // Discord
  'com.reddit.frontpage', // Reddit
  'com.facebook.orca', // Messenger
  'tv.twitch.android.app', // Twitch
];

/** Pre-picked on the first screen-time connection, when installed. */
export const DEFAULT_PICKED_PACKAGES: readonly string[] = [
  'com.instagram.android',
  'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill',
  'com.facebook.katana',
  'com.whatsapp',
];
