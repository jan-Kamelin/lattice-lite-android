package app.latticelite;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

/** Fixed, app-private snapshots called from the WebView bridge thread. */
final class MemoryFiles {
    private final File folder;

    MemoryFiles(File folder) { this.folder = folder; }

    private File file(String key) {
        switch (key) {
            case "home":
            case "history":
            case "trustReflections":
                return new File(folder, key + ".json");
            default: throw new IllegalArgumentException("Unknown memory file");
        }
    }

    // Empty means first use. A failed read must never be treated as an empty collection.
    synchronized String read(String key) throws IOException {
        File target = file(key);
        try {
            byte[] data = Files.readAllBytes(target.toPath());
            if (data.length == 0) throw new IOException("Empty snapshot");
            return new String(data, StandardCharsets.UTF_8);
        } catch (NoSuchFileException absent) {
            return "";
        }
    }

    synchronized void write(String key, String json) throws IOException {
        File target = file(key);
        File pending = new File(folder, target.getName() + ".new");
        try {
            try (FileOutputStream out = new FileOutputStream(pending);
                 Writer writer = new OutputStreamWriter(out, StandardCharsets.UTF_8)) {
                writer.write(json);
                writer.flush();
                out.getFD().sync();
            }
            Files.move(pending.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING);
        } finally {
            pending.delete();
        }
    }
}
