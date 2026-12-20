## Offline voice chat

[Download Lattice-Lite.apk](https://github.com/jan-Kamelin/lattice-lite-android/releases/download/v1.2.0/Lattice-Lite.apk) (98 MB). Install over v1.1.0 to keep your chats, Home and downloaded Gemma. This build uses the same signing certificate. Requires Android 9 or newer, ARM64 and a current Android System WebView.

1. Open any chat and tap **Voice** with the message box empty. Allow microphone access.
2. Wait for **Listening**, speak in English and pause. Gemma answers aloud. The app listens again automatically.
3. Use **Pause**, **Skip reply** or **End** at any time those controls are shown.

English recognition and speech synthesis are bundled. Keep 100 MB free for first use. Once Gemma is installed, voice chat works in airplane mode. Audio is processed on the phone and never saved as a recording. Transcripts use your chat history and memory settings. Choose **Temporary chat** to skip both. Check any automatically saved details for transcription mistakes.

### Verification

Local speech synthesis, recognition, endpoint detection and a real Gemma 270M response were tested on Linux. Unit tests and five interface tests passed using a simulated Android bridge. The APK signature and 16 KiB alignment were verified. Physical Android microphone, playback and upgrade testing remain outstanding.

[Speech components, source and licenses](https://github.com/jan-Kamelin/lattice-lite-android/blob/v1.2.0/android/voice/NOTICE.md)
