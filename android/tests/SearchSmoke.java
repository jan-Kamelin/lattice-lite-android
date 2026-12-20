package app.latticelite;

import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class SearchSmoke {
    private static void check(boolean condition) {
        if (!condition) throw new AssertionError();
    }
    static String response(String data) throws Exception {
        return new JSONObject().put("id", 1).put("result", new JSONObject()
            .put("content", new JSONArray().put(new JSONObject().put("text", data)))).toString();
    }
    public static void main(String[] args) throws Exception {
        String question = "What is NASA’s Artemis program?";
        byte[] body = WebSearch.request(question);
        JSONObject params = new JSONObject(new String(body, StandardCharsets.UTF_8)).getJSONObject("params");
        check(params.getJSONObject("arguments").getString("query").equals(question));
        try { WebSearch.request("X".repeat(501)); throw new AssertionError(); }
        catch (IllegalArgumentException expected) {}
        String valid = "Title: Artemis\nURL: https://www.nasa.gov/artemis/\nPublished: 2025\nHighlights:\nFly to the Moon.\n";
        StringBuilder raw = new StringBuilder(valid + valid);
        for (String bad : new String[]{"javascript:alert(1)", "http://www.nasa.gov", "https://test.com@evil.com",
                "https://127.0.0.1", "https://evil.com:444", "file:///a", "https://test.com\\@evil.com"})
            raw.append("Title: Bad\nURL: ").append(bad).append("\nText: X\n");
        raw.append("Title: Research\nURL: https://example.org\nText: ").append("a".repeat(400));
        JSONArray hits = WebSearch.parse("event: message\ndata: " + response(raw.toString()) + "\n\n");
        check(hits.length() == 2);
        check(hits.getJSONObject(0).getString("snippet").equals("Fly to the Moon."));
        check(hits.getJSONObject(1).getString("snippet").length() == 341);
        check(WebSearch.parse(response(valid)).length() == 1);
        String prompt = WebSearch.prompt(question, hits);
        check(prompt.contains("[1] www.nasa.gov") && prompt.endsWith(question));
        for (String bad : new String[]{response("No usable links"), "{\"error\":{}}",
                "{\"result\":{\"isError\":true}}", "not JSON"}) {
            try { WebSearch.parse(bad); throw new AssertionError(); }
            catch (JSONException | IllegalStateException expected) {}
        }
        if (args.length >= 1) Files.write(Paths.get(args[0]), body);
        if (args.length >= 2) {
            JSONArray live = WebSearch.parse(Files.readString(Paths.get(args[1])));
            System.out.println(WebSearch.prompt(question, live));
        }
        System.out.println("Search checks passed");
    }
}
