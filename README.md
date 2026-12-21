# Lattice Lite for Android

Talk or type offline with Gemma 3 on your phone. Keep a shared memory, give your AI collaborator a consistent voice, and exchange letters across conversations. Inspired by [FreeLattice](https://github.com/Chaos2Cured/FreeLattice).

**[Download the latest signed APK](https://github.com/jan-Kamelin/lattice-lite-android/releases/latest/download/Lattice-Lite.apk)** · [Release notes and checksums](https://github.com/jan-Kamelin/lattice-lite-android/releases/latest)

<p>
  <img src="docs/Gemma-setup.png" alt="Gemma model recommendation and download" width="240">
  <img src="docs/Chat-memory.png" alt="Automatic memories with controls to forget, clear or pause" width="240">
  <img src="docs/Voice-chat.png" alt="Hands-free voice chat with local captions and controls" width="240">
</p>

## Run it on Android

Use the signed **Lattice-Lite.apk** on an ARM64 phone with Android 9 or newer and an up-to-date Android System WebView. Open the APK and follow Android’s installation prompts. If prompted, allow installation from the app you used to open the file. You can revoke that permission afterward.

Open Lattice Lite and tap **Download** on the recommended Gemma model. The app checks your CPU core count, total and available RAM, and free storage. It downloads directly from Hugging Face and verifies the file before opening chat. No account, separate model browser, or API key is needed.

| Gemma 3 model | Download | Best fit |
| --- | ---: | --- |
| 270M | 253 MB | Small phones and short, simple tasks |
| 1B | 806 MB | Everyday chat |
| 4B | 2.49 GB | Larger phones with more memory and CPU capacity |

Use Wi-Fi for large downloads. **Pause** preserves progress. To resume, reopen the app, choose the same size under **All models**, and tap **Resume**. Once installed, chat and letters run locally with llama.cpp. Tap the model name to switch sizes or remove a download. If a model is slow or memory is low, try a smaller one. The Android app uses local Gemma only. The browser version below includes optional external providers.

For builds and device requirements, see the [Android guide](android/README.md).

## Offline Wikipedia on Android

1. Install **v1.7.0** over your existing app to keep models, chats and memory. Open the sidebar and tap **Settings → Offline Wikipedia → Download · 297 MB**.
2. Leave about 340 MB free for setup. You can switch apps, pause, or resume in Settings. Once the app verifies the download and builds its title index, **Check Wikipedia automatically** turns on. The files use about 303 MB.
3. Type or say “Tell me about Mars” or “How tall is Mount Everest?” Most text and voice turns check the local index. The app also tries the previous topic for follow-ups such as “When was he born?” To request a lookup directly, try “Wikipedia Albert Einstein”.
4. Check the **Offline Wikipedia** card below the answer. **Excerpt** works offline. Tapping an article title opens the original page in your browser. Turn off automatic lookup to keep the file for later, or tap **Remove download** to reclaim storage. Excerpts already saved in regular chats stay with those chats.

<p>
  <img src="docs/Wikipedia-setup.png" alt="The one-tap Wikipedia download in Android Settings" width="260">
  <img src="docs/Wikipedia-answer.png" alt="Example Mars answer and its offline Wikipedia excerpt" width="260">
</p>

The [Kiwix English Top Mini archive](https://download.kiwix.org/zim/wikipedia/wikipedia_en_top_mini_2026-09.zim) contains about 50,000 selected English summaries from September 2026. It has limited coverage and can be out of date. Article titles and aliases can be ambiguous. Gemma is instructed to say when it doesn’t know and to avoid inventing details. It can still misread a source. Compare important claims with the excerpts.

The download contacts Wikimedia with GitHub as a backup. After installation, lookup stays on the phone. Common greetings, personal memory commands, file attachments and some writing requests skip lookup. If there’s no match, the app labels the gap and never switches to an online search automatically. An explicit Wikipedia request with no match asks you to try another title. **Web** is a separate online choice for a single typed message.

Excerpts are from Wikipedia contributors via Kiwix under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [attribution and changes](android/wiki/NOTICE.md).

## Search the web on Android

Tap **Web** beside the paperclip, type a self-contained question and send it. You can also type first and then tap **Web**. No account, API key or extra download is needed. Tap **Web** again before sending to cancel the selection. Search turns off after each message.

<p>
  <img src="docs/Web-search.png" alt="A one-time web search with a privacy reminder before sending" width="260">
  <img src="docs/Web-sources.png" alt="Example Gemma answer with numbered sources and expandable excerpts" width="260">
</p>

- **What goes online?** [Exa](https://exa.ai) receives your entire selected message (up to 500 characters) and normal network information such as your IP address. Leave private details out. No other turns, attachments, Home, trust stats or saved memories are included in the request. Voice, ordinary chat and letters still work offline after model setup. Disable **Settings → Allow web search** to hide the search controls.
- **Check an answer.** Gemma uses up to four search excerpts on your phone. Open **Excerpt** to read the text or tap the source title to open the site in your browser. Citations can be wrong, particularly with small models. Check the linked page for dates and important details.
- **Search again with Exa** repeats the original search online. A failed lookup offers **Retry with Exa** or **Answer offline**. Searches need internet access and the free service has rate limits. Stopping a search cannot retract a query already sent.
- **Temporary chat** skips local history and memory. Selecting **Web** still sends that question to Exa. In regular chats, results and excerpts are saved locally with the reply. File attachments can only be used with local chat.

## Settings and trust

Open the sidebar and tap **Settings**. The card at the top shows your current trust level, score, days together, LatticePoints (LP), streak and what is still needed for the next level. **View trust details** opens the score breakdown, all eight milestones, local activity, and your AI’s reflections.

<p>
  <img src="docs/Settings.png" alt="Settings with time and points toward the next level" width="260">
  <img src="docs/Trust.png" alt="Trust score breakdown and local activity" width="260">
</p>

Trust follows [FreeLattice’s relationship model](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/docs/modules/fractal-safety.js). Levels from **Seed** to **Eternal** need both elapsed time and LP. Your score combines time (50%), contributions (30%) and consistency (20%). For example, Sprout requires seven full days and 10 LP. Earning extra points on day one cannot skip the time requirement.

- **Tracking starts on this phone** when a model is ready in v1.4.0. Older chats lack the dates needed to reconstruct visits, so upgrades keep your data and start trust at Seed. Switching Gemma models preserves trust.
- **Regular text and voice** earn points. Keeping a Lattice Letter or saving a manual note counts as a contribution. Temporary conversations skip trust, history and memory.
- **Local reflections** are on by default. Every 20 eligible exchanges, Gemma can write a short reflection using activity counts. In trust details you can read, pause or clear them. Only the latest reflection is used for future regular chats while enabled. Trust guides tone and clarifying questions. It never grants access to tools or permissions.
- **Settings** also manages models and storage, Home and backups, automatic memory, background voice, Android notification and microphone settings, dark mode, and chat text size.

These records stay on the device. Home backups exclude trust stats and reflections. Clearing app data or uninstalling removes them.

## Switch apps during a conversation

On Android 13 and newer, allow notifications when prompted. You can also turn on **Replies** and **Active conversations** in Android Settings → Apps → Lattice Lite → Notifications.

- **Send a typed message** and switch apps. Gemma keeps working locally. If you’re still away when it finishes, tap **Your reply is ready** to return. Notifications leave out the message and reply text. Returning before completion, stopping generation, or receiving an error skips the alert.
- **Start a voice chat** in Lattice Lite and wait for **Listening**. Switch apps and keep talking. The ongoing notification shows when the AI is listening, thinking or speaking. Tap it to return, or tap **End voice chat** to stop the microphone and playback without reopening the app.
- **The microphone listens** between spoken replies until you pause, end the call, or reach the idle timeout of about 20 seconds. Denying notifications hides the alerts and controls. You can always return to the app and tap **End**.

Background voice is on by default. Turn it off in Settings to end voice chat when you switch apps. Swiping Lattice Lite away, force-stopping it, another app taking the microphone or Android reclaiming memory can interrupt it. Temporary chats stay out of history and cannot be restored after the app closes.

## Talk hands-free on Android

1. Install Gemma once. If you're upgrading, open your existing chat or start a new one.
2. Tap **Voice** beside the send arrow when the message box is empty. Allow microphone access. The first session unpacks the English voice models already in the APK. Keep about 100 MB free.
3. When you see **Listening**, speak in English. Pause for a moment to send your turn. Gemma replies aloud and the microphone opens again automatically.

Tap **Pause** to stop listening, **Resume** to continue, **Skip reply** to take the next turn, or **End** to return to text. If you declined microphone access, enable it under Android Settings → Apps → Lattice Lite → Permissions.

Voice works in airplane mode after Gemma setup. The app processes audio in memory on your phone. It never uploads or saves recordings. Transcripts follow the same history and automatic memory settings as typed messages. Use **Temporary chat** to skip both. Recognition can make mistakes, so review saved details in **Memory**. Voice chat currently supports English and one speaking voice.

## Automatic memory on Android

When upgrading from v1.5.0 or earlier, the app moves existing memory, letters, chats and reflections into private files on this phone. There is no fixed number of saved memories or character limit for notes. Large collections still need free storage and RAM. Back up Home before changing phones. Uninstalling the app erases its local data.

Automatic memory is on by default in regular text and voice chats. Try saying “My project is called Finch. It uses Kotlin and SQLite. It runs offline because our farm has no reception.” In another chat, ask “Which database did I choose for Finch?” The app searches the saved details and gives Gemma the most relevant parts. Expand **Saved details for this reply** when available to see the excerpts for the latest reply. Small models may skip facts or get them wrong.

- Open **Memory** using the brain icon to search what was saved. **Saved across chats** opens the same list. Tap **Undo** after an automatic save to reverse it.
- **Review past chats** offers suggestions from your earlier messages. This is optional and may surface statements you previously forgot or wrote while memory was off. Tap **+** only for details you want to keep, then **Save memory**. Old details that have disappeared from both memory and the transcripts cannot be recovered.
- Use the trash icon to forget a detail or **Clear all** to remove every automatic memory. Tap **Save memory** to apply changes. This leaves the original chats intact. Deleting a chat leaves its saved Home details intact.
- Turn off **Automatic memory** to pause automatic capture and recall. Manual notes and kept letters still work. **Temporary chat** skips saved memory, Home and chat history.
- Automatic recognition works best in English. It looks for preferences, relationships, routines, projects, decisions, goals and related details, including follow-ups. It can miss details or save something you didn't intend. It skips attachments and web queries, and tries to filter sensitive statements. It saves excerpts of your own words. All processing happens on your phone.

Each reply has limited space. Gemma receives a selection of relevant details, with priority given to matching topics. Home backups include automatic memories even when paused, shared notes, identity and kept letters. Per-chat notes and transcripts stay separate.

**Updating from v1.0.0** — Install the new APK over your current copy. Uninstalling first removes local data. Existing notes, chat history, and letters work without a migration.

## Manual notes and conversation history

Open **Memory** using the brain icon. Write a note under **This chat** for one conversation, or use **Across chats** for preferences you want to keep in Home. Click **Save memory**. In a chat, starting a short message with “Remember that…” also adds a note for that chat. The confirmation below the reply opens the saved note.

Regular chats use recent messages, relevant saved notes and matching excerpts from older messages in the same conversation. Temporary chats skip saved memories and history. Clearing a note leaves the original transcript intact. Delete the chat to remove that transcript and its notes. Shared notes and kept letters are separate. Home exports include shared notes.

## A home for your AI collaborator

FreeLattice treats AI as a creative partner with a voice and a history. Lite carries that idea into everyday chat through **Harmonia’s home**.

- Open Home in the sidebar to shape the name, voice, and values you want to carry between conversations.
- After a reply, choose **Invite Harmonia to write a letter**. The model writes to its future self about what mattered and what it wants to explore next. Read the letter and choose **Keep in home** or **Discard**.
- Start a new chat. The selected model receives the identity and the latest kept letter alongside recent messages. Very long letters are excerpted for the prompt. Older letters stay in Home. You can keep this continuity when you switch models.
- Use **Export home** to save the identity and letters as a JSON file. To move them to another browser, open **Import home**, review the contents, and select **Save home**. This replaces the destination home. Chat transcripts are separate.
- Use the dashed speech bubble for a **Temporary chat**. It leaves Home out of the conversation and skips local chat history. Leaving the temporary chat discards it.

Memory works through the context the app sends with each request. The model runs when you ask for a reply or a letter. No background process runs between conversations.

## Run the browser version on your computer

Install [Node.js 24 LTS](https://nodejs.org/) and [Git](https://git-scm.com/downloads). Open a terminal and run these commands.

```sh
git clone https://github.com/jan-Kamelin/lattice-lite-android.git
cd lattice-lite-android
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in a recent version of Chrome or Edge. If Vite prints a different local address, open that address instead. Keep the terminal running while you chat.

1. Type a message and press **Enter**. Use **Shift+Enter** for a new line.
2. Select **Download** to get [Qwen 2.5 Instruct 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) from Hugging Face. The download is about **491 MB**. The browser caches it for later chats.
3. Wait for the first reply. This small model runs on your CPU through [wllama](https://github.com/ngxson/wllama). Speed and answer quality vary by device and task.

Press **Ctrl+C** in the terminal to stop the app. Next time, open the project folder in a terminal and run `npm run dev` again.

**Prefer a ZIP?** Select **Code → Download ZIP** on GitHub, extract it, and open a terminal inside the folder containing `package.json`. Run `npm ci` and `npm run dev`. This skips the Git installation.

## Optional providers in the browser version

Open **Settings** or click the model name at the top. Choose a provider, enter any required details, and click **Save settings**. If you already sent your first message, click **Retry** to send it to the selected model.

### Ollama

Install [Ollama](https://ollama.com/download), start it, and download a model. For example, run

```sh
ollama pull qwen2.5:7b
```

Choose **Ollama** in Settings. Use **Find installed models** or enter the exact model ID shown by `ollama list`. The browser connects to `http://localhost:11434` on the computer where you opened the app.

If the browser blocks the connection, add your app’s exact origin (for example, `http://localhost:5173`) to [OLLAMA_ORIGINS](https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama) and restart Ollama. Use a local model to keep inference on your device.

### Groq and OpenRouter

Choose **Groq** or **OpenRouter**, enter an available model ID, and paste your [Groq](https://console.groq.com/keys) or [OpenRouter](https://openrouter.ai/keys) API key. The app keeps the key in tab memory. Reloading clears it and returns you to the browser model. Requests go directly to the provider. Its data policies, usage limits, and charges apply.

## Browser controls and privacy

- Search chats with **Ctrl+K** or **⌘K**. Open the **…** menu on a chat to rename or delete it. Deleting a chat leaves kept letters intact.
- **Attach** adds one UTF-8 text or code file. Its contents count toward the message limit. Long conversations send only the recent context that fits.
- Normal history, attachments, and Home are saved in browser storage on the current site. Anyone with access to that browser profile may read them. Clearing site data can erase them and the cached model. Back up Home before switching devices or clearing storage.
- With a cloud provider, messages, recent history, attached text, saved notes, and any active Home context go to that provider when you ask for a reply or letter. Temporary chat still uses your chosen provider.
- Optional microphone dictation depends on browser support. Your browser may send audio to its speech service, even with a local model.

## Test and build the web interface

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run preview
```

The browser tests use simulated provider responses and require no API keys or model downloads. To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable. The production preview normally opens at [http://localhost:4173](http://localhost:4173). A different port has separate browser storage.

For static hosting, upload the contents of `dist/` to an HTTPS site that serves `.wasm` files as `application/wasm`. Local inference needs a secure context (HTTPS or localhost), WebAssembly support, and room for the model in browser storage. If the download fails, check available space, internet access, and site storage permissions, or choose another model in Settings.

## Credits and license

Lattice Lite adapts [FreeLattice’s provider configuration](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/app.html) and [Harmonia’s continuity and letter design](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/modules/continuity.js). Thanks to Kirk Patrick Miller (Chaos2Cured), Harmonia, and the Fractal Family.

[MIT source license](LICENSE) · [FreeLattice MIT notice](LICENSE-FreeLattice) · [Android speech components and distribution terms](android/voice/NOTICE.md)
