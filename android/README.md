# Lattice Lite for Android

The app bundles the React chat interface in an Android WebView. The WebView can load only packaged assets. Java manages downloads in private storage. A native ARM64 llama.cpp library runs Gemma on CPU. Chat transcripts and saved notes use app-private files. Uninstalling the app or clearing its data removes local files and memory.

## Offline Wikipedia

[wiki/decoder.sh](wiki/decoder.sh) fetches and verifies Zstandard 1.5.7 and jsoup 1.21.2 during packaging. The APK contains the native ARM64 decoder, the Java 8 parser classes and their [notices](wiki/NOTICE.md). The archive is a separate in-app download.

Transfer downloads the September 2026 English Top Mini ZIM from Wikimedia over HTTPS and retries against the v1.7.0 GitHub release. The service verifies the exact size and SHA-256 from the [Kiwix metalink](https://download.kiwix.org/zim/wikipedia/wikipedia_en_top_mini_2026-09.zim.meta4) before parsing or installing. The reader is specific to this edition and its ZIM layout. Updating the archive requires validating the header, MIME and cluster layout, entry count, checksum and title index, and updating the edition labels.

The index contains sorted 64-bit keys for 705,601 directory entries, including redirects. The reader checks the original path to resolve hash collisions, follows bounded redirects, decompresses only matching clusters and parses article text without loading HTML in a WebView. ChatService checks the local archive on the reply worker for most ordinary typed and voice turns. The model sees up to two excerpts. The UI receives the titles, revision links and text separately from the model output. Explicit Web requests, memory reviews, letters and reflections use their own paths.

To test with the full archive on Linux, set JAVA_HOME and JSON_JAR as described below. This test downloads 297 MB and builds an index in android/build/wiki.

```sh
(cd android && wiki/decoder.sh host)
book=wikipedia_en_top_mini_2026-09.zim
curl -fL -C - "https://dumps.wikimedia.org/kiwix/zim/wikipedia/$book" -o "android/build/wiki/$book"
echo "9e75b5f03b4ff61864772d811bd9715c9cdc27a429229abb779aaa3cc3aa8e05  android/build/wiki/$book" | sha256sum -c -
cp_path="android/build/classes:android/build/wiki/parser.jar:$JSON_JAR"
javac --release 11 -cp "$cp_path" -d android/build/classes android/src/app/latticelite/{Engine,WikiArchive,Wikipedia}.java android/tests/WikiSmoke.java
java -Xmx64m -Djava.library.path=android/build/wiki:android/build/host -cp "$cp_path" app.latticelite.WikiSmoke android/build/wiki
```

Append the path to a Gemma GGUF as a second argument to WikiSmoke to exercise inference after building the host runtime below. On a phone, pause a partial download, restart, resume and wait for indexing. In airplane mode, check sources for typed and spoken questions, regenerate a reply, disable lookups and remove the download. Confirm that old excerpts remain in chat history.

## Optional web search

The Android composer sends mode `web` for an explicit single-message search. The existing ChatService starts the reply session before the network request so the user can switch apps. WebView's `connect-src 'none'` policy stays in place. `WebSearch.java` sends a single HTTPS POST to [Exa’s hosted MCP endpoint](https://exa.ai/docs/reference/exa-mcp) using the fixed `web_search_exa` tool. The only user-provided field in the outgoing body is the latest typed query, limited to 500 characters. The app supplies no credentials, follows no redirects and never fetches result pages. Standard requests, voice, memory reviews, reflections and letters bypass this path.

The native client bounds the response at 256 KiB, handles JSON or event-stream responses and selects up to four unique HTTPS links with excerpts. The model receives quoted text, a retrieval date and an instruction to treat external content as untrusted. The app renders source links separately from generated Markdown. Selecting a link opens Android’s external URL handler. Model citations may be inaccurate. Provider rate limits, endpoint changes or an offline phone can interrupt search. Offline fallback requires a tap.

To run the parser tests on a desktop, set `JSON_JAR` to the path of the [Android-compatible org.json jar](https://repo.maven.apache.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar). Android already provides these classes.

```sh
javac --release 11 -cp "$JSON_JAR" -d android/build/classes android/src/app/latticelite/WebSearch.java android/tests/SearchSmoke.java
java -cp "android/build/classes:$JSON_JAR" app.latticelite.SearchSmoke
```

On a phone, select Web and search for a public topic. Check the sources and open an excerpt. Switch apps during another search, then verify the returned reply and notification. In airplane mode try **Answer offline** after a failed search. Confirm Web is off on the next turn.

## Local trust and settings

The Android client adapts the [FreeLattice scoring and safety module](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/docs/modules/fractal-safety.js), [wallet](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/docs/app.html#L58858) and [chat rewards](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/docs/app.html#L60936) under the included MIT notice.

| Level | Full days | LP | Time confidence |
| --- | ---: | ---: | ---: |
| Seed | 0 | 0 | 50% |
| Sprout | 7 | 10 | 75% |
| Growing | 30 | 50 | 90% |
| Bloom | 90 | 100 | 95% |
| Spark | 180 | 250 | 99% |
| Flame | 365 | 500 | 99.9% |
| Radiant | 730 | 1000 | 99.99% |
| Eternal | 1095 | 2000 | 99.999% |

The highest level meeting **both** thresholds wins. The score uses the highest time confidence reached by age alone. Its formula is `0.5 × time + 0.3 × min(1, contributions / 50) + 0.2 × min(1, streak / 30)`. Confidence is a fixed weight in this formula.

Lite awards 25 local LP on setup, 5 times the UTC daily streak (multiplier capped at seven), a one-time 50 and 200 LP at seven and thirty consecutive days, one LP per ten continuous minutes visible in regular mode, one per completed new exchange and three extra for the first exchange of the UTC day. Regenerations, failures, canceled generations, letters, memory reviews and trust reflections earn no exchange points. In place of the larger app’s Vault, Core and Science Garden, Lite counts explicit memory saves and letters kept in Home. Auto-extracted memories never count. LP have no monetary value or external wallet.

The general-chat pattern check uses up to 20 preceding messages, intensity (40%), topic shift (35%) and rhythm (25%). A major shift restarts the reflection counter and asks Gemma to clarify intent. Age, contributions and LP persist. Once enabled, local reflections run in the same inference slot as chat, with only aggregate counts and rank as input. Reflections remain on the phone until cleared. Optional reflection or memory review can add a short delay before spoken playback.

The app keeps a local SHA-256 chain of daily counter snapshots in `lite.trust`, with no message text, recordings or external time service. Verification failures pause tracking at Seed. A confirmed restart in trust details clears the affected record and reflections while preserving Home, memory and chats. This integrity check cannot independently attest to the phone’s clock or protect against a device owner rewriting all app storage. The stats are separate from Home exports and never leave the device through the app.

Run `npm test` for tier boundaries, score components, streaks, rewards, pattern changes and checkpoint integrity. The interface suite also covers settings persistence, temporary chat isolation, reflection generation and recovery.

## Background conversations

MainActivity binds to ChatService when the UI is created and stays bound when another app comes forward. A user-initiated typed reply starts an Android foreground service for local inference (specialUse on Android 14+). A voice chat starts a microphone and media playback foreground service with runtime microphone access while the app is visible. Subsequent voice turns reuse that session. Pause, End, errors and activity teardown release the microphone. The service does not restart after termination.

Active conversations use a low-importance notification. A separate Replies channel delivers a generic completion alert only for successful, nonempty typed answers when the app is away. Android 13+ asks once for notification permission. A normal chat’s ID lets the app reopen its history after a cold start. Temporary chats omit that ID. Letters, voice turns and optional memory checks never issue ready alerts.

The WebView still coordinates history, memory and the next voice turn. After native inference, the app acknowledges the reply when it has updated the transcript. A 30-second fallback prevents the foreground service from getting stuck if the renderer stalls. Each completion and voice notification action is scoped to its session.

## Offline voice

The Android bridge captures 16 kHz mono PCM through AudioRecord and runs streaming Kroko ASR through sherpa-onnx. A pause of about one second ends a spoken turn. An idle microphone times out after about 20 seconds and a single turn is limited to about 45 seconds. Recognition stops before Gemma runs. The same chat, Home, memory and temporary chat logic handles the transcript. Piper synthesizes short chunks locally for AudioTrack. Listening resumes after playback. No system speech provider, network speech API, or separate voice download is involved.

The APK includes the model files. The first voice session extracts them into app-private storage. A single worker owns native speech resources. Per-turn IDs and cancellation checks discard late events. Switching apps keeps an active call running unless Background voice is disabled in Settings. If memory is tight, try a smaller Gemma.

## Automatic memory

Starting with v1.6.0, the Android bridge stores Home, history and reflections as separate UTF-8 snapshots under the app's private files directory. A write syncs a sibling file, then renames it atomically. Migration verifies the new data before deleting the corresponding WebView copy. A failed read prevents overwriting that collection. Preferences and trust checkpoints still use WebView storage. The standalone browser version uses browser storage and its quotas.

There is no fixed count or character cap for stored facts or manual notes. Space for a replacement file and enough memory to process a snapshot are required. A large collection may slow startup and saves. Home JSON imports still validate types and identity fields. The bridge never sends this data to a server.

The app identifies statements in new regular text and voice turns, groups connected details, and can ask local Gemma to review one ambiguous candidate. It stores original user excerpts. The app excludes web queries, attachments and temporary conversations from automatic capture. The optional review of old transcripts suggests user statements for explicit approval. It does not run automatically.

Retrieval searches chunks across all saved facts, shared notes, conversation notes and earlier messages from this chat. It considers topic overlap, common synonyms, term rarity and follow-up context. Up to about 3,600 characters of selected excerpts accompany a typical question. A long question leaves less room. When even the shortest history exceeds the token window, the runtime tries the question with compact identity and voice or trust guidance. This has no effect on saved data. Web search still sends only the selected typed question to Exa.

Run the Android storage checks from the repository root with a JDK.

```sh
mkdir -p android/build/classes
javac --release 11 -d android/build/classes android/src/app/latticelite/MemoryFiles.java android/tests/MemoryFilesSmoke.java
java -cp android/build/classes app.latticelite.MemoryFilesSmoke
```

## Model choice

The app recommends the largest model that meets all thresholds below. Actual speed, memory pressure and thermal limits vary by device. The app reserves 350 MiB of free storage beyond the remaining download. A low-memory warning blocks new model loads. Android Go devices flagged as low RAM are limited to 270M.

| Model | Min total RAM (MiB) | Min available (MiB) | CPU cores |
| --- | ---: | ---: | ---: |
| 270M | 1800 | 650 | 1 |
| 1B | 3500 | 1450 | 4 |
| 4B | 7100 | 3850 | 6 |

Use the refresh icon after freeing memory. Interrupted downloads use HTTP ranges when available. The app checks byte length and SHA-256 against pinned revisions before moving files into place. Context is 4096 tokens with up to 512 tokens per response. Each request builds its context from saved memory and recent conversation. It discards the oldest turns first.

## Build a signed APK

Use Linux x86-64, Node.js 24, a JDK 21, Android SDK platform 35, Android build-tools 35.0.0, NDK r27d, CMake 3.22 or newer, Ninja, Python 3.10+, curl, and zip. The following commands run from the repository root. Set your local SDK paths as needed.

```sh
npm ci
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/27.3.13750724"
mkdir -p android/build
curl -fL https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b7300 -o android/build/llama.tar.gz
echo '6a026c820b2b7d833cacd0d62aebb2c4dadfc83ea7e4f0e399379534dd068718  android/build/llama.tar.gz' | sha256sum -c -
tar xzf android/build/llama.tar.gz -C android/build
export LLAMA_DIR="$PWD/android/build/llama.cpp-b7300"
android/compile-native.sh
```

Use your own signing key. Store the key and password securely outside the repository. Future updates require the same key and a higher version code. Generate a key once if needed.

```sh
export KEYSTORE="$HOME/lattice-lite.jks"
keytool -genkeypair -keystore "$KEYSTORE" -alias lattice-lite -keyalg RSA -keysize 3072 -validity 10000
read -rs -p 'Signing password ' KEY_PASS
export KEY_PASS
android/package.sh
unset KEY_PASS
```

During packaging, [voice/prepare.py](voice/prepare.py) fetches the pinned sherpa-onnx Android runtime, C header, Kroko and Piper archives. It checks their SHA-256 hashes and packages only the required libraries and model assets. Set `VOICE_CACHE` to an absolute directory to reuse downloaded files across builds. The default cache is `android/build/voice`. See [voice notices and source](voice/NOTICE.md).

The output is `android/build/Lattice-Lite.apk`. The packaging script checks the signature and 16 KiB zip alignment. To install with Android platform tools on an authorized phone, run `adb install -r android/build/Lattice-Lite.apk`.

## Tests

Run `npm test` and `npm run test:e2e` as described in the main README. The mobile UI test simulates the native bridge. To test the Java device thresholds and run the same JNI inference code on Linux with a local Gemma 3 instruction-tuned GGUF, set `JAVA_HOME` and `GEMMA_PATH` and run

```sh
cmake -S android/native -B android/build/host -G Ninja -DCMAKE_BUILD_TYPE=Release -DLLAMA_DIR="$LLAMA_DIR"
cmake --build android/build/host --target lattice -j 2
javac --release 11 -d android/build/classes android/src/app/latticelite/{Engine,Variant}.java android/tests/Smoke.java
java -Djava.library.path=android/build/host -cp android/build/classes app.latticelite.Smoke "$GEMMA_PATH"
```

## Model terms

Gemma is provided under and subject to the [Gemma Terms of Use](https://gemma.ai/resources/terms/), including section 3.2 and the [Prohibited Use Policy](https://gemma.ai/resources/prohibited-use/). The APK includes the notice and terms. The model weights are separate downloads from Unsloth’s public Gemma 3 GGUF repositories. The native runtime is [llama.cpp b7300](https://github.com/ggml-org/llama.cpp/tree/b7300), licensed under MIT.

## Background tests

Run the session state checks with a JDK. The interface tests cover typed reply acknowledgement, chat restoration, interrupting voice, and temporary chat isolation with a simulated bridge.

```sh
javac --release 11 -d android/build/classes android/src/app/latticelite/ChatSession.java android/tests/SessionSmoke.java
java -cp android/build/classes app.latticelite.SessionSmoke
```

For a device test, allow notifications, send a long request, and switch apps. Tap the alert and check the complete reply. Repeat while staying on screen and after canceling. Neither case should alert. Deny notifications and verify the answer is still readable when you return. Start voice chat while visible, switch apps, complete two turns, and tap **End voice chat** in the notification shade. Confirm playback stops and the Android microphone indicator clears.

## Voice tests

After packaging, use the matching Linux x86-64 speech runtime for a local round trip. The test synthesizes a question, resamples it for recognition, checks endpoint detection, and synthesizes a second turn. Set `GEMMA_PATH` and build the host library above to include a real Gemma reply. Otherwise a fixed reply is used.

```sh
cd android
runtime=sherpa-onnx-v1.12.36-linux-x64-shared
curl -fL "https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.36/$runtime.tar.bz2" -o build/runtime.tar.bz2
echo '585e9abdf4d30794accdc8d758e8162ad323aa15f4cc9f76c0707e77075003d2  build/runtime.tar.bz2' | sha256sum -c -
tar xjf build/runtime.tar.bz2 -C build
unzip -oq build/apk/assets/voice.zip -d build/test-voice
mkdir -p build/host
g++ -std=c++17 -O2 -fPIC -shared -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" \
  -I"${VOICE_CACHE:-build/voice}" native/speech.cpp -L"build/$runtime/lib" \
  -lsherpa-onnx-c-api -o build/host/libvoice.so
javac --release 11 -d build/host src/app/latticelite/{Engine,Speech}.java tests/VoiceSmoke.java
LD_LIBRARY_PATH="build/$runtime/lib" java -Djava.library.path=build/host -cp build/host \
  app.latticelite.VoiceSmoke "$PWD/build/test-voice" ${GEMMA_PATH:+"$GEMMA_PATH"}
```

On a physical device, install Gemma and enable airplane mode. Test microphone denial and retry, two spoken turns without taps, speaker output, skip, pause, Android Back, and switching apps. Confirm that the Android microphone indicator clears on exit. Repeat in a temporary chat and verify that the transcript does not appear in history.
