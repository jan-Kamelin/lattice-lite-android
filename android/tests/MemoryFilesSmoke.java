package app.latticelite;

import java.nio.file.*;
import java.io.IOException;

public class MemoryFilesSmoke {
    static void check(boolean ok) { if (!ok) throw new AssertionError(); }

    public static void main(String[] args) throws IOException {
        Path folder = Files.createTempDirectory(Paths.get("android/build"), "memory-test");
        MemoryFiles files = new MemoryFiles(folder.toFile());
        check(files.read("home").isEmpty());
        String large = "{\"memory\":\"" + "🌱 café tea ".repeat(500000) + "\"}";
        try {
            files.write("home", large);
            files.write("history", "[]");
            files.write("trustReflections", "[]");
            check(new MemoryFiles(folder.toFile()).read("home").equals(large));
            check(files.read("history").equals("[]"));
            try { files.write("../home", "bad"); throw new AssertionError(); }
            catch (IllegalArgumentException expected) {}
            Files.createDirectory(folder.resolve("home.json.new"));
            try { files.write("home", "{}"); throw new AssertionError(); }
            catch (IOException expected) {}
            check(files.read("home").equals(large));
            files.write("home", "{}");
            check(files.read("home").equals("{}"));
            System.out.println("Large snapshot, failed write, key and restart checks passed");
        } finally {
            for (String file : new String[]{"home.json","history.json","trustReflections.json","home.json.new"})
                Files.deleteIfExists(folder.resolve(file));
            Files.delete(folder);
        }
    }
}
