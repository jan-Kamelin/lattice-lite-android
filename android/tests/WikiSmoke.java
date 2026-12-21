package app.latticelite;

import java.io.*;
import java.util.Collections;
import org.json.JSONArray;
import org.json.JSONObject;

public class WikiSmoke {
    static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }

    static JSONArray lookup(File dir, String query, String previous, String title, String excerpt) throws Exception {
        check(Wikipedia.eligible(query), query);
        JSONArray hits = Wikipedia.search(dir, query, previous, () -> false);
        check(hits.length() > 0 && hits.length() <= 2, query);
        JSONObject first = hits.getJSONObject(0);
        check(first.getString("provider").equals("wikipedia"), "provider");
        check(first.getString("url").startsWith("https://en.wikipedia.org/wiki/"), "URL");
        check(first.getString("title").equals(title), first.toString());
        check(first.getString("snippet").contains(excerpt), first.toString());
        check(Wikipedia.prompt(query, hits).contains(excerpt), "prompt");
        return hits;
    }

    public static void main(String[] args) throws Exception {
        File dir = new File(args[0]);
        File file = WikiArchive.book(dir);
        check(file.length() == WikiArchive.SIZE, "Supply the pinned Wikipedia file");
        WikiArchive.build(file, WikiArchive.index(dir), () -> false);
        check(WikiArchive.ready(dir), "install");
        try {
            WikiArchive.build(file, WikiArchive.index(dir), () -> true);
            throw new AssertionError("ignored cancellation");
        } catch (InterruptedIOException expected) { /* Existing index stays usable. */ }
        for (String personal : new String[]{"Hi!", "Remember my cat", "What is my name?", "Document (x): hello"})
            check(!Wikipedia.eligible(personal), personal);
        lookup(dir, "What is a cat?", "", "Cat", "mammal");
        lookup(dir, "What is the speed of light?", "", "Speed of light", "299792458");
        lookup(dir, "USA", "", "United States", "United States");
        lookup(dir, "I want to know about Mars", "", "Mars", "fourth planet");
        lookup(dir, "When was he born?", "Tell me about Einstein", "Albert Einstein", "1879");
        lookup(dir, "How tall is Mount Everest?", "", "Mount Everest", "8,848");
        lookup(dir, "Who wrote Pride and Prejudice?", "", "Pride and Prejudice", "Jane Austen");
        check(Wikipedia.search(dir, "Wikipedia Zxxkzland", "", () -> false).length() == 0, "no match");
        check(Wikipedia.search(dir, "Mars", "", () -> true).length() == 0, "cancel");
        String query = "What is the capital of France?";
        JSONArray hits = lookup(dir, query, "", "France", "Paris");
        System.out.println("Offline Wikipedia retrieval checks passed");
        if (args.length > 1) {
            String[] answer = {""};
            Engine engine = new Engine(text -> answer[0] = text);
            engine.run(args[1], "Tell the truth. If you do not know the answer, say so.",
                Collections.singletonList("user\n" + Engine.quote(Wikipedia.prompt(query, hits))), 2);
            Engine.release();
            check(engine.hasText(), "empty Gemma response");
            System.out.println("Local Gemma response: " + answer[0]);
        }
    }
}
