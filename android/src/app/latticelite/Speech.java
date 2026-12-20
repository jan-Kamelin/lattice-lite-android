package app.latticelite;

final class Speech {
    static { System.loadLibrary("voice"); }
    static native long open(String dir);
    static native void close(long id);
    static native boolean start(long id);
    static native String hear(long id, float[] samples, int n, int rate);
    static native boolean endpoint(long id);
    static native int rate(long id);
    static native float[] say(long id, byte[] text);
}
