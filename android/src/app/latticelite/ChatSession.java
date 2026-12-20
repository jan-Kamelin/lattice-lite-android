package app.latticelite;

/** Main-thread state. Switching apps changes delivery, never starts a microphone. */
final class ChatSession {
    enum Mode { IDLE, REPLY, VOICE }
    private Mode mode = Mode.IDLE;
    private boolean visible;
    private long generation;
    private String pendingReply;

    void visible(boolean value) { visible = value; }
    boolean active() { return mode != Mode.IDLE; }
    boolean voice() { return mode == Mode.VOICE; }
    long generation() { return generation; }

    boolean begin(Mode requested) {
        if (!visible || active() || requested == Mode.IDLE) return false;
        mode = requested;
        ++generation;
        return true;
    }

    boolean canEndVoice(long token) {
        return voice() && generation == token;
    }

    String complete(boolean success, boolean cancelled, boolean hasText) {
        if (mode != Mode.REPLY || !success || cancelled || !hasText) return "";
        pendingReply = Long.toString(generation);
        return pendingReply;
    }

    boolean matches(String token) {
        return pendingReply != null && pendingReply.equals(token);
    }

    boolean shouldNotify() {
        return pendingReply != null && !visible;
    }

    void end() {
        pendingReply = null;
        mode = Mode.IDLE;
    }
}
