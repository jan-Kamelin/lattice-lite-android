package app.latticelite;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;

public final class VoiceSmoke {
    static String roundTrip(long id, String phrase) {
        int rate = Speech.rate(id);
        float[] audio = Speech.say(id, phrase.getBytes(StandardCharsets.UTF_8));
        if (audio == null || audio.length < rate / 5 || !Speech.start(id)) throw new AssertionError();

        float[] sampled = new float[(int) ((long) audio.length * 16000 / rate)];
        for (int i = 0; i < sampled.length; ++i) sampled[i] = audio[(int) ((long) i * rate / 16000)];
        audio = sampled;
        rate = 16000;
        int block = rate / 10;
        float[] padded = new float[audio.length + 5 * rate];
        System.arraycopy(audio, 0, padded, rate, audio.length);
        // Simulate a quiet microphone noise floor before and after speech.
        java.util.Random noise = new java.util.Random(42);
        for (int i = 0; i < padded.length; ++i) padded[i] += (noise.nextFloat() - .5f) * .002f;
        for (int i = 0; i + block <= padded.length; i += block) {
            String text = Speech.hear(id, Arrays.copyOfRange(padded, i, i + block), block, rate);

            if (Speech.endpoint(id)) {
                System.out.println("Recognized: " + text);
                return text.trim().toLowerCase(Locale.US);
            }
        }
        throw new AssertionError("No end of speech");
    }

    public static void main(String[] args) {
        long id = Speech.open(args[0]);
        if (id == 0) throw new AssertionError("Failed to load speech models");
        try {
            roundTrip(id, "Hello, I am here to help you. What would you like to talk about today?");
            String question = roundTrip(id, "Can you tell me what is the capital of France?");
            if (!question.contains("capital") || !question.contains("france")) throw new AssertionError(question);
            String[] reply = {"The capital of France is Paris."};
            if (args.length > 1) {
                Engine engine = new Engine(text -> reply[0] = text);
                reply[0] = "";
                engine.run(args[1], "Reply in one short spoken sentence.",
                    Collections.singletonList("user\n" + question), 2);
                Engine.release();
                System.out.println("Gemma: " + reply[0]);
            }
            if (roundTrip(id, reply[0]).isEmpty()) throw new AssertionError();
        } finally { Speech.close(id); }
    }
}
