package app.latticelite;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class MainActivity extends Activity implements ChatService.Client {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private static final int NOTIFICATIONS = 22, MICROPHONE = 23;
    private WebView page;
    private Store store;
    private volatile ChatService chat;
    private boolean bound, visible;
    private int pendingTurn;
    private String initialChat;
    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            chat = ((ChatService.LocalBinder) binder).service();
            chat.attach(MainActivity.this, visible);
        }
        @Override public void onServiceDisconnected(ComponentName name) { chat = null; }
    };
    private ValueCallback<Uri[]> chooser;
    private String backup;
    private boolean dark;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        page = new WebView(this);
        initialChat = getIntent().getStringExtra(ChatService.CHAT_ID);
        bound = bindService(new Intent(this, ChatService.class), connection, BIND_AUTO_CREATE);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.addView(page);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        page.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(ROOT)) {
                    String path = request.getUrl().getPath().substring(1);
                    if (path.matches("(index.html|mark.svg|assets/[a-zA-Z0-9_.-]+)")) {
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ?
                            "text/css" : path.endsWith(".js") ? "application/javascript" :
                            path.endsWith(".svg") ? "image/svg+xml" : "font/woff2";
                        try {
                            WebResourceResponse res = new WebResourceResponse(mime, "utf-8", getAssets().open(path));
                            res.setResponseHeaders(Collections.singletonMap("Content-Security-Policy",
                                "default-src 'self'; connect-src 'none'; object-src 'none'; frame-src 'none'; " +
                                "base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'"));
                            return res;
                        } catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                        .addCategory(Intent.CATEGORY_OPENABLE), 20);
                } catch (ActivityNotFoundException e) {
                    chooser.onReceiveValue(null);
                    chooser = null;
                }
                return true;
            }
        });
        page.addJavascriptInterface(new Bridge(), "LatticeAndroid");
        page.loadUrl(ROOT + "index.html");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == 20 && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (request == 21 && backup != null) {
            if (uri != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(backup.getBytes(StandardCharsets.UTF_8));
                    Toast.makeText(this, "Home exported", Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    Toast.makeText(this, "Could not save backup", Toast.LENGTH_LONG).show();
                }
            }
            backup = null;
        }
    }

    @Override public void replyEvent(String kind, String text) {
        if (!isDestroyed()) page.evaluateJavascript("window.latticeReply?.(" +
            JSONObject.quote(kind) + "," + JSONObject.quote(text) + ")", null);
    }

    @Override public void voiceEvent(int turn, String kind, String text) {
        if (!isDestroyed()) page.evaluateJavascript("window.latticeVoice?.(" + turn + "," +
            JSONObject.quote(kind) + "," + JSONObject.quote(text) + ")", null);
    }

    // Ask once in context. Notification denial never blocks local chat.
    private boolean needsNotificationPrompt() {
        return Build.VERSION.SDK_INT >= 33 && visible &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
            !store.prefs.getBoolean("askedNotifications", false);
    }

    private void requestAccess(boolean microphone) {
        List<String> permissions = new ArrayList<>();
        if (microphone) permissions.add(Manifest.permission.RECORD_AUDIO);
        if (needsNotificationPrompt()) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS);
            store.prefs.edit().putBoolean("askedNotifications", true).apply();
        }
        if (!permissions.isEmpty()) requestPermissions(permissions.toArray(new String[0]),
            microphone ? MICROPHONE : NOTIFICATIONS);
    }

    private void listen(int turn, boolean start) {
        if (isDestroyed()) return;
        if (chat == null || (start && !visible)) {
            voiceEvent(turn, "error", "Open Lattice Lite and retry voice chat.");
            return;
        }
        if (start && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingTurn = turn;
            requestAccess(true);
        } else {
            chat.listen(turn, start);
            if (start) requestAccess(false);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == MICROPHONE && pendingTurn != 0) {
            int turn = pendingTurn;
            pendingTurn = 0;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                listen(turn, true);
            else voiceEvent(turn, "error", "Allow microphone access in Android settings, then try again.");
        }
    }

    @Override protected void onStart() {
        super.onStart();
        visible = true;
        if (chat != null) chat.visible(true);
    }

    @Override protected void onStop() {
        visible = false;
        if (chat != null) chat.visible(false);
        super.onStop();
    }

    private boolean busy() {
        ChatService service = chat;
        return service != null && service.busy();
    }

    public final class Bridge {
        private final MemoryFiles memoryFiles = new MemoryFiles(getFilesDir());

        @JavascriptInterface public String readMemory(String key) {
            try { return memoryFiles.read(key); }
            catch (IOException | RuntimeException failed) { return null; }
        }
        @JavascriptInterface public boolean writeMemory(String key, String value) {
            try { memoryFiles.write(key, value); return true; }
            catch (IOException | RuntimeException failed) { return false; }
        }

        @JavascriptInterface public void backgroundVoice(boolean enabled) {
            store.prefs.edit().putBoolean("backgroundVoice", enabled).apply();
        }
        @JavascriptInterface public void openSettings(String section) {
            runOnUiThread(() -> {
                Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null));
                Intent target = "notifications".equals(section)
                    ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()) : details;
                try { startActivity(target); }
                catch (ActivityNotFoundException unavailable) {
                    try { startActivity(details); }
                    catch (ActivityNotFoundException ignored) {
                        Toast.makeText(MainActivity.this, "Open Lattice Lite in Android Settings", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }
        @JavascriptInterface public String initialChat() { return initialChat == null ? "" : initialChat; }
        @JavascriptInterface public void listen(int turn, boolean start) {
            runOnUiThread(() -> MainActivity.this.listen(turn, start));
        }
        @JavascriptInterface public void speak(int turn, String text) {
            runOnUiThread(() -> { if (chat != null) chat.speak(turn, text); });
        }
        @JavascriptInterface public void endVoice() {
            runOnUiThread(() -> {
                pendingTurn = 0;
                if (chat != null) chat.endVoice();
            });
        }

        @JavascriptInterface public String state() throws JSONException { return store.state(); }

        @JavascriptInterface public String choose(String id) {
            Variant v = Variant.valueOf(id);
            if (Transfer.active() || busy()) return "Finish the current task first.";
            String reason = store.check(v, store.memory(), store.folder.getUsableSpace());
            if (!reason.isEmpty()) return reason;
            Transfer.error = "";
            if (store.ready(v)) store.select(v);
            else {
                try {
                    startForegroundService(new Intent(MainActivity.this, Transfer.class).putExtra("variant", id));
                } catch (RuntimeException e) { return "Open the app in the foreground and retry."; }
            }
            return "";
        }

        @JavascriptInterface public void pause() { if (Transfer.running != null) Transfer.paused = true; }

        @JavascriptInterface public String wikipedia(String action) {
            File dir = store.folder;
            if ("pause".equals(action)) {
                if (Transfer.wiki) Transfer.paused = true;
                return "";
            }
            if (Transfer.active() || busy()) return "Finish the current task first.";
            if ("enable".equals(action) || "disable".equals(action)) {
                store.prefs.edit().putBoolean("wikiEnabled", "enable".equals(action)).apply();
                return "";
            }
            Transfer.wikiError = "";
            if ("remove".equals(action)) {
                WikiArchive.close();
                for (File file : new File[] { WikiArchive.book(dir), WikiArchive.index(dir),
                        WikiArchive.partial(dir), new File(WikiArchive.index(dir) + ".new") }) {
                    if (file.exists() && !file.delete()) return "Couldn’t remove Wikipedia. Try again.";
                }
                return "";
            }
            if (!"download".equals(action) || WikiArchive.ready(dir)) return "";
            long saved = WikiArchive.partial(dir).length();
            if (dir.getUsableSpace() < WikiArchive.SIZE - (saved <= WikiArchive.SIZE ? saved : 0) + (40L << 20))
                return "Free up storage for Wikipedia and its title index, then retry.";
            try {
                startForegroundService(new Intent(MainActivity.this, Transfer.class).putExtra("variant", "WIKIPEDIA"));
            } catch (RuntimeException e) { return "Open the app in the foreground and retry."; }
            return "";
        }

        @JavascriptInterface public void remove(String id) {
            if (Transfer.active() || busy()) return;
            Variant v = Variant.valueOf(id);
            if (v == store.current()) store.prefs.edit().remove("active").apply();
            store.part(v).delete();
            store.file(v).delete();
            Transfer.error = "";
            ChatService.releaseModel();
        }

        @JavascriptInterface public void generate(String json, String mode, String chatId) {
            runOnUiThread(() -> {
                if (chat == null) { replyEvent("error", "Chat is starting. Please retry."); return; }
                chat.generate(json, mode, chatId);
                if ("reply".equals(mode) || "web".equals(mode)) requestAccess(false);
            });
        }
        @JavascriptInterface public void replyStored(String token) {
            runOnUiThread(() -> { if (chat != null) chat.replyStored(token); });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> { if (chat != null) chat.cancel(); });
        }
        @JavascriptInterface public void exportHome(String contents) {
            runOnUiThread(() -> {
                backup = contents;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, "lattice-home.json"), 21);
                } catch (ActivityNotFoundException e) {
                    backup = null;
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void theme(boolean night) {
            runOnUiThread(() -> {
                dark = night;
                int color = dark ? Color.rgb(25,25,33) : Color.WHITE;
                ((View)page.getParent()).setBackgroundColor(color);
                page.setBackgroundColor(color);
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
                getWindow().getDecorView().setSystemUiVisibility(night ? 0 :
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            });
        }
    }

    @Override public void onBackPressed() {
        page.evaluateJavascript("window.latticeBack?.()", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }
    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN && !busy()) ChatService.releaseModel();
    }
    @Override protected void onDestroy() {
        if (chat != null) chat.detach(this);
        chat = null;
        if (bound) unbindService(connection);
        page.removeJavascriptInterface("LatticeAndroid");
        page.destroy();
        super.onDestroy();
    }
}
