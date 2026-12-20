package app.latticelite;

import static app.latticelite.ChatSession.Mode.*;

/** Run on a host JVM without Android or downloaded models. */
public class SessionSmoke {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    public static void main(String[] args) {
        ChatSession session = new ChatSession();
        check(!session.begin(VOICE));
        session.visible(true);
        check(session.begin(REPLY));
        check(!session.begin(VOICE));
        session.visible(false);
        check(session.active() && !session.shouldNotify());
        String first = session.complete(true, false, true);
        check(session.shouldNotify() && session.matches(first));
        session.end();
        check(!session.matches(first) && !session.shouldNotify());

        session.visible(true);
        check(session.begin(REPLY));
        session.visible(false);
        session.visible(true);
        String second = session.complete(true, false, true);
        check(!session.matches(first) && session.matches(second) && !session.shouldNotify());
        session.end();

        for (boolean[] state : new boolean[][]{{false,false,true}, {true,true,true}, {true,false,false}}) {
            session.visible(true);
            check(session.begin(REPLY));
            session.visible(false);
            check(session.complete(state[0], state[1], state[2]).isEmpty());
            check(!session.shouldNotify());
            session.end();
        }

        session.visible(true);
        check(session.begin(VOICE));
        long call = session.generation();
        session.visible(false);
        check(session.voice() && session.complete(true, false, true).isEmpty());
        check(!session.shouldNotify() && session.canEndVoice(call));
        session.end();
        check(!session.voice() && !session.begin(VOICE));
        session.visible(true);
        check(session.begin(VOICE));
        check(!session.canEndVoice(call));
        session.end();
        System.out.println("Session checks passed");
    }
}
