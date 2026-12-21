package app.latticelite;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.*;
import org.json.*;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

/** Bound for the lifetime of the chat UI and promoted only during a reply or active voice call. */
public final class ChatService extends Service {
    interface Client {
        void voiceEvent(int turn, String kind, String text);
        void replyEvent(String kind, String text);
    }
    final class LocalBinder extends Binder {
        ChatService service() { return ChatService.this; }
    }

    private static final String ACTIVE = "chat-running";
    static final String READY = "reply-ready";
    private static final int ONGOING_ID = 10, READY_ID = 11;
    private static final String END = "app.latticelite.END_VOICE";
    static final String CHAT_ID = "app.latticelite.CHAT_ID";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ChatSession session = new ChatSession();
    private NotificationManager manager;
    private Store store;
    private Voice voice;
    private Client client;
    private int voiceTurn;
    private String voiceStatus;
    private String pendingChat;
    private volatile Engine generating;
    private WebSearch lookup;

    @Override public IBinder onBind(Intent intent) { return new LocalBinder(); }

    @Override public void onCreate() {
        super.onCreate();
        store = new Store(this);
        manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(ACTIVE, "Active conversations",
            NotificationManager.IMPORTANCE_LOW));
        manager.createNotificationChannel(new NotificationChannel(READY, "Replies",
            NotificationManager.IMPORTANCE_DEFAULT));
        voice = new Voice(this, (turn, kind, text) -> {
            if (!session.voice() || turn != voiceTurn || client == null) return;
            switch (kind) {
                case "listening": updateVoice("Listening · Speak, then pause"); break;
                case "final": updateVoice("Thinking · Microphone off"); break;
                case "speaking": updateVoice("Speaking · Microphone off"); break;
                case "done": updateVoice("Getting ready to listen"); break;
                case "error": endVoice(); break;
            }
            client.voiceEvent(turn, kind, text);
        });
    }

    void attach(Client ui, boolean visible) {
        client = ui;
        visible(visible);
    }

    void visible(boolean value) {
        session.visible(value);
        if (value) manager.cancel(READY_ID);
        else if (session.voice() && !store.prefs.getBoolean("backgroundVoice", true)) endCall();
    }

    void detach(Client ui) {
        if (client != ui) return;
        client = null;
        cancel();
        endVoice();
        finishSession();
        releaseModel();
    }

    private PendingIntent open(int id, String chatId) {
        Intent intent = new Intent(this, MainActivity.class);
        if (!chatId.isEmpty()) intent.putExtra(CHAT_ID, chatId);
        return PendingIntent.getActivity(this, id, intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Builder message(String channel, int id, String chatId) {
        return new Notification.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_chat)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open(id, chatId));
    }

    private Notification ongoing(boolean talking) {
        Notification.Builder notice = message(ACTIVE, ONGOING_ID, "")
            .setOngoing(true).setOnlyAlertOnce(true)
            .setContentTitle(talking ? "Voice chat is active" : "Writing a reply")
            .setContentText(talking ? voiceStatus :
                lookup != null ? "Searching the web with Exa" : "Running Gemma on your phone");
        if (Build.VERSION.SDK_INT >= 31 && talking)
            notice.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (talking) {
            Intent stop = new Intent(this, ChatService.class).setAction(END)
                .putExtra("session", session.generation());
            PendingIntent end = PendingIntent.getService(this, (int) session.generation(), stop,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            notice.addAction(new Notification.Action.Builder(null, "End voice chat", end).build());
        } else notice.setProgress(0, 0, true);
        return notice.build();
    }

    private void updateVoice(String status) {
        if (status.equals(voiceStatus)) return;
        voiceStatus = status;
        if (!manager.areNotificationsEnabled()) return;
        try { manager.notify(ONGOING_ID, ongoing(true)); }
        catch (SecurityException denied) { /* Android still tracks the foreground service. */ }
    }

    private boolean startSession(ChatSession.Mode mode) {
        if (!session.begin(mode)) return false;
        try {
            // Already bound. Start and promote synchronously while the initiating activity is visible.
            startService(new Intent(this, ChatService.class));
            boolean talking = session.voice();
            if (talking) voiceStatus = "Getting ready to listen";
            Notification notice = ongoing(talking);
            if (Build.VERSION.SDK_INT >= 29) {
                int types = 0;
                if (talking) {
                    types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
                    if (Build.VERSION.SDK_INT >= 30) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                } else if (Build.VERSION.SDK_INT >= 34) types = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
                startForeground(ONGOING_ID, notice, types);
            } else startForeground(ONGOING_ID, notice);
            return true;
        } catch (RuntimeException unavailable) {
            finishSession();
            return false;
        }
    }

    private void finishSession() {
        if (!session.active()) return;
        pendingChat = null;
        session.end();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && END.equals(intent.getAction()) &&
                session.canEndVoice(intent.getLongExtra("session", -1))) {
            endCall();
        }
        if (!session.active()) stopSelf(startId);
        return START_NOT_STICKY;
    }

    void listen(int turn, boolean start) {
        if (client == null) return;
        if (start && !startSession(ChatSession.Mode.VOICE)) {
            client.voiceEvent(turn, "error", "Open Lattice Lite and retry voice chat.");
            return;
        }
        // A delayed auto-listen callback cannot start a microphone after the call has ended.
        if (!session.voice()) {
            client.voiceEvent(turn, "ended", "");
            return;
        }
        voiceTurn = turn;
        voice.listen(turn);
    }

    void speak(int turn, String text) {
        if (session.voice() && turn == voiceTurn) voice.speak(turn, text);
    }

    private void endCall() {
        int turn = voiceTurn;
        endVoice();
        if (client != null) client.voiceEvent(turn, "ended", "");
    }

    void endVoice() {
        if (!session.voice()) return;
        voiceTurn = 0;
        voice.stop();
        cancel();
        finishSession();
    }

    void cancel() {
        Engine engine = generating;
        if (engine != null) engine.cancelled = true;
        if (lookup != null) lookup.cancel();
    }

    boolean busy() { return generating != null; }
    static void releaseModel() { worker.execute(Engine::release); }

    void generate(String json, String mode, String chatId) {
        Client ui = client;
        if (ui == null) return;
        if (busy()) { ui.replyEvent("error", "Wait for the current reply to finish."); return; }
        if ("voice".equals(mode) && !session.voice()) { ui.replyEvent("done", ""); return; }
        Variant v = store.current();
        if (v == null) { ui.replyEvent("error", "Select an installed model in Settings."); return; }
        WebSearch search = "web".equals(mode) ? new WebSearch() : null;
        boolean typed = search != null || "reply".equals(mode);
        lookup = search;
        if (typed && !startSession(ChatSession.Mode.REPLY)) {
            lookup = null;
            ui.replyEvent("error", "Couldn’t start the reply. Return to Lattice Lite and retry.");
            return;
        }
        Engine engine = new Engine(text -> main.post(() -> {
            if (client == ui) ui.replyEvent("text", text);
        }));
        generating = engine;
        worker.execute(() -> {
            String error = "";
            try {
                JSONArray messages = new JSONArray(json);
                if (store.memory().lowMemory)
                    throw new IllegalStateException("Memory is low. Close other apps or select a smaller Gemma.");
                if (search != null && !engine.cancelled) {
                    JSONObject last = messages.getJSONObject(messages.length() - 1);
                    if (!"user".equals(last.getString("role")))
                        throw new IllegalStateException("Enter a question to search.");
                    String question = last.getString("content");
                    JSONArray sources = search.search(question);
                    last.put("content", WebSearch.prompt(question, sources));
                    main.post(() -> {
                        if (client != ui || engine.cancelled || generating != engine) return;
                        lookup = null;
                        ui.replyEvent("sources", sources.toString());
                        if (manager.areNotificationsEnabled()) {
                            try { manager.notify(ONGOING_ID, ongoing(false)); }
                            catch (SecurityException denied) { /* Notifications are optional. */ }
                        }
                    });
                } else if (!engine.cancelled && ("reply".equals(mode) || "voice".equals(mode))
                        && store.wikiEnabled()) {
                    JSONObject last = messages.getJSONObject(messages.length() - 1);
                    String question = last.getString("content");
                    if ("user".equals(last.getString("role")) && Wikipedia.eligible(question)) {
                        JSONArray hits;
                        try {
                            String previous = "";
                            for (int i = messages.length() - 2; i > 0; i--) {
                                JSONObject prior = messages.getJSONObject(i);
                                if ("user".equals(prior.getString("role"))) {
                                    previous = prior.getString("content");
                                    break;
                                }
                            }
                            hits = Wikipedia.search(store.folder, question, previous, () -> engine.cancelled);
                        } catch (java.io.IOException | RuntimeException | LinkageError problem) {
                            throw new IllegalStateException("Couldn’t read offline Wikipedia. Disable it or download it again in Settings.");
                        }
                        String payload = hits.toString();
                        main.post(() -> {
                            if (client == ui && !engine.cancelled) ui.replyEvent("sources", payload);
                        });
                        if (hits.length() == 0 && Wikipedia.explicit(question))
                            engine.respond("I couldn’t find that in offline Wikipedia. Try another article title.");
                        else
                            last.put("content", Wikipedia.prompt(question, hits));
                    }
                }
                List<String> turns = new ArrayList<>();
                for (int i = 1; i < messages.length(); i++) {
                    JSONObject msg = messages.getJSONObject(i);
                    String role = msg.getString("role").equals("user") ? "user" : "model";
                    turns.add(role + "\n" + Engine.quote(msg.getString("content")));
                }
                JSONObject system = messages.getJSONObject(0);
                if (!engine.cancelled && !engine.hasText()) engine.run(store.file(v).getPath(), system.getString("content"),
                        turns, Math.max(1, store.cores / 2), system.optString("compact", ""));
            } catch (Exception e) {
                error = e.getMessage() == null ? "Unable to run Gemma." : e.getMessage();
            }
            String result = error;
            main.post(() -> {
                generating = null;
                lookup = null;
                if (client != ui) return;
                // Keep the service alive through the UI's local history write. A stalled
                // renderer must not leave an ongoing notification behind indefinitely.
                String token = "";
                if (typed) {
                    token = session.complete(result.isEmpty(), engine.cancelled, engine.hasText());
                    if (!token.isEmpty()) {
                        pendingChat = chatId;
                        final String current = token;
                        main.postDelayed(() -> replyStored(current), 30000);
                    } else finishSession();
                }
                ui.replyEvent(result.isEmpty() ? "done" : "error", result.isEmpty() ? token : result);
            });
        });
    }

    void replyStored(String token) {
        if (!session.matches(token)) return;
        boolean alert = session.shouldNotify();
        String id = pendingChat;
        finishSession();
        if (!alert || !manager.areNotificationsEnabled()) return;
        Notification ready = message(READY, READY_ID, id)
            .setContentTitle("Your reply is ready").setContentText("Tap to read it in Lattice Lite")
            .setCategory(Notification.CATEGORY_MESSAGE).setAutoCancel(true).build();
        try { manager.notify(READY_ID, ready); }
        catch (SecurityException denied) { /* Permission changed during generation. */ }
    }

    @Override public void onDestroy() {
        client = null;
        cancel();
        voice.destroy();
        finishSession();
        super.onDestroy();
    }
}
