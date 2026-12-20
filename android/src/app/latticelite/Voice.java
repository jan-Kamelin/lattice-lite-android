package app.latticelite;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.media.*;
import android.os.SystemClock;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** UI thread owns session transitions. One worker owns the models, mic and speaker. */
final class Voice {
    interface Events { void emit(int turn, String kind, String value); }
    private static final int RATE = 16000;
    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Events events;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile int epoch;
    private int turn;
    private long model;

    Voice(Context context, Events events) {
        this.context = context;
        this.events = events;
    }

    void listen(int id) {
        turn = id;
        ++epoch;
        capture();
    }

    void stop() {
        ++epoch;
        turn = 0;
        if (!worker.isShutdown()) worker.execute(() -> {
            if (model != 0) Speech.close(model);
            model = 0;
        });
    }

    void destroy() { stop(); worker.shutdown(); }

    private void emit(int token, String kind, String value) {
        main.post(() -> {
            if (token == epoch && turn != 0) events.emit(turn, kind, value);
        });
    }

    private File prepare() throws IOException {
        File dir = new File(context.getNoBackupFilesDir(), "voice-v1");
        File ready = new File(dir, ".ready");
        if (ready.exists()) return dir;
        String prefix = dir.getCanonicalPath() + File.separator;
        try (ZipInputStream zip = new ZipInputStream(new BufferedInputStream(context.getAssets().open("voice.zip")))) {
            ZipEntry entry;
            byte[] buffer = new byte[65536];
            while ((entry = zip.getNextEntry()) != null) {
                File file = new File(dir, entry.getName());
                if (!file.getCanonicalPath().startsWith(prefix)) throw new IOException();
                if (entry.isDirectory()) continue;
                file.getParentFile().mkdirs();
                try (FileOutputStream out = new FileOutputStream(file)) {
                    int n;
                    while ((n = zip.read(buffer)) != -1) out.write(buffer, 0, n);
                }
            }
        }
        if (!ready.createNewFile()) throw new IOException();
        return dir;
    }

    private void capture() {
        int token = epoch;
        worker.execute(() -> {
            try {
                if (token != epoch) return;
                if (model == 0) {
                    File dir = prepare();
                    if (token != epoch) return;
                    model = Speech.open(dir.getPath());
                }
                if (model == 0 || !Speech.start(model)) {
                    emit(token, "error", "Couldn’t load offline speech. Close other apps and try again.");
                    return;
                }
                if (token != epoch) return;
                String text = record(token);
                if (text.isEmpty()) emit(token, "error", "I didn’t catch that. Try again in a quieter spot.");
                else emit(token, "final", text);
            } catch (IOException e) {
                emit(token, "error", "Free up 100 MB of storage for the voice files and try again.");
            } catch (RuntimeException | LinkageError e) {
                emit(token, "error", "Can’t open the microphone. Check access and close other audio apps.");
            }
        });
    }

    private String record(int token) {
        int minimum = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE,
                AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minimum, RATE * 2));
        try {
            mic.startRecording();
            if (mic.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException();
            emit(token, "listening", "");
            short[] samples = new short[RATE / 10];
            float[] pcm = new float[samples.length];
            String last = "";
            while (epoch == token) {
                int n = mic.read(samples, 0, samples.length);
                if (n <= 0) throw new IllegalStateException();
                for (int i = 0; i < n; ++i) pcm[i] = samples[i] / 32768f;
                String text = Speech.hear(model, pcm, n, RATE).trim();
                if (!last.equals(text)) emit(token, "partial", text);
                last = text;
                if (Speech.endpoint(model)) return text;
            }
            return "";
        } finally {
            mic.release();
        }
    }

    void speak(int id, String text) {
        if (turn == 0 || turn != id) return;
        int token = ++epoch;
        worker.execute(() -> {
            try {
                if (token != epoch || model == 0) return;
                int rate = Speech.rate(model);
                String remaining = text.trim();
                boolean played = false;
                while (token == epoch && !remaining.isEmpty()) {
                    int end = Math.min(160, remaining.length());
                    if (end < remaining.length()) {
                        int word = remaining.lastIndexOf(' ', end);
                        if (word > 0) end = word;
                    }
                    String chunk = remaining.substring(0, end).split("(?<=[.!?])\\s+", 2)[0];
                    remaining = remaining.substring(chunk.length()).trim();
                    float[] pcm = Speech.say(model, chunk.getBytes(StandardCharsets.UTF_8));
                    if (token != epoch) return;
                    if (pcm == null || pcm.length == 0) continue;
                    emit(token, "speaking", "");
                    play(token, rate, pcm);
                    played = true;
                }
                if (!played) throw new IllegalStateException();
                SystemClock.sleep(250); // Allow the speaker and room echo to settle.
                emit(token, "done", "");
            } catch (RuntimeException | LinkageError e) {
                emit(token, "error", "Couldn’t play the reply. You can still read it in chat.");
            }
        });
    }

    private void play(int token, int rate, float[] pcm) {
        AudioTrack player = new AudioTrack.Builder()
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                .setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.length * 4).build();
        try {
            if (player.write(pcm, 0, pcm.length, AudioTrack.WRITE_BLOCKING) != pcm.length)
                throw new IllegalStateException();
            if (token != epoch) return;
            player.play();
            long deadline = SystemClock.elapsedRealtime() + 3000 + pcm.length * 1000L / rate;
            while (token == epoch && player.getPlaybackHeadPosition() < pcm.length) {
                if (SystemClock.elapsedRealtime() > deadline) throw new IllegalStateException();
                SystemClock.sleep(25);
            }
            player.stop();
        } finally {
            player.release();
        }
    }
}
