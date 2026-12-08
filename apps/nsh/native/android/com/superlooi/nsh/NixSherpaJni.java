package com.superlooi.nsh;

import android.util.Log;

/**
 * Wrapper JNI seguro para `libnix_sherpa_jni.so` -> `libsherpa-onnx-c-api.so` (v1.12.26).
 *
 * Conecta diretamente:
 * - Silero VAD (`SherpaOnnxCreateVoiceActivityDetector`)
 * - Sherpa KWS (`SherpaOnnxCreateKeywordSpotter`)
 * - Whisper INT8 Offline STT (`SherpaOnnxCreateOfflineRecognizer`)
 * - Piper VITS PT-BR e Kokoro-82M INT8 TTS (`SherpaOnnxCreateOfflineTts`)
 *
 * Carregamento defensivo: se a biblioteca JNI não estiver presente ou falhar ao carregar,
 * retorna `isLoaded() == false` sem derrubar o app, permitindo fallback seguro para o TTS local.
 */
final class NixSherpaJni {
    private static final String TAG = "NixSherpaJni";
    private static volatile boolean attempted;
    private static volatile boolean loaded;
    private static volatile String loadError;
    private static volatile String abiVersion;

    private NixSherpaJni() {}

    static synchronized boolean ensureLoaded() {
        if (attempted) return loaded;
        attempted = true;
        try {
            System.loadLibrary("nix_sherpa_jni");
            abiVersion = nativeGetAbiVersion();
            loaded = abiVersion != null && !abiVersion.isEmpty();
            loadError = null;
            Log.i(TAG, "libnix_sherpa_jni.so carregada: " + abiVersion);
        } catch (Throwable err) {
            loaded = false;
            loadError = err.getClass().getSimpleName() + ": " + err.getMessage();
            Log.w(TAG, "Wrapper JNI Sherpa indisponível: " + loadError);
        }
        return loaded;
    }

    static boolean isLoaded() {
        return loaded;
    }

    static String getLoadError() {
        return loadError;
    }

    static String getAbiVersion() {
        return abiVersion;
    }

    static native String nativeGetAbiVersion();

    // Silero VAD
    static native long nativeCreateVad(
        String modelPath,
        float threshold,
        float minSilenceSec,
        float minSpeechSec,
        float maxSpeechSec,
        int sampleRate,
        int numThreads
    );
    static native void nativeVadAcceptWaveform(long handle, float[] samples);
    static native boolean nativeVadIsSpeechDetected(long handle);
    static native float[] nativeVadPopSegment(long handle);
    static native void nativeVadFlush(long handle);
    static native void nativeVadClear(long handle);
    static native void nativeDestroyVad(long handle);

    // Sherpa KWS
    static native long nativeCreateKws(
        String encoderPath,
        String decoderPath,
        String joinerPath,
        String tokensPath,
        String keywordsFile,
        String keywordsBuf,
        float threshold,
        float score,
        int numThreads
    );
    static native String nativeKwsAcceptAndDetect(long handle, int sampleRate, float[] samples);
    static native void nativeDestroyKws(long handle);

    // Whisper INT8 Offline STT
    static native long nativeCreateWhisperStt(
        String encoderPath,
        String decoderPath,
        String tokensPath,
        String language,
        String task,
        int numThreads
    );
    static native String nativeTranscribeOffline(long handle, int sampleRate, float[] samples);
    static native void nativeDestroyStt(long handle);

    // Piper VITS & Kokoro-82M Offline TTS
    static native long nativeCreatePiperTts(
        String modelPath,
        String tokensPath,
        String dataDir,
        String lexiconPath,
        float noiseScale,
        float noiseScaleW,
        float lengthScale,
        int numThreads
    );
    static native long nativeCreateKokoroTts(
        String modelPath,
        String voicesPath,
        String tokensPath,
        String dataDir,
        String lexiconPath,
        String lang,
        float lengthScale,
        int numThreads
    );
    static native int nativeTtsSampleRate(long handle);
    static native int nativeTtsNumSpeakers(long handle);
    static native short[] nativeTtsGeneratePcm16(long handle, String text, int sid, float speed);
    static native void nativeDestroyTts(long handle);
}
