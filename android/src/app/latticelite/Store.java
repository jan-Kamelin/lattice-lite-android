package app.latticelite;

import android.app.ActivityManager;
import android.app.NotificationManager;
import android.app.NotificationChannel;
import android.content.pm.PackageManager;
import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;

final class Store {
    private final Context app;
    final File folder;
    final SharedPreferences prefs;
    final ActivityManager manager;
    final int cores = Runtime.getRuntime().availableProcessors();

    Store(Context context) {
        app = context.getApplicationContext();
        folder = context.getNoBackupFilesDir();
        prefs = context.getSharedPreferences("models", Context.MODE_PRIVATE);
        manager = context.getSystemService(ActivityManager.class);
    }
    File file(Variant v) { return new File(folder, v.sha + ".gguf"); }
    File part(Variant v) { return new File(folder, v.sha + ".part"); }
    boolean ready(Variant v) { return file(v).length() == v.size; }
    long saved(Variant v) { return ready(v) ? v.size : Math.min(part(v).length(), v.size); }
    void select(Variant v) { prefs.edit().putString("active", v.name()).apply(); }
    Variant current() {
        String choice = prefs.getString("active", "");
        for (Variant v : Variant.values()) if (v.name().equals(choice) && ready(v)) return v;
        return null;
    }
    ActivityManager.MemoryInfo memory() {
        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        return info;
    }
    String check(Variant v, ActivityManager.MemoryInfo info, long disk) {
        if (info.lowMemory) return "Close other apps to free up RAM";
        if (manager.isLowRamDevice() && v != Variant.SMALL) return "Use the compact model on this device";
        return v.check(info.totalMem, info.availMem, disk, cores, saved(v));
    }
    boolean wikiEnabled() {
        return prefs.getBoolean("wikiEnabled", true) && WikiArchive.ready(folder);
    }

    private JSONObject wikiState() throws JSONException {
        boolean installed = WikiArchive.ready(folder);
        boolean busy = Transfer.wiki;
        long saved = installed ? WikiArchive.SIZE : Math.min(WikiArchive.partial(folder).length(), WikiArchive.SIZE);
        return new JSONObject().put("installed", installed).put("enabled", wikiEnabled())
            .put("saved", saved).put("size", WikiArchive.SIZE).put("busy", busy)
            .put("verifying", busy && Transfer.verifying).put("indexing", busy && Transfer.indexing)
            .put("error", Transfer.wikiError);
    }

    String state() throws JSONException {
        ActivityManager.MemoryInfo info = memory();
        long disk = folder.getUsableSpace();
        JSONArray models = new JSONArray();
        Variant best = null;
        for (Variant v : Variant.values()) {
            String reason = check(v, info, disk);
            if (reason.isEmpty()) best = v;
            models.put(new JSONObject().put("id", v.name()).put("label", v.label)
                .put("size", v.size).put("saved", saved(v)).put("installed", ready(v)).put("reason", reason));
        }
        Variant active = current(), busy = Transfer.running;
        NotificationManager notifications = app.getSystemService(NotificationManager.class);
        NotificationChannel replies = notifications.getNotificationChannel(ChatService.READY);
        boolean alerts = notifications.areNotificationsEnabled() &&
            (replies == null || replies.getImportance() != NotificationManager.IMPORTANCE_NONE);
        return new JSONObject()
            .put("notifications", alerts)
            .put("microphone", app.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            .put("backgroundVoice", prefs.getBoolean("backgroundVoice", true))
            .put("total", info.totalMem).put("free", info.availMem)
            .put("disk", disk).put("cores", cores).put("models", models)
            .put("active", active == null ? "" : active.name())
            .put("best", best == null ? "" : best.name())
            .put("busy", busy == null ? "" : busy.name())
            .put("wiki", wikiState())
            .put("verifying", busy != null && Transfer.verifying).put("error", Transfer.error).toString();
    }
}
