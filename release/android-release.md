[Download Lattice-Lite.apk](https://github.com/jan-Kamelin/lattice-lite-android/releases/download/v1.4.0/Lattice-Lite.apk) (98.4 MB) for ARM64 phones running Android 9 or newer with an up-to-date Android System WebView. Install over v1.3.0 to keep your chats, memories and models.

## See how trust grows

Open **Settings → View trust details** to see your level, LatticePoints, streak, score breakdown and what you need for the next level. The eight levels follow [FreeLattice](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/docs/modules/fractal-safety.js). Each level requires both time and points. The score weights time at 50%, contributions at 30% and consistency at 20%.

- Tracking begins at Seed when a model is ready after the update. Older chats lack the dates needed for a reliable streak.
- Regular text and voice chats earn points. Kept letters and manually saved memories count as contributions in Lite.
- Every 20 eligible exchanges, Gemma can write a local reflection from activity counts. Read, pause or clear reflections in trust details. Temporary chats stay outside trust and memory.
- Trust and reflections stay on this phone and are excluded from Home backups. No new permissions or network calls were added.

## More controls in Settings

Manage model storage, Home backups, automatic memory, background voice, microphone and notification settings, dark mode and chat text size.

## Verification

The APK matches the v1.3.0 signing certificate. Unit tests, JVM smoke checks and eight browser tests with simulated Android integration passed. The scoring logic matched FreeLattice across 19,360 cases. Physical phone testing is still pending.

[Source and build guide](https://github.com/jan-Kamelin/lattice-lite-android/tree/v1.4.0/android) · [Voice component notices](https://github.com/jan-Kamelin/lattice-lite-android/blob/v1.4.0/android/voice/NOTICE.md)
