**[Download Lattice-Lite.apk](https://github.com/jan-Kamelin/lattice-lite-android/releases/download/v1.7.0/Lattice-Lite.apk)** (98.6 MB) for ARM64 phones running Android 9 or newer. Install over v1.6.0 to keep chats, models, memory and trust.

## Offline Wikipedia for text and voice

- Open **Settings → Offline Wikipedia → Download · 297 MB**. The app can pause and resume, verifies the download and creates a local index. Allow about 340 MB free for setup. You only need to install the APK. The separate ZIM asset serves as a backup for the in-app downloader.
- Once installed, most text and voice turns check about 50,000 English article summaries on your phone. Try “Tell me about Albert Einstein” followed by “When was he born?” Tap **Excerpt** in the transcript to check the source offline. Article titles open in your browser.
- Gemma is instructed to admit uncertainty and avoid guessing. Check important answers against the excerpts. The archive is a September 2026 snapshot, and both matching and answers can be wrong.
- When a lookup misses, the app tells you. An explicit “Wikipedia” request with no match asks for another title. Web search remains a separate choice. No question goes online during local lookup.
- Turn off automatic lookup or remove the pack in Settings. Excerpts in existing chats are preserved.

## Sources and checks

The optional [Kiwix English Wikipedia Top Mini](https://download.kiwix.org/zim/wikipedia/wikipedia_en_top_mini_2026-09.zim) archive is mirrored unchanged. Text by Wikipedia contributors is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See the linked articles for attribution. The archive SHA-256 is `9e75b5f03b4ff61864772d811bd9715c9cdc27a429229abb779aaa3cc3aa8e05`.

The signing certificate matches v1.6.0. Unit tests and 13 interface tests with simulated Android integration passed. The reader and Gemma 270M were tested with the real archive on Linux. This build has not been tested on a physical Android phone.

[User guide](https://github.com/jan-Kamelin/lattice-lite-android/tree/v1.7.0#offline-wikipedia-on-android) · [Source and build guide](https://github.com/jan-Kamelin/lattice-lite-android/tree/v1.7.0/android) · [Voice notices](https://github.com/jan-Kamelin/lattice-lite-android/blob/v1.7.0/android/voice/NOTICE.md) · [Wikipedia and library notices](https://github.com/jan-Kamelin/lattice-lite-android/blob/v1.7.0/android/wiki/NOTICE.md)
