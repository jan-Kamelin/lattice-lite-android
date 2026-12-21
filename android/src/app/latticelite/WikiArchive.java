package app.latticelite;

import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.function.BooleanSupplier;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

/** Reader for the one pinned Kiwix Top Mini archive, not a general ZIM importer.
 *  The transfer service verifies the entire archive before calling build(). */
final class WikiArchive {
    static final long SIZE = 296858160L;
    static final String SHA = "9e75b5f03b4ff61864772d811bd9715c9cdc27a429229abb779aaa3cc3aa8e05";
    static final String NAME = "wikipedia_en_top_mini_2026-09.zim";
    static final String MIRROR = "https://dumps.wikimedia.org/kiwix/zim/wikipedia/" + NAME;
    static final String BACKUP = "https://github.com/jan-Kamelin/lattice-lite-android/releases/download/v1.7.0/" + NAME;
    private static final int ENTRIES = 705601;
    private static final int MASK = (1 << 20) - 1;
    private static final long REDIRECT = 1L << 20;
    private static final int MAX_CLUSTER = 4 << 20;
    private static native byte[] unpack(byte[] input);
    private static final class Decoder {
        static { System.loadLibrary("wiki"); }
        static byte[] decode(byte[] compressed) { return unpack(compressed); }
    }

    static File book(File dir) { return new File(dir, NAME); }
    static File index(File dir) { return new File(dir, NAME + ".index"); }
    static File partial(File dir) { return new File(dir, NAME + ".part"); }
    static boolean ready(File dir) {
        return book(dir).length() == SIZE && index(dir).length() == 8L * ENTRIES;
    }

    private final ByteBuffer data;
    private final int paths, clusters;

    private static ByteBuffer map(File file, long expected) throws IOException {
        try (FileInputStream in = new FileInputStream(file)) {
            if (in.getChannel().size() != expected) throw new IOException("Incomplete Wikipedia file");
            return in.getChannel().map(FileChannel.MapMode.READ_ONLY, 0, expected);
        }
    }

    private WikiArchive(File file) throws IOException {
        data = map(file, SIZE).order(ByteOrder.LITTLE_ENDIAN);
        if (data.getInt(0) != 0x044d495a || data.getInt(24) != ENTRIES)
            throw new IOException("Wrong Wikipedia edition");
        paths = Math.toIntExact(data.getLong(32));
        clusters = Math.toIntExact(data.getLong(48));
    }

    private int entry(int id) throws IOException {
        if (id < 0 || id >= ENTRIES) throw new IOException("Invalid article");
        return Math.toIntExact(data.getLong(paths + 8 * id));
    }

    private String string(int pos) throws IOException {
        int end = pos;
        while (data.get(end) != 0) {
            if (++end - pos > 8192) throw new IOException("Invalid path");
        }
        byte[] bytes = new byte[end - pos];
        data.position(pos);
        data.get(bytes);
        return new String(bytes, StandardCharsets.UTF_8);
    }

    static String normalize(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        StringBuilder b = new StringBuilder(lower.length());
        boolean space = false;
        for (int i = 0; i < lower.length(); i++) {
            char c = lower.charAt(i);
            if (Character.isLetterOrDigit(c)) {
                if (space && b.length() > 0) b.append(' ');
                b.append(c);
                space = false;
            } else if (c != '\'' && c != '’') space = true;
        }
        return b.toString();
    }

    // A sorted 43-bit fingerprint and a 20-bit entry number per title.
    // Always compare the actual normalized path before accepting a hit.
    private static long key(String text) {
        long h = 0xcbf29ce484222325L;
        for (int i = 0; i < text.length(); i++) h = (h ^ text.charAt(i)) * 1099511628211L;
        return h << 21;
    }

    static void build(File file, File index, BooleanSupplier stopped) throws IOException {
        WikiArchive archive = new WikiArchive(file);
        long[] keys = new long[ENTRIES];
        for (int i = 0; i < ENTRIES; i++) {
            if ((i & 1023) == 0 && stopped.getAsBoolean()) throw new InterruptedIOException();
            int p = archive.entry(i);
            int mime = archive.data.getShort(p);
            if ((mime != -1 && mime != 7) || archive.data.get(p + 3) != 'C') {
                keys[i] = Long.MAX_VALUE;
                continue;
            }
            boolean alias = mime == -1;
            String path = archive.string(p + (alias ? 12 : 16));
            keys[i] = key(normalize(path)) | (alias ? REDIRECT : 0) | i;
        }
        Arrays.sort(keys);
        File tmp = new File(index + ".new");
        try {
            try (FileOutputStream raw = new FileOutputStream(tmp);
                 DataOutputStream out = new DataOutputStream(new BufferedOutputStream(raw))) {
                for (long value : keys) out.writeLong(value);
                out.flush();
                raw.getFD().sync();
            }
            if (stopped.getAsBoolean()) throw new InterruptedIOException();
            Files.move(tmp.toPath(), index.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally { tmp.delete(); }
    }

    private int lookup(LongBuffer keys, String query) throws IOException {
        long hash = key(query);
        int lo = 0, hi = ENTRIES;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (keys.get(mid) < hash) lo = mid + 1; else hi = mid;
        }
        int fallback = -1;
        for (; lo < ENTRIES; lo++) {
            long value = keys.get(lo);
            if ((value >>> 21) != (hash >>> 21) || value == Long.MAX_VALUE) break;
            int p = entry((int)value & MASK);
            String path = string(p + (data.getShort(p) == -1 ? 12 : 16));
            if (!normalize(path).equals(query)) continue;
            // Prefer Cat to .cat when punctuation was stripped.
            boolean exact = path.replace('_', ' ').equalsIgnoreCase(query);
            for (int depth = 0; depth < 8 && data.getShort(p) == -1; depth++)
                p = entry(data.getInt(p + 8));
            if (data.getShort(p) == 7 && data.get(p + 3) == 'C') {
                if (exact) return p;
                if (fallback < 0) fallback = p;
            }
        }
        return fallback;
    }

    private Article read(int p) throws IOException {
        int cluster = data.getInt(p + 8), blob = data.getInt(p + 12);
        if (cluster < 0 || cluster >= data.getInt(28) - 1 || blob < 0 || blob >= MAX_CLUSTER / 4)
            throw new IOException("Invalid cluster");
        int pos = Math.toIntExact(data.getLong(clusters + cluster * 8));
        int end = Math.toIntExact(data.getLong(clusters + cluster * 8 + 8));
        if (data.get(pos) != 5 || end - pos <= 1 || end - pos > MAX_CLUSTER)
            throw new IOException("Unsupported cluster");
        byte[] compressed = new byte[end - pos - 1];
        data.position(pos + 1);
        data.get(compressed);
        byte[] raw = Decoder.decode(compressed);
        if (raw == null || raw.length < blob * 4 + 8) throw new IOException("Unable to read article");
        ByteBuffer offsets = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
        int from = offsets.getInt(blob * 4), to = offsets.getInt(blob * 4 + 4);
        if (from < 0 || to <= from || to > raw.length) throw new IOException("Invalid excerpt");
        String path = string(p + 16);
        String html = new String(raw, from, to - from, StandardCharsets.UTF_8);
        // Never load a WebView, resolve URLs or execute article HTML.
        Document doc = Jsoup.parse(html);
        doc.select("table, sup.reference, script, style, .mw-editsection, .noprint, .hatnote").remove();
        List<String> paragraphs = new ArrayList<>();
        for (Element el : doc.select("section p")) {
            String text = el.text();
            if (text.length() > 25) paragraphs.add(text);
        }
        String title = doc.title();
        if (title.isEmpty()) title = path.replace('_', ' ');
        Element revision = doc.selectFirst("a[href^=https://en.wikipedia.org/wiki/?title=][href*=oldid]");
        String link = revision == null ? "" : revision.attr("href");
        if (!link.matches("https://en[.]wikipedia[.]org/wiki/\\?title=\\S+&oldid=[0-9]+"))
            link = "https://en.wikipedia.org/wiki/" + java.net.URLEncoder.encode(path, "UTF-8");
        return new Article(title, link, paragraphs);
    }

    static final class Article {
        final String title, url;
        final List<String> paragraphs;
        Article(String title, String url, List<String> paragraphs) {
            this.title = title;
            this.url = url;
            this.paragraphs = paragraphs;
        }
    }

    // A single pinned edition is shared across lookups. Buffer positions are
    // mutable, so the same lock protects the reader and removal.
    private static WikiArchive cached;
    private static File directory;
    private static LongBuffer keys;

    static synchronized void close() {
        cached = null;
        keys = null;
        directory = null;
    }

    static synchronized List<Article> find(File dir, List<String> topics, BooleanSupplier stopped) throws IOException {
        if (topics.isEmpty() || stopped.getAsBoolean()) return Collections.emptyList();
        if (!dir.equals(directory)) {
            close();
            cached = new WikiArchive(book(dir));
            keys = map(index(dir), ENTRIES * 8L).asLongBuffer();
            directory = dir;
        }
        WikiArchive wiki = cached;
        List<Article> results = new ArrayList<>();
        Set<Integer> visited = new HashSet<>();
        List<String> used = new ArrayList<>();
        for (String topic : topics) {
            if (stopped.getAsBoolean()) break;
            boolean covered = false;
            for (String hit : used) if ((" " + hit + " ").contains(" " + topic + " ")) covered = true;
            if (covered) continue;
            int p = wiki.lookup(keys, topic);
            if (p < 0 || !visited.add(p)) continue;
            Article article = wiki.read(p);
            if (article.paragraphs.isEmpty()) continue;
            results.add(article);
            used.add(topic);
            if (results.size() == 2) break;
        }
        return results;
    }
}
