// Only the bounded decompression step runs in native code.
#include <jni.h>
#include <stdlib.h>
#include "zstd.h"

JNIEXPORT jbyteArray JNICALL Java_app_latticelite_WikiArchive_unpack
  (JNIEnv *env, jclass cls, jbyteArray input) {
    (void)cls;
    const size_t limit = 4 * 1024 * 1024;
    jsize n = (*env)->GetArrayLength(env, input);
    if (n <= 0 || (size_t)n > limit) return NULL;
    void *buffer = malloc(limit);
    if (!buffer) return NULL;
    jbyte *src = (*env)->GetByteArrayElements(env, input, NULL);
    if (!src) { free(buffer); return NULL; }
    size_t size = ZSTD_decompress(buffer, limit, src, (size_t)n);
    (*env)->ReleaseByteArrayElements(env, input, src, JNI_ABORT);
    jbyteArray out = NULL;
    if (!ZSTD_isError(size)) {
        out = (*env)->NewByteArray(env, (jsize)size);
        if (out) (*env)->SetByteArrayRegion(env, out, 0, (jsize)size, buffer);
    }
    free(buffer);
    return out;
}
