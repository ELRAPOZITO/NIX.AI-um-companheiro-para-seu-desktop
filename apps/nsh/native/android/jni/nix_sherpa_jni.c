#include <jni.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <android/log.h>
#include "sherpa-onnx-c-api.h"

#define LOG_TAG "NixSherpaJni"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

static const char *get_utf(JNIEnv *env, jstring s) {
    if (!s) return NULL;
    return (*env)->GetStringUTFChars(env, s, NULL);
}

static void rel_utf(JNIEnv *env, jstring s, const char *c) {
    if (s && c) (*env)->ReleaseStringUTFChars(env, s, c);
}

static const char *non_null(const char *s) {
    return s ? s : "";
}

typedef struct NixKwsHandle {
    const SherpaOnnxKeywordSpotter *spotter;
    const SherpaOnnxOnlineStream *stream;
} NixKwsHandle;

/* =========================================================================
 * Runtime check
 * ========================================================================= */

JNIEXPORT jstring JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeGetAbiVersion(JNIEnv *env, jclass clazz) {
    (void)clazz;
    return (*env)->NewStringUTF(env, "nix-sherpa-jni-v1.12.26");
}

/* =========================================================================
 * 1. Silero VAD
 * ========================================================================= */

JNIEXPORT jlong JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeCreateVad(
    JNIEnv *env, jclass clazz,
    jstring jModelPath,
    jfloat threshold,
    jfloat minSilenceSec,
    jfloat minSpeechSec,
    jfloat maxSpeechSec,
    jint sampleRate,
    jint numThreads
) {
    (void)clazz;
    const char *modelPath = get_utf(env, jModelPath);
    if (!modelPath || !modelPath[0]) {
        rel_utf(env, jModelPath, modelPath);
        return 0;
    }

    SherpaOnnxVadModelConfig cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.silero_vad.model = modelPath;
    cfg.silero_vad.threshold = threshold > 0.0f ? threshold : 0.50f;
    cfg.silero_vad.min_silence_duration = minSilenceSec > 0.0f ? minSilenceSec : 0.70f;
    cfg.silero_vad.min_speech_duration = minSpeechSec > 0.0f ? minSpeechSec : 0.20f;
    cfg.silero_vad.window_size = 512;
    cfg.silero_vad.max_speech_duration = maxSpeechSec > 0.0f ? maxSpeechSec : 20.0f;
    cfg.sample_rate = sampleRate > 0 ? sampleRate : 16000;
    cfg.num_threads = numThreads > 0 ? numThreads : 1;
    cfg.provider = "cpu";
    cfg.debug = 0;

    const SherpaOnnxVoiceActivityDetector *vad =
        SherpaOnnxCreateVoiceActivityDetector(&cfg, 30.0f);
    rel_utf(env, jModelPath, modelPath);
    if (!vad) {
        LOGE("Falha ao criar Silero VAD");
        return 0;
    }
    LOGI("Silero VAD inicializado (sr=%d, thr=%.2f)", cfg.sample_rate, cfg.silero_vad.threshold);
    return (jlong)(intptr_t)vad;
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeVadAcceptWaveform(
    JNIEnv *env, jclass clazz, jlong handle, jfloatArray jSamples
) {
    (void)clazz;
    if (!handle || !jSamples) return;
    const SherpaOnnxVoiceActivityDetector *vad =
        (const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle;
    jsize len = (*env)->GetArrayLength(env, jSamples);
    if (len <= 0) return;
    jfloat *samples = (*env)->GetFloatArrayElements(env, jSamples, NULL);
    if (!samples) return;
    SherpaOnnxVoiceActivityDetectorAcceptWaveform(vad, samples, (int32_t)len);
    (*env)->ReleaseFloatArrayElements(env, jSamples, samples, JNI_ABORT);
}

JNIEXPORT jboolean JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeVadIsSpeechDetected(
    JNIEnv *env, jclass clazz, jlong handle
) {
    (void)env;
    (void)clazz;
    if (!handle) return JNI_FALSE;
    const SherpaOnnxVoiceActivityDetector *vad =
        (const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle;
    return SherpaOnnxVoiceActivityDetectorDetected(vad) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jfloatArray JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeVadPopSegment(
    JNIEnv *env, jclass clazz, jlong handle
) {
    (void)clazz;
    if (!handle) return NULL;
    const SherpaOnnxVoiceActivityDetector *vad =
        (const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle;
    if (SherpaOnnxVoiceActivityDetectorEmpty(vad)) return NULL;

    const SherpaOnnxSpeechSegment *seg = SherpaOnnxVoiceActivityDetectorFront(vad);
    if (!seg || !seg->samples || seg->n <= 0) {
        if (seg) SherpaOnnxDestroySpeechSegment(seg);
        SherpaOnnxVoiceActivityDetectorPop(vad);
        return NULL;
    }

    jfloatArray out = (*env)->NewFloatArray(env, seg->n);
    if (out) {
        (*env)->SetFloatArrayRegion(env, out, 0, seg->n, seg->samples);
    }
    SherpaOnnxDestroySpeechSegment(seg);
    SherpaOnnxVoiceActivityDetectorPop(vad);
    return out;
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeVadFlush(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    SherpaOnnxVoiceActivityDetectorFlush((const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle);
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeVadClear(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    SherpaOnnxVoiceActivityDetectorClear((const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle);
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeDestroyVad(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    SherpaOnnxDestroyVoiceActivityDetector((const SherpaOnnxVoiceActivityDetector *)(intptr_t)handle);
}

/* =========================================================================
 * 2. Sherpa KWS (Keyword Spotter — palavra de ativação configurável)
 * ========================================================================= */

JNIEXPORT jlong JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeCreateKws(
    JNIEnv *env, jclass clazz,
    jstring jEncoder,
    jstring jDecoder,
    jstring jJoiner,
    jstring jTokens,
    jstring jKeywordsFile,
    jstring jKeywordsBuf,
    jfloat threshold,
    jfloat score,
    jint numThreads
) {
    (void)clazz;
    const char *encoder = get_utf(env, jEncoder);
    const char *decoder = get_utf(env, jDecoder);
    const char *joiner = get_utf(env, jJoiner);
    const char *tokens = get_utf(env, jTokens);
    const char *keywordsFile = get_utf(env, jKeywordsFile);
    const char *keywordsBuf = get_utf(env, jKeywordsBuf);

    SherpaOnnxKeywordSpotterConfig cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.feat_config.sample_rate = 16000;
    cfg.feat_config.feature_dim = 80;
    cfg.model_config.transducer.encoder = non_null(encoder);
    cfg.model_config.transducer.decoder = non_null(decoder);
    cfg.model_config.transducer.joiner = non_null(joiner);
    cfg.model_config.tokens = non_null(tokens);
    cfg.model_config.num_threads = numThreads > 0 ? numThreads : 1;
    cfg.model_config.provider = "cpu";
    cfg.model_config.debug = 0;
    cfg.max_active_paths = 4;
    cfg.num_trailing_blanks = 1;
    cfg.keywords_score = score > 0.0f ? score : 1.5f;
    cfg.keywords_threshold = threshold > 0.0f ? threshold : 0.25f;
    if (keywordsBuf && keywordsBuf[0]) {
        cfg.keywords_buf = keywordsBuf;
        cfg.keywords_buf_size = (int32_t)strlen(keywordsBuf);
    } else if (keywordsFile && keywordsFile[0]) {
        cfg.keywords_file = keywordsFile;
    }

    const SherpaOnnxKeywordSpotter *spotter = SherpaOnnxCreateKeywordSpotter(&cfg);
    rel_utf(env, jEncoder, encoder);
    rel_utf(env, jDecoder, decoder);
    rel_utf(env, jJoiner, joiner);
    rel_utf(env, jTokens, tokens);
    rel_utf(env, jKeywordsFile, keywordsFile);
    rel_utf(env, jKeywordsBuf, keywordsBuf);

    if (!spotter) {
        LOGE("Falha ao criar Sherpa KeywordSpotter");
        return 0;
    }
    const SherpaOnnxOnlineStream *stream = SherpaOnnxCreateKeywordStream(spotter);
    if (!stream) {
        SherpaOnnxDestroyKeywordSpotter(spotter);
        LOGE("Falha ao criar KeywordStream");
        return 0;
    }
    NixKwsHandle *h = (NixKwsHandle *)calloc(1, sizeof(NixKwsHandle));
    if (!h) {
        SherpaOnnxDestroyOnlineStream(stream);
        SherpaOnnxDestroyKeywordSpotter(spotter);
        return 0;
    }
    h->spotter = spotter;
    h->stream = stream;
    LOGI("Sherpa KWS inicializado");
    return (jlong)(intptr_t)h;
}

JNIEXPORT jstring JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeKwsAcceptAndDetect(
    JNIEnv *env, jclass clazz, jlong handle, jint sampleRate, jfloatArray jSamples
) {
    (void)clazz;
    if (!handle || !jSamples) return NULL;
    NixKwsHandle *h = (NixKwsHandle *)(intptr_t)handle;
    jsize len = (*env)->GetArrayLength(env, jSamples);
    if (len <= 0) return NULL;

    jfloat *samples = (*env)->GetFloatArrayElements(env, jSamples, NULL);
    if (!samples) return NULL;
    SherpaOnnxOnlineStreamAcceptWaveform(h->stream, sampleRate > 0 ? sampleRate : 16000, samples, (int32_t)len);
    (*env)->ReleaseFloatArrayElements(env, jSamples, samples, JNI_ABORT);

    while (SherpaOnnxIsKeywordStreamReady(h->spotter, h->stream)) {
        SherpaOnnxDecodeKeywordStream(h->spotter, h->stream);
    }

    const SherpaOnnxKeywordResult *res = SherpaOnnxGetKeywordResult(h->spotter, h->stream);
    jstring detected = NULL;
    if (res && res->keyword && res->keyword[0]) {
        detected = (*env)->NewStringUTF(env, res->keyword);
        SherpaOnnxResetKeywordStream(h->spotter, h->stream);
    }
    if (res) SherpaOnnxDestroyKeywordResult(res);
    return detected;
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeDestroyKws(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    NixKwsHandle *h = (NixKwsHandle *)(intptr_t)handle;
    if (h->stream) SherpaOnnxDestroyOnlineStream(h->stream);
    if (h->spotter) SherpaOnnxDestroyKeywordSpotter(h->spotter);
    free(h);
}

/* =========================================================================
 * 3. Offline Whisper STT (PT-BR)
 * ========================================================================= */

JNIEXPORT jlong JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeCreateWhisperStt(
    JNIEnv *env, jclass clazz,
    jstring jEncoder,
    jstring jDecoder,
    jstring jTokens,
    jstring jLanguage,
    jstring jTask,
    jint numThreads
) {
    (void)clazz;
    const char *encoder = get_utf(env, jEncoder);
    const char *decoder = get_utf(env, jDecoder);
    const char *tokens = get_utf(env, jTokens);
    const char *language = get_utf(env, jLanguage);
    const char *task = get_utf(env, jTask);

    SherpaOnnxOfflineRecognizerConfig cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.feat_config.sample_rate = 16000;
    cfg.feat_config.feature_dim = 80;
    cfg.model_config.whisper.encoder = non_null(encoder);
    cfg.model_config.whisper.decoder = non_null(decoder);
    cfg.model_config.whisper.language = (language && language[0]) ? language : "pt";
    cfg.model_config.whisper.task = (task && task[0]) ? task : "transcribe";
    cfg.model_config.whisper.tail_paddings = -1;
    cfg.model_config.tokens = non_null(tokens);
    cfg.model_config.num_threads = numThreads > 0 ? numThreads : 4;
    cfg.model_config.provider = "cpu";
    cfg.model_config.debug = 0;
    cfg.decoding_method = "greedy_search";
    cfg.max_active_paths = 4;

    const SherpaOnnxOfflineRecognizer *rec = SherpaOnnxCreateOfflineRecognizer(&cfg);
    rel_utf(env, jEncoder, encoder);
    rel_utf(env, jDecoder, decoder);
    rel_utf(env, jTokens, tokens);
    rel_utf(env, jLanguage, language);
    rel_utf(env, jTask, task);

    if (!rec) {
        LOGE("Falha ao criar Whisper OfflineRecognizer");
        return 0;
    }
    LOGI("Whisper OfflineRecognizer inicializado (threads=%d)", cfg.model_config.num_threads);
    return (jlong)(intptr_t)rec;
}

JNIEXPORT jstring JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeTranscribeOffline(
    JNIEnv *env, jclass clazz, jlong handle, jint sampleRate, jfloatArray jSamples
) {
    (void)clazz;
    if (!handle || !jSamples) return NULL;
    const SherpaOnnxOfflineRecognizer *rec =
        (const SherpaOnnxOfflineRecognizer *)(intptr_t)handle;
    jsize len = (*env)->GetArrayLength(env, jSamples);
    if (len <= 0) return NULL;

    const SherpaOnnxOfflineStream *stream = SherpaOnnxCreateOfflineStream(rec);
    if (!stream) return NULL;

    jfloat *samples = (*env)->GetFloatArrayElements(env, jSamples, NULL);
    if (!samples) {
        SherpaOnnxDestroyOfflineStream(stream);
        return NULL;
    }
    SherpaOnnxAcceptWaveformOffline(stream, sampleRate > 0 ? sampleRate : 16000, samples, (int32_t)len);
    (*env)->ReleaseFloatArrayElements(env, jSamples, samples, JNI_ABORT);

    SherpaOnnxDecodeOfflineStream(rec, stream);
    const SherpaOnnxOfflineRecognizerResult *res = SherpaOnnxGetOfflineStreamResult(stream);

    jstring out = NULL;
    if (res && res->text) {
        out = (*env)->NewStringUTF(env, res->text);
    }
    if (res) SherpaOnnxDestroyOfflineRecognizerResult(res);
    SherpaOnnxDestroyOfflineStream(stream);
    return out;
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeDestroyStt(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    SherpaOnnxDestroyOfflineRecognizer((const SherpaOnnxOfflineRecognizer *)(intptr_t)handle);
}

/* =========================================================================
 * 4. Offline Neural TTS — Piper VITS (PT-BR) e Kokoro-82M INT8
 * ========================================================================= */

JNIEXPORT jlong JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeCreatePiperTts(
    JNIEnv *env, jclass clazz,
    jstring jModel,
    jstring jTokens,
    jstring jDataDir,
    jstring jLexicon,
    jfloat noiseScale,
    jfloat noiseScaleW,
    jfloat lengthScale,
    jint numThreads
) {
    (void)clazz;
    const char *model = get_utf(env, jModel);
    const char *tokens = get_utf(env, jTokens);
    const char *dataDir = get_utf(env, jDataDir);
    const char *lexicon = get_utf(env, jLexicon);

    SherpaOnnxOfflineTtsConfig cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.model.vits.model = non_null(model);
    cfg.model.vits.tokens = non_null(tokens);
    cfg.model.vits.data_dir = non_null(dataDir);
    cfg.model.vits.lexicon = non_null(lexicon);
    cfg.model.vits.noise_scale = noiseScale > 0.0f ? noiseScale : 0.667f;
    cfg.model.vits.noise_scale_w = noiseScaleW > 0.0f ? noiseScaleW : 0.8f;
    cfg.model.vits.length_scale = lengthScale > 0.0f ? lengthScale : 1.0f;
    cfg.model.num_threads = numThreads > 0 ? numThreads : 2;
    cfg.model.provider = "cpu";
    cfg.model.debug = 0;
    cfg.max_num_sentences = 1;
    cfg.silence_scale = 0.25f;

    const SherpaOnnxOfflineTts *tts = SherpaOnnxCreateOfflineTts(&cfg);
    rel_utf(env, jModel, model);
    rel_utf(env, jTokens, tokens);
    rel_utf(env, jDataDir, dataDir);
    rel_utf(env, jLexicon, lexicon);

    if (!tts) {
        LOGE("Falha ao criar Piper VITS OfflineTts");
        return 0;
    }
    LOGI("Piper VITS OfflineTts inicializado (sr=%d)", SherpaOnnxOfflineTtsSampleRate(tts));
    return (jlong)(intptr_t)tts;
}

JNIEXPORT jlong JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeCreateKokoroTts(
    JNIEnv *env, jclass clazz,
    jstring jModel,
    jstring jVoices,
    jstring jTokens,
    jstring jDataDir,
    jstring jLexicon,
    jstring jLang,
    jfloat lengthScale,
    jint numThreads
) {
    (void)clazz;
    const char *model = get_utf(env, jModel);
    const char *voices = get_utf(env, jVoices);
    const char *tokens = get_utf(env, jTokens);
    const char *dataDir = get_utf(env, jDataDir);
    const char *lexicon = get_utf(env, jLexicon);
    const char *lang = get_utf(env, jLang);

    SherpaOnnxOfflineTtsConfig cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.model.kokoro.model = non_null(model);
    cfg.model.kokoro.voices = non_null(voices);
    cfg.model.kokoro.tokens = non_null(tokens);
    cfg.model.kokoro.data_dir = non_null(dataDir);
    cfg.model.kokoro.lexicon = non_null(lexicon);
    cfg.model.kokoro.lang = (lang && lang[0]) ? lang : "pt-br";
    cfg.model.kokoro.length_scale = lengthScale > 0.0f ? lengthScale : 1.0f;
    cfg.model.num_threads = numThreads > 0 ? numThreads : 2;
    cfg.model.provider = "cpu";
    cfg.model.debug = 0;
    cfg.max_num_sentences = 1;
    cfg.silence_scale = 0.25f;

    const SherpaOnnxOfflineTts *tts = SherpaOnnxCreateOfflineTts(&cfg);
    rel_utf(env, jModel, model);
    rel_utf(env, jVoices, voices);
    rel_utf(env, jTokens, tokens);
    rel_utf(env, jDataDir, dataDir);
    rel_utf(env, jLexicon, lexicon);
    rel_utf(env, jLang, lang);

    if (!tts) {
        LOGE("Falha ao criar Kokoro-82M OfflineTts");
        return 0;
    }
    LOGI("Kokoro-82M OfflineTts inicializado (sr=%d, speakers=%d)",
         SherpaOnnxOfflineTtsSampleRate(tts),
         SherpaOnnxOfflineTtsNumSpeakers(tts));
    return (jlong)(intptr_t)tts;
}

JNIEXPORT jint JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeTtsSampleRate(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return 0;
    return SherpaOnnxOfflineTtsSampleRate((const SherpaOnnxOfflineTts *)(intptr_t)handle);
}

JNIEXPORT jint JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeTtsNumSpeakers(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return 0;
    return SherpaOnnxOfflineTtsNumSpeakers((const SherpaOnnxOfflineTts *)(intptr_t)handle);
}

JNIEXPORT jshortArray JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeTtsGeneratePcm16(
    JNIEnv *env, jclass clazz, jlong handle, jstring jText, jint sid, jfloat speed
) {
    (void)clazz;
    if (!handle || !jText) return NULL;
    const SherpaOnnxOfflineTts *tts = (const SherpaOnnxOfflineTts *)(intptr_t)handle;
    const char *text = get_utf(env, jText);
    if (!text || !text[0]) {
        rel_utf(env, jText, text);
        return NULL;
    }

    float safeSpeed = speed > 0.4f && speed < 2.5f ? speed : 1.0f;
    const SherpaOnnxGeneratedAudio *audio =
        SherpaOnnxOfflineTtsGenerate(tts, text, sid >= 0 ? sid : 0, safeSpeed);
    rel_utf(env, jText, text);

    if (!audio || !audio->samples || audio->n <= 0) {
        if (audio) SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
        return NULL;
    }

    int32_t n = audio->n;
    jshort *pcm = (jshort *)malloc((size_t)n * sizeof(jshort));
    if (!pcm) {
        SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
        return NULL;
    }
    for (int32_t i = 0; i < n; i++) {
        float s = audio->samples[i];
        if (s > 1.0f) s = 1.0f;
        else if (s < -1.0f) s = -1.0f;
        pcm[i] = (jshort)(s * 32767.0f);
    }

    jshortArray out = (*env)->NewShortArray(env, n);
    if (out) {
        (*env)->SetShortArrayRegion(env, out, 0, n, pcm);
    }
    free(pcm);
    SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
    return out;
}

JNIEXPORT void JNICALL
Java_com_superlooi_nsh_NixSherpaJni_nativeDestroyTts(JNIEnv *env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (!handle) return;
    SherpaOnnxDestroyOfflineTts((const SherpaOnnxOfflineTts *)(intptr_t)handle);
}
