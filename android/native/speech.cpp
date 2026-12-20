#include <jni.h>
#include <memory>
#include <string>
#include "c-api.h"

// A session is owned by the single audio worker. All model paths are app-private.
namespace {
struct Voice {
    const SherpaOnnxOnlineRecognizer *recognizer = nullptr;
    const SherpaOnnxOnlineStream *stream = nullptr;
    const SherpaOnnxOfflineTts *tts = nullptr;

    ~Voice() {
        if (stream) SherpaOnnxDestroyOnlineStream(stream);
        if (recognizer) SherpaOnnxDestroyOnlineRecognizer(recognizer);
        if (tts) SherpaOnnxDestroyOfflineTts(tts);
    }
};
Voice *voice(jlong id) { return reinterpret_cast<Voice *>(id); }
}

#define SPEECH(name) Java_app_latticelite_Speech_##name

extern "C" JNIEXPORT jlong JNICALL SPEECH(open)(JNIEnv *env, jclass, jstring root) {
    const char *path = env->GetStringUTFChars(root, nullptr);
    if (!path) return 0;
    std::string dir(path);
    env->ReleaseStringUTFChars(root, path);
    const auto encoder = dir + "/encoder.onnx", decoder = dir + "/decoder.onnx",
               joiner = dir + "/joiner.onnx", tokens = dir + "/asr.txt",
               model = dir + "/model.onnx", alphabet = dir + "/tokens.txt",
               data = dir + "/espeak-ng-data";
    auto v = std::make_unique<Voice>();
    SherpaOnnxOnlineRecognizerConfig asr{};
    asr.feat_config.sample_rate = 16000;
    asr.feat_config.feature_dim = 80;
    asr.model_config.transducer.encoder = encoder.c_str();
    asr.model_config.transducer.decoder = decoder.c_str();
    asr.model_config.transducer.joiner = joiner.c_str();
    asr.model_config.tokens = tokens.c_str();
    asr.model_config.num_threads = 2;
    asr.model_config.provider = "cpu";
    asr.decoding_method = "greedy_search";
    asr.enable_endpoint = 1;
    asr.rule1_min_trailing_silence = 20;
    asr.rule2_min_trailing_silence = 1.1f;
    asr.rule3_min_utterance_length = 45;
    v->recognizer = SherpaOnnxCreateOnlineRecognizer(&asr);
    if (!v->recognizer) return 0;

    SherpaOnnxOfflineTtsConfig tts{};
    tts.model.vits.model = model.c_str();
    tts.model.vits.tokens = alphabet.c_str();
    tts.model.vits.data_dir = data.c_str();
    tts.model.num_threads = 2;
    tts.model.provider = "cpu";
    v->tts = SherpaOnnxCreateOfflineTts(&tts);
    if (!v->tts) return 0;
    return reinterpret_cast<jlong>(v.release());
}

extern "C" JNIEXPORT void JNICALL SPEECH(close)(JNIEnv *, jclass, jlong id) {
    delete voice(id);
}

extern "C" JNIEXPORT jboolean JNICALL SPEECH(start)(JNIEnv *, jclass, jlong id) {
    Voice *v = voice(id);
    if (v->stream) SherpaOnnxDestroyOnlineStream(v->stream);
    v->stream = SherpaOnnxCreateOnlineStream(v->recognizer);
    return v->stream != nullptr;
}

extern "C" JNIEXPORT jstring JNICALL SPEECH(hear)(JNIEnv *env, jclass, jlong id,
        jfloatArray pcm, jint n, jint rate) {
    Voice *v = voice(id);
    if (n <= 0 || n > env->GetArrayLength(pcm)) return nullptr;
    auto samples = env->GetFloatArrayElements(pcm, nullptr);
    if (!samples) return nullptr;
    SherpaOnnxOnlineStreamAcceptWaveform(v->stream, rate, samples, n);
    env->ReleaseFloatArrayElements(pcm, samples, JNI_ABORT);
    while (SherpaOnnxIsOnlineStreamReady(v->recognizer, v->stream))
        SherpaOnnxDecodeOnlineStream(v->recognizer, v->stream);
    auto result = SherpaOnnxGetOnlineStreamResult(v->recognizer, v->stream);
    if (!result) return nullptr;
    auto text = env->NewStringUTF(result->text);
    SherpaOnnxDestroyOnlineRecognizerResult(result);
    return text;
}

extern "C" JNIEXPORT jboolean JNICALL SPEECH(endpoint)(JNIEnv *, jclass, jlong id) {
    Voice *v = voice(id);
    return SherpaOnnxOnlineStreamIsEndpoint(v->recognizer, v->stream);
}

extern "C" JNIEXPORT jint JNICALL SPEECH(rate)(JNIEnv *, jclass, jlong id) {
    return SherpaOnnxOfflineTtsSampleRate(voice(id)->tts);
}

extern "C" JNIEXPORT jfloatArray JNICALL SPEECH(say)(JNIEnv *env, jclass, jlong id, jbyteArray bytes) {
    std::string text(env->GetArrayLength(bytes), '\0');
    env->GetByteArrayRegion(bytes, 0, text.size(), reinterpret_cast<jbyte *>(text.data()));
    SherpaOnnxGenerationConfig config{};
    config.speed = 1.05f;
    config.silence_scale = 1;
    auto audio = SherpaOnnxOfflineTtsGenerateWithConfig(voice(id)->tts, text.c_str(), &config, nullptr, nullptr);
    if (!audio) return nullptr;
    auto pcm = env->NewFloatArray(audio->n);
    if (pcm) env->SetFloatArrayRegion(pcm, 0, audio->n, audio->samples);
    SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
    return pcm;
}
