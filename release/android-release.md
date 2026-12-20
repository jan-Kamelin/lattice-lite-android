## Keep chatting while using other apps

[Download the signed APK](https://github.com/jan-Kamelin/lattice-lite-android/releases/download/v1.3.0/Lattice-Lite.apk) (98 MB). Install over v1.2.0 to keep your chats, Gemma downloads and Home. Requires an ARM64 phone with Android 9 or newer and an up-to-date Android System WebView.

- **Send a message and switch apps.** Gemma finishes on your phone. Tap **Your reply is ready** to return to your chat. The alert keeps your conversation text private. Canceled and failed replies skip the alert.
- **Keep talking.** Start Voice while Lattice Lite is open. Once you see **Listening**, switch apps and continue your conversation. The ongoing notification shows when the AI is listening, thinking or speaking. Tap **End voice chat** there to stop without switching back.
- **Allow notifications** when prompted on Android 13 or newer. To enable them later, open Settings → Apps → Lattice Lite → Notifications.

Audio stays on your phone and recordings are never saved. Voice chat pauses after about 20 seconds of silence. Force-stopping the app, swiping it away, another app taking the microphone, or Android reclaiming memory can interrupt a session. Temporary chats stay out of history.

### Verification

The signing certificate matches v1.2.0. APK alignment, Java session and device checks, unit tests, and six simulated interface tests passed. A local Linux test recognized a spoken question and synthesized a real Gemma 270M reply. Physical Android app switching, microphone behavior, and notification delivery remain unverified.

[Source and build guide](https://github.com/jan-Kamelin/lattice-lite-android/tree/v1.3.0/android) · [Voice component notices](https://github.com/jan-Kamelin/lattice-lite-android/blob/v1.3.0/android/voice/NOTICE.md)
