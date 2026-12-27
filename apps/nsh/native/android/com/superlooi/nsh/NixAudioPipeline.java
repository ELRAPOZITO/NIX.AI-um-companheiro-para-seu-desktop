package com.superlooi.nsh;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.PlaybackParams;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.lang.ref.WeakReference;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;

/**
 * Pipeline 100% offline de Audição e Voz do NIX.AI para Android ARM64 (Galaxy S23 Ultra).
 *
 * Conecta diretamente via JNI (`NixSherpaJni` -> `libnix_sherpa_jni.so` -> `libsherpa-onnx-c-api.so`):
 * - Silero VAD (`silero_vad.onnx`) para detecção precisa de início e fim de fala
 * - Sherpa KWS (`kws/`) para palavra de ativação configurável (ex.: "nix")
 * - Whisper INT8 (`whisper-int8/`) para transcrição PT-BR local com descarregamento sob demanda
 * - Piper VITS PT-BR (`vits-piper-pt_BR-*`) e Kokoro-82M INT8 (`kokoro-int8-multi-lang*`) via `AudioTrack`
 *   com medição real de RMS por frame PCM para sincronização fiel das animações do rosto do NIX
 * - Fallback transparente para `android.speech.tts.TextToSpeech` estritamente offline quando um pacote
 *   neural ainda não estiver instalado no armazenamento local.
 *
 * Privacidade e recursos:
 * - Microfone começa fisicamente desligado (`micAllowed = false`).
 * - Captura usa `VOICE_COMMUNICATION` + hardware `AcousticEchoCanceler` + `NoiseSuppressor` + `AGC`.
 * - A identidade vocal escolhida pelo usuário é preservada independentemente do nível de inteligência do LLM.
 */
public final class NixAudioPipeline extends View {
    private static final String TAG = "NixAudioPipeline";
    private static final int SAMPLE_RATE = 16000;
    private static final int MAX_PTT_SAMPLES = SAMPLE_RATE * 25;
    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static volatile WeakReference<NixAudioPipeline> activeInstance = new WeakReference<>(null);

    static void foreground(boolean active) {
        NixAudioPipeline inst = activeInstance.get();
        if (inst == null || inst.disposed) return;
        if (!active) {
            if (!NixWakeWordService.isWakeServiceRunning()) {
                inst.stopCaptureInternal();
            }
            inst.stopSpeakingInternal(false);
            inst.emitStatus();
        } else {
            // Ao voltar para primeiro plano, reescaneia pacotes locais de audição/voz automaticamente
            inst.emitStatus();
        }
    }

    private final Activity activity;
    private final Object bridge;
    private final Method emit;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final File nativeLibDir;
    private final File internalModelsDir;
    private final File externalModelsDir;

    private final ExecutorService sttExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService ttsExecutor = Executors.newSingleThreadExecutor();
    private final BlockingQueue<SpeechJob> ttsQueue = new LinkedBlockingQueue<>();

    // Locks dedicados por motor nativo evitam Use-After-Free entre inferência JNI e unload/dispose
    private final Object vadKwsLock = new Object();
    private final Object sttLock = new Object();
    private final Object ttsLock = new Object();
    private long vadHandle = 0L;
    private long kwsHandle = 0L;
    private long sttHandle = 0L;
    private long neuralTtsHandle = 0L;
    private String loadedNeuralTtsKey = null;
    private int neuralTtsSampleRate = 22050;
    private int neuralTtsNumSpeakers = 1;

    private volatile boolean disposed;
    private volatile boolean micAllowed;
    private volatile boolean speaking;
    private volatile boolean listening;
    private volatile boolean pttActive;
    private volatile String conversationMode = "text"; // text | push_to_talk | wake_word | continuous | silent
    private volatile String phase = "off";
    private volatile double lastAudioLevel;

    // Identidade vocal salva (independente do nível de inteligência)
    private volatile String voiceEngine = "piper-vits-ptbr";
    private volatile String voiceId = "pt_BR-faber-medium";
    private volatile float voiceSpeed = 1.02f;
    private volatile float voicePitch = 1.0f;
    private volatile float voiceVolume = 0.92f;
    private volatile String voiceQuality = "natural"; // economica | natural

    // Configuração de audição e memória
    private volatile String wakeWordPhrase = "nix";
    private volatile double vadSpeechThreshold = 0.52;
    private volatile long vadSilenceEndMs = 750L;
    private volatile boolean unloadSttImmediately = true;
    private volatile boolean unloadTtsWhenIdle = false;

    // Captura de microfone + AEC/NS de hardware
    private final AtomicBoolean captureRunning = new AtomicBoolean(false);
    private final AtomicBoolean ttsAbortFlag = new AtomicBoolean(false);
    private volatile AudioTrack activeAudioTrack;
    private Thread captureThread;
    private volatile boolean aecActive;
    private volatile boolean nsActive;
    private final boolean aecAvailable = AcousticEchoCanceler.isAvailable();
    private final boolean nsAvailable = NoiseSuppressor.isAvailable();

    // Buffer de push-to-talk (somente enquanto usuário segura/ativa PTT)
    private final Object pttLock = new Object();
    private float[] pttBuffer = new float[0];
    private int pttLength = 0;

    // Android Offline TTS (fallback local)
    private TextToSpeech androidTts;
    private volatile boolean androidTtsReady;
    private volatile String activeTtsVoiceName;
    private volatile String activeTtsEngineLabel = "android-offline-tts";
    private volatile String ttsFallbackReason;
    private volatile boolean sileroVadActive;
    private volatile boolean sherpaKwsActive;
    private final AtomicInteger utteranceSeq = new AtomicInteger(0);
    private String lastCommandJson = "";
    private volatile String lastError;
    private SpeechRecognizer activeSpeechRecognizer;
    private volatile boolean singleUtteranceActive;
    private volatile long singleUtteranceStartedMs;
    private final Runnable singleUtteranceTimeout = () -> {
        if (singleUtteranceActive) {
            stopSingleUtteranceRecognizer(true);
        }
    };

    private static final class SpeechJob {
        final String text;
        final String engine;
        final String voiceId;
        final float speed;
        final float pitch;
        final float volume;
        final String quality;
        final int pauseAfterMs;
        final boolean isPreview;

        SpeechJob(String text, String engine, String voiceId, float speed, float pitch, float volume, String quality, int pauseAfterMs, boolean isPreview) {
            this.text = text;
            this.engine = engine;
            this.voiceId = voiceId;
            this.speed = speed;
            this.pitch = pitch;
            this.volume = volume;
            this.quality = quality;
            this.pauseAfterMs = pauseAfterMs;
            this.isPreview = isPreview;
        }
    }

    private final Runnable fallbackSpeechPulse = new Runnable() {
        private int tick = 0;

        @Override public void run() {
            if (disposed || !speaking || activeAudioTrack != null) {
                if (!speaking) lastAudioLevel = 0.0;
                return;
            }
            tick++;
            double level = 0.36 + 0.24 * Math.sin(tick * 0.78) + 0.14 * Math.cos(tick * 1.48);
            level = Math.max(0.12, Math.min(0.86, level));
            lastAudioLevel = level;
            emitLevel(level, "speaking");
            mainHandler.postDelayed(this, 85L);
        }
    };

    static void registerComponent(Activity activity) {
        FrameLayout root = activity.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!"com.longbridge.nsh.NshView".equals(host.getClass().getName())) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    NixAudioPipeline view = new NixAudioPipeline(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "setProp":
                                if ("command".equals(a[0])) {
                                    view.handleCommand(a[1] instanceof String ? (String) a[1] : "");
                                }
                                return null;
                            case "destroy":
                                view.dispose();
                                return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            default: return "NixAudioPipeline";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixAudioPipelineFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory).invoke(host, "nix.AudioPipeline", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_audio_pipeline_register", error);
        }
    }

    private NixAudioPipeline(Activity activity, Object bridge) throws NoSuchMethodException {
        super(activity);
        this.activity = activity;
        this.bridge = bridge;
        this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
        this.nativeLibDir = new File(activity.getApplicationInfo().nativeLibraryDir);
        this.internalModelsDir = new File(activity.getFilesDir(), "models");
        File ext = activity.getExternalFilesDir(null);
        this.externalModelsDir = ext != null ? new File(ext, "models") : null;
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        activeInstance = new WeakReference<>(this);
        NixSherpaJni.ensureLoaded();
        startTtsWorkerLoop();
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        post(this::emitStatus);
    }

    @Override protected void onDetachedFromWindow() {
        stopCaptureInternal();
        stopSpeakingInternal(false);
        super.onDetachedFromWindow();
    }

    private void handleCommand(String raw) {
        if (disposed || raw == null || raw.isEmpty() || raw.equals(lastCommandJson)) return;
        lastCommandJson = raw;
        try {
            JSONObject cmd = new JSONObject(raw);
            String action = cmd.optString("action", "");
            switch (action) {
                case "status":
                    emitStatus();
                    break;
                case "setPrivacy": {
                    boolean nextMicAllowed = cmd.optBoolean("micAllowed", false);
                    this.micAllowed = nextMicAllowed;
                    if (!nextMicAllowed) {
                        stopCaptureInternal();
                        if (!speaking) phase = "off";
                    }
                    emitStatus();
                    break;
                }
                case "setMode": {
                    String nextMode = cmd.optString("mode", "text");
                    this.conversationMode = nextMode;
                    if ("silent".equals(nextMode)) {
                        stopCaptureInternal();
                        stopSpeakingInternal(false);
                    } else if ("text".equals(nextMode)) {
                        stopCaptureInternal();
                    } else if ("wake_word".equals(nextMode) || "continuous".equals(nextMode)) {
                        if (micAllowed) startCaptureInternal(false);
                    }
                    emitStatus();
                    break;
                }
                case "configureVoice":
                    voiceEngine = cmd.optString("engine", voiceEngine);
                    voiceId = cmd.optString("voiceId", voiceId);
                    voiceSpeed = clamp((float) cmd.optDouble("speed", voiceSpeed), 0.70f, 1.40f);
                    voicePitch = clamp((float) cmd.optDouble("pitch", voicePitch), 0.75f, 1.30f);
                    voiceVolume = clamp((float) cmd.optDouble("volume", voiceVolume), 0.0f, 1.0f);
                    voiceQuality = cmd.optString("quality", voiceQuality);
                    applyAndroidTtsParams(voiceSpeed, voicePitch);
                    emitStatus();
                    break;
                case "configureHearing":
                    vadSpeechThreshold = Math.max(0.25, Math.min(0.92, cmd.optDouble("vadSpeechThreshold", vadSpeechThreshold)));
                    vadSilenceEndMs = Math.max(400L, Math.min(2000L, cmd.optLong("vadSilenceEndMs", vadSilenceEndMs)));
                    wakeWordPhrase = cmd.optString("wakeWordPhrase", wakeWordPhrase);
                    unloadSttImmediately = cmd.optBoolean("unloadSttImmediately", unloadSttImmediately);
                    unloadTtsWhenIdle = cmd.optBoolean("unloadTtsWhenIdle", unloadTtsWhenIdle);
                    emitStatus();
                    break;
                case "startListening":
                    if (cmd.has("micAllowed")) {
                        micAllowed = cmd.optBoolean("micAllowed", micAllowed);
                    }
                    startCaptureInternal(false);
                    break;
                case "startPushToTalk":
                    if (cmd.has("micAllowed")) {
                        micAllowed = cmd.optBoolean("micAllowed", micAllowed);
                    }
                    startCaptureInternal(true);
                    break;
                case "captureSingleUtterance":
                    if (cmd.has("micAllowed")) {
                        micAllowed = cmd.optBoolean("micAllowed", true);
                    }
                    startSingleUtteranceCapture();
                    break;
                case "finishPushToTalk":
                    finishPushToTalkInternal();
                    break;
                case "stopListening":
                    stopSingleUtteranceRecognizer(false);
                    stopCaptureInternal();
                    emitStatus();
                    break;
                case "speak": {
                    if ("silent".equals(conversationMode)) break;
                    String text = cmd.optString("text", "").trim();
                    boolean queue = cmd.optBoolean("queue", false);
                    int pauseAfterMs = Math.max(0, Math.min(1200, cmd.optInt("pauseAfterMs", 140)));
                    if (!text.isEmpty()) {
                        if (!queue) stopSpeakingInternal(false);
                        ttsAbortFlag.set(false);
                        ttsQueue.offer(new SpeechJob(
                            text, voiceEngine, voiceId, voiceSpeed, voicePitch, voiceVolume, voiceQuality, pauseAfterMs, false
                        ));
                    }
                    break;
                }
                case "previewVoice": {
                    String text = cmd.optString("text", "Oi! Esta é a minha voz offline no Galaxy S23 Ultra.").trim();
                    String eng = cmd.optString("engine", voiceEngine);
                    String vid = cmd.optString("voiceId", voiceId);
                    float spd = clamp((float) cmd.optDouble("speed", voiceSpeed), 0.70f, 1.40f);
                    float pit = clamp((float) cmd.optDouble("pitch", voicePitch), 0.75f, 1.30f);
                    float vol = clamp((float) cmd.optDouble("volume", voiceVolume), 0.0f, 1.0f);
                    String qual = cmd.optString("quality", voiceQuality);
                    stopSpeakingInternal(false);
                    ttsAbortFlag.set(false);
                    ttsQueue.offer(new SpeechJob(text, eng, vid, spd, pit, vol, qual, 120, true));
                    break;
                }
                case "stopSpeaking":
                    stopSpeakingInternal(true);
                    emitStatus();
                    break;
                case "unloadAuxiliary":
                    releaseAuxiliaryNativeModels();
                    emitStatus();
                    break;
                default:
                    emitStatus();
                    break;
            }
        } catch (Exception error) {
            lastError = "Comando de áudio inválido: " + error.getMessage();
            Log.w(TAG, lastError, error);
            emitStatus();
        }
    }

    // =========================================================================
    // TTS Worker (Neural Piper / Kokoro via JNI + AudioTrack, fallback Android)
    // =========================================================================

    private void startTtsWorkerLoop() {
        ttsExecutor.submit(() -> {
            while (!disposed) {
                try {
                    SpeechJob job = ttsQueue.take();
                    if (disposed || ttsAbortFlag.get()) continue;
                    executeSpeechJob(job);
                    if (job.pauseAfterMs > 0 && !ttsAbortFlag.get() && !disposed) {
                        try { Thread.sleep(job.pauseAfterMs); } catch (InterruptedException ignored) { }
                    }
                    if (unloadTtsWhenIdle && ttsQueue.isEmpty() && !disposed) {
                        releaseNeuralTtsLocked();
                    }
                } catch (InterruptedException ignored) {
                    if (disposed) break;
                } catch (Throwable err) {
                    lastError = "Erro no sintetizador de voz: " + err.getMessage();
                    Log.e(TAG, lastError, err);
                    emitStatus();
                }
            }
        });
    }

    private void executeSpeechJob(SpeechJob job) {
        if (ttsAbortFlag.get() || disposed) return;
        boolean wantsNeural = "piper-vits-ptbr".equals(job.engine) || "kokoro-82m-ptbr".equals(job.engine);
        if (wantsNeural && NixSherpaJni.ensureLoaded()) {
            short[] pcm = null;
            int sr = 22050;
            boolean hadHandle = false;
            synchronized (ttsLock) {
                if (ttsAbortFlag.get() || disposed) return;
                long handle = ensureNeuralTtsHandleLocked(job.engine, job.voiceId, job.quality);
                if (handle != 0L) {
                    hadHandle = true;
                    ttsFallbackReason = null;
                    activeTtsEngineLabel = job.engine;
                    activeTtsVoiceName = job.voiceId;
                    int sid = resolveSpeakerId(job.engine, job.voiceId);
                    sr = neuralTtsSampleRate;
                    pcm = NixSherpaJni.nativeTtsGeneratePcm16(handle, job.text, sid, job.speed);
                }
            }
            if (hadHandle) {
                if (pcm != null && pcm.length > 0 && !ttsAbortFlag.get()) {
                    playPcm16WithRealRms(pcm, sr, job.volume, job.pitch, job.isPreview);
                    return;
                }
                if (ttsAbortFlag.get()) return;
                ttsFallbackReason = "Síntese neural retornou áudio vazio; usando fallback local.";
            } else {
                ttsFallbackReason = "Pacote neural (" + job.engine + ") não encontrado em models/voice/; usando TTS local offline.";
            }
        } else if (wantsNeural) {
            ttsFallbackReason = "JNI Sherpa indisponível; usando TTS local offline.";
        } else {
            ttsFallbackReason = null;
        }
        // Fallback determinístico 100% offline via Android TextToSpeech
        activeTtsEngineLabel = "android-offline-tts";
        speakViaAndroidOfflineTts(job.text, job.speed, job.pitch, job.volume);
    }

    private long ensureNeuralTtsHandleLocked(String engine, String vid, String quality) {
        String key = engine + ":" + vid + ":" + quality;
        if (neuralTtsHandle != 0L && key.equals(loadedNeuralTtsKey)) {
            return neuralTtsHandle;
        }
        releaseNeuralTtsUnlocked();
        int threads = "economica".equals(quality) ? 2 : 4;
        if ("piper-vits-ptbr".equals(engine)) {
                File dir = findVoicePackDir(vid, "vits-piper-pt_BR");
                if (dir == null) return 0L;
                File model = findFileByExtension(dir, ".onnx");
                File tokens = new File(dir, "tokens.txt");
                File espeakDir = new File(dir, "espeak-ng-data");
                if (model == null || !tokens.isFile()) return 0L;
                long h = NixSherpaJni.nativeCreatePiperTts(
                    model.getAbsolutePath(),
                    tokens.getAbsolutePath(),
                    espeakDir.isDirectory() ? espeakDir.getAbsolutePath() : "",
                    "",
                    0.667f,
                    0.8f,
                    1.0f,
                    threads
                );
                if (h != 0L) {
                    neuralTtsHandle = h;
                    loadedNeuralTtsKey = key;
                    neuralTtsSampleRate = Math.max(8000, NixSherpaJni.nativeTtsSampleRate(h));
                    neuralTtsNumSpeakers = Math.max(1, NixSherpaJni.nativeTtsNumSpeakers(h));
                }
                return neuralTtsHandle;
            }
            if ("kokoro-82m-ptbr".equals(engine)) {
                File dir = findVoicePackDir("kokoro", "kokoro-int8-multi-lang");
                if (dir == null) return 0L;
                File model = findFileMatching(dir, "model.int8.onnx", ".onnx");
                File voices = new File(dir, "voices.bin");
                File tokens = new File(dir, "tokens.txt");
                File espeakDir = new File(dir, "espeak-ng-data");
                if (model == null || !voices.isFile() || !tokens.isFile()) return 0L;
                long h = NixSherpaJni.nativeCreateKokoroTts(
                    model.getAbsolutePath(),
                    voices.getAbsolutePath(),
                    tokens.getAbsolutePath(),
                    espeakDir.isDirectory() ? espeakDir.getAbsolutePath() : "",
                    "",
                    "pt-br",
                    1.0f,
                    threads
                );
                if (h != 0L) {
                    neuralTtsHandle = h;
                    loadedNeuralTtsKey = key;
                    neuralTtsSampleRate = Math.max(8000, NixSherpaJni.nativeTtsSampleRate(h));
                    neuralTtsNumSpeakers = Math.max(1, NixSherpaJni.nativeTtsNumSpeakers(h));
                }
                return neuralTtsHandle;
            }
            return 0L;
    }

    private int resolveSpeakerId(String engine, String vid) {
        if (!"kokoro-82m-ptbr".equals(engine)) return 0;
        // IDs exatos verificados nos metadados ONNX de kokoro-int8-multi-lang-v1_0 (54 vozes):
        // sid=42 pf_dora, sid=43 pm_alex, sid=44 pm_santa
        int sid = 42;
        if ("pf_dora".equals(vid)) sid = 42;
        else if ("pm_alex".equals(vid)) sid = 43;
        else if ("pm_santa".equals(vid)) sid = 44;
        return sid < neuralTtsNumSpeakers ? sid : 0;
    }

    private void playPcm16WithRealRms(short[] pcm, int sampleRate, float volume, float pitch, boolean isPreview) {
        String uttId = (isPreview ? "nix-preview-" : "nix-neural-") + utteranceSeq.incrementAndGet();
        AudioTrack track = null;
        try {
            int minBuf = AudioTrack.getMinBufferSize(
                sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
            int bufBytes = Math.max(minBuf, sampleRate / 10 * 2);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            AudioFormat fmt = new AudioFormat.Builder()
                .setSampleRate(sampleRate)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();
            track = new AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(fmt)
                .setBufferSizeInBytes(bufBytes)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
            track.setVolume(clamp(volume, 0.0f, 1.0f));
            if (Build.VERSION.SDK_INT >= 23 && Math.abs(pitch - 1.0f) > 0.02f) {
                try {
                    PlaybackParams pp = track.getPlaybackParams();
                    pp.setPitch(clamp(pitch, 0.75f, 1.30f));
                    track.setPlaybackParams(pp);
                } catch (RuntimeException ignored) { }
            }
            activeAudioTrack = track;
            speaking = true;
            phase = "speaking";
            emitTtsEvent("start", uttId);
            emitStatus();

            track.play();
            int chunkSize = Math.max(320, sampleRate / 25); // ~40 ms por frame para RMS fluido nos olhos
            int offset = 0;
            while (offset < pcm.length && !ttsAbortFlag.get() && !disposed) {
                int len = Math.min(chunkSize, pcm.length - offset);
                double sumSq = 0.0;
                for (int i = 0; i < len; i++) {
                    double s = pcm[offset + i] / 32768.0;
                    sumSq += s * s;
                }
                double rms = Math.sqrt(sumSq / len);
                double animLevel = Math.min(1.0, rms * 3.8);
                lastAudioLevel = animLevel;
                emitLevel(animLevel, "speaking");

                int written = track.write(pcm, offset, len);
                if (written <= 0) break;
                offset += written;
            }
            if (!ttsAbortFlag.get()) {
                try { track.stop(); } catch (RuntimeException ignored) { }
            }
            emitTtsEvent(ttsAbortFlag.get() ? "interrupted" : "done", uttId);
        } catch (Throwable err) {
            lastError = "Falha na reprodução neural AudioTrack: " + err.getMessage();
            Log.e(TAG, lastError, err);
            emitTtsEvent("error", uttId);
        } finally {
            activeAudioTrack = null;
            if (track != null) {
                try { track.release(); } catch (RuntimeException ignored) { }
            }
            speaking = false;
            lastAudioLevel = 0.0;
            phase = listening ? "listening" : "off";
            emitLevel(0.0, phase);
            emitStatus();
        }
    }

    private void ensureAndroidTtsReady(Runnable onReady) {
        if (disposed) return;
        if (androidTts != null && androidTtsReady) {
            if (onReady != null) onReady.run();
            return;
        }
        if (androidTts == null) {
            mainHandler.post(() -> {
                if (disposed || androidTts != null) return;
                androidTts = new TextToSpeech(activity, status -> mainHandler.post(() -> {
                    if (disposed || androidTts == null) return;
                    if (status != TextToSpeech.SUCCESS) {
                        lastError = "TTS offline do sistema indisponível (código " + status + ").";
                        androidTtsReady = false;
                        emitStatus();
                        return;
                    }
                    selectBestOfflinePtBrVoice();
                    applyAndroidTtsParams(voiceSpeed, voicePitch);
                    androidTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String utteranceId) {
                            mainHandler.post(() -> {
                                speaking = true;
                                phase = "speaking";
                                emitTtsEvent("start", utteranceId);
                                mainHandler.removeCallbacks(fallbackSpeechPulse);
                                mainHandler.post(fallbackSpeechPulse);
                                emitStatus();
                            });
                        }

                        @Override public void onDone(String utteranceId) {
                            mainHandler.post(() -> {
                                speaking = false;
                                mainHandler.removeCallbacks(fallbackSpeechPulse);
                                lastAudioLevel = 0.0;
                                phase = listening ? "listening" : "off";
                                emitLevel(0.0, phase);
                                emitTtsEvent("done", utteranceId);
                                emitStatus();
                            });
                        }

                        @Override public void onError(String utteranceId) {
                            mainHandler.post(() -> {
                                speaking = false;
                                mainHandler.removeCallbacks(fallbackSpeechPulse);
                                lastAudioLevel = 0.0;
                                phase = listening ? "listening" : "off";
                                emitTtsEvent("error", utteranceId);
                                emitStatus();
                            });
                        }

                        @Override public void onStop(String utteranceId, boolean interrupted) {
                            mainHandler.post(() -> {
                                speaking = false;
                                mainHandler.removeCallbacks(fallbackSpeechPulse);
                                lastAudioLevel = 0.0;
                                phase = listening ? "listening" : "off";
                                emitLevel(0.0, phase);
                                emitTtsEvent(interrupted ? "interrupted" : "done", utteranceId);
                                emitStatus();
                            });
                        }
                    });
                    androidTtsReady = true;
                    emitStatus();
                    if (onReady != null) onReady.run();
                }));
            });
        }
    }

    private void selectBestOfflinePtBrVoice() {
        if (androidTts == null) return;
        try {
            Set<Voice> voices = androidTts.getVoices();
            Voice best = null;
            int bestScore = -1;
            if (voices != null) {
                for (Voice v : voices) {
                    if (v == null || v.isNetworkConnectionRequired()) continue;
                    Locale loc = v.getLocale();
                    if (loc == null || !"pt".equalsIgnoreCase(loc.getLanguage())) continue;
                    int score = 10;
                    if ("BR".equalsIgnoreCase(loc.getCountry())) score += 20;
                    if (v.getQuality() >= Voice.QUALITY_HIGH) score += 15;
                    else if (v.getQuality() >= Voice.QUALITY_NORMAL) score += 8;
                    if (v.getLatency() <= Voice.LATENCY_NORMAL) score += 5;
                    if (score > bestScore) {
                        bestScore = score;
                        best = v;
                    }
                }
            }
            if (best != null && androidTts.setVoice(best) == TextToSpeech.SUCCESS) {
                activeTtsVoiceName = best.getName();
            } else {
                androidTts.setLanguage(PT_BR);
                activeTtsVoiceName = "pt-BR-offline";
            }
        } catch (RuntimeException error) {
            androidTts.setLanguage(PT_BR);
            activeTtsVoiceName = "pt-BR-offline";
        }
    }

    private void applyAndroidTtsParams(float speed, float pitch) {
        if (androidTts == null) return;
        try {
            androidTts.setSpeechRate(speed);
            androidTts.setPitch(pitch);
        } catch (RuntimeException ignored) { }
    }

    private void speakViaAndroidOfflineTts(String text, float speed, float pitch, float volume) {
        ensureAndroidTtsReady(() -> {
            if (disposed || androidTts == null || !androidTtsReady || ttsAbortFlag.get()) return;
            applyAndroidTtsParams(speed, pitch);
            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, clamp(volume, 0.0f, 1.0f));
            String id = "nix-utt-" + utteranceSeq.incrementAndGet();
            androidTts.speak(text, TextToSpeech.QUEUE_ADD, params, id);
        });
    }

    private void stopSpeakingInternal(boolean interrupted) {
        ttsAbortFlag.set(true);
        ttsQueue.clear();
        mainHandler.removeCallbacks(fallbackSpeechPulse);
        boolean wasSpeaking = speaking;
        speaking = false;
        lastAudioLevel = 0.0;
        AudioTrack tr = activeAudioTrack;
        if (tr != null) {
            try { tr.pause(); tr.flush(); tr.stop(); } catch (RuntimeException ignored) { }
        }
        if (androidTts != null) {
            try { androidTts.stop(); } catch (RuntimeException ignored) { }
        }
        phase = listening ? "listening" : "off";
        emitLevel(0.0, phase);
        if (wasSpeaking && interrupted) {
            emitTtsEvent("interrupted", "barge-in");
        }
    }

    // =========================================================================
    // Hearing Capture (Silero VAD + Sherpa KWS + Whisper INT8 STT + Hardware AEC)
    // =========================================================================

    private void startCaptureInternal(boolean pushToTalk) {
        if (!micAllowed) {
            lastError = "Microfone bloqueado pelo controle de privacidade do NIX.";
            emitStatus();
            return;
        }
        if (Build.VERSION.SDK_INT >= 23
                && activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            SuperLooiApplication.requestVoicePermission();
            lastError = "Permissão de microfone solicitada ao usuário.";
            emitStatus();
            return;
        }
        // Evita conflito de microfone com o ForegroundService de Wake Word
        NixWakeWordService.pauseForTurn("audio_pipeline_capture");
        if (pushToTalk) {
            synchronized (pttLock) {
                pttBuffer = new float[SAMPLE_RATE * 4];
                pttLength = 0;
            }
            pttActive = true;
        }
        if (captureRunning.get()) {
            emitStatus();
            return;
        }
        captureRunning.set(true);
        listening = true;
        phase = speaking ? "speaking" : ("wake_word".equals(conversationMode) ? "standby_kws" : "listening");
        lastError = null;
        emitStatus();

        captureThread = new Thread(this::captureLoop, "nix-offline-hearing");
        captureThread.setDaemon(true);
        captureThread.start();
    }

    /**
     * Captura uma única fala mãos-livres (acionada logo após "Oi Amber" / "Ei NIX" ou botão Falar).
     * - Garante pausa/liberação do KWS antes de abrir o microfone.
     * - Usa Whisper INT8 local com VAD automático se instalado; caso contrário, usa o
     *   `SpeechRecognizer` nativo do Android (PT-BR, preferência offline) para funcionar de imediato.
     */
    private void startSingleUtteranceCapture() {
        if (disposed) return;
        if (Build.VERSION.SDK_INT >= 23
                && activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            SuperLooiApplication.requestVoicePermission();
            emitTranscript("", "permission_needed", 0L);
            return;
        }
        NixWakeWordService.pauseForTurn("single_utterance");
        stopCaptureInternal();
        stopSingleUtteranceRecognizer(false);

        File whisperDir = findHearingDir("whisper-int8", "sherpa-onnx-whisper");
        if (whisperDir != null && NixSherpaJni.ensureLoaded()) {
            // Usa captura local por AudioRecord + detecção de fim de fala para Whisper INT8
            captureSingleUtteranceWhisper();
            return;
        }

        mainHandler.post(() -> {
            if (disposed) return;
            if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                lastError = "Reconhecimento de voz não disponível neste aparelho.";
                emitStatus();
                emitTranscript("", "unavailable", 0L);
                return;
            }
            try {
                SpeechRecognizer rec = SpeechRecognizer.createSpeechRecognizer(activity);
                activeSpeechRecognizer = rec;
                singleUtteranceActive = true;
                singleUtteranceStartedMs = SystemClock.elapsedRealtime();
                listening = true;
                phase = "listening";
                lastError = null;
                emitStatus();

                rec.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {
                        listening = true;
                        phase = "listening";
                        emitStatus();
                    }
                    @Override public void onBeginningOfSpeech() {
                        mainHandler.removeCallbacks(singleUtteranceTimeout);
                        mainHandler.postDelayed(singleUtteranceTimeout, 9_000L);
                    }
                    @Override public void onRmsChanged(float rmsdB) {
                        double level = Math.max(0.0, Math.min(1.0, (rmsdB + 2.0) / 12.0));
                        lastAudioLevel = level;
                        emitLevel(level, "listening");
                    }
                    @Override public void onBufferReceived(byte[] buffer) { }
                    @Override public void onEndOfSpeech() {
                        phase = "transcribing";
                        emitStatus();
                    }
                    @Override public void onError(int error) {
                        Log.i(TAG, "SpeechRecognizer encerrado sem fala (code=" + error + ")");
                        stopSingleUtteranceRecognizer(false);
                        emitTranscript("", "cancelled", SystemClock.elapsedRealtime() - singleUtteranceStartedMs);
                    }
                    @Override public void onResults(Bundle results) {
                        long elapsed = SystemClock.elapsedRealtime() - singleUtteranceStartedMs;
                        ArrayList<String> matches = results != null
                            ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            : null;
                        String best = (matches != null && !matches.isEmpty() && matches.get(0) != null)
                            ? matches.get(0).trim()
                            : "";
                        stopSingleUtteranceRecognizer(false);
                        emitTranscript(best, "android-speech-ptbr", elapsed);
                    }
                    @Override public void onPartialResults(Bundle partialResults) { }
                    @Override public void onEvent(int eventType, Bundle params) { }
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR");
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
                rec.startListening(intent);
                mainHandler.removeCallbacks(singleUtteranceTimeout);
                mainHandler.postDelayed(singleUtteranceTimeout, 7_500L);
            } catch (Exception err) {
                Log.w(TAG, "Falha ao iniciar SpeechRecognizer: " + err.getMessage());
                stopSingleUtteranceRecognizer(false);
                emitTranscript("", "error", 0L);
            }
        });
    }

    private void stopSingleUtteranceRecognizer(boolean emitCancel) {
        mainHandler.removeCallbacks(singleUtteranceTimeout);
        boolean wasActive = singleUtteranceActive;
        singleUtteranceActive = false;
        mainHandler.post(() -> {
            SpeechRecognizer rec = activeSpeechRecognizer;
            activeSpeechRecognizer = null;
            if (rec != null) {
                try { rec.cancel(); } catch (Exception ignored) { }
                try { rec.destroy(); } catch (Exception ignored) { }
            }
            if (!captureRunning.get()) {
                listening = false;
                if (!speaking) {
                    phase = "off";
                    lastAudioLevel = 0.0;
                    emitLevel(0.0, "off");
                }
                emitStatus();
            }
            if (emitCancel && wasActive) {
                emitTranscript("", "timeout", SystemClock.elapsedRealtime() - singleUtteranceStartedMs);
            }
        });
    }

    private void captureSingleUtteranceWhisper() {
        singleUtteranceActive = true;
        captureRunning.set(true);
        listening = true;
        phase = "listening";
        emitStatus();
        captureThread = new Thread(() -> {
            AudioRecord record = null;
            try {
                int minBuf = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                int bufSize = Math.max(minBuf * 2, SAMPLE_RATE / 4 * 2);
                record = new AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufSize
                );
                if (record.getState() != AudioRecord.STATE_INITIALIZED) {
                    emitTranscript("", "error", 0L);
                    return;
                }
                record.startRecording();
                short[] frame = new short[512];
                float[] collected = new float[SAMPLE_RATE * 9];
                int collectedLen = 0;
                boolean heardSpeech = false;
                long startMs = SystemClock.elapsedRealtime();
                long lastVoiceMs = startMs;

                while (captureRunning.get() && singleUtteranceActive && !disposed) {
                    int read = record.read(frame, 0, frame.length);
                    if (read <= 0) continue;
                    double sumSq = 0.0;
                    for (int i = 0; i < read && collectedLen < collected.length; i++) {
                        float f = frame[i] / 32768.0f;
                        collected[collectedLen++] = f;
                        sumSq += (double) f * f;
                    }
                    double rms = Math.sqrt(sumSq / read);
                    emitLevel(Math.min(1.0, rms * 4.8), "listening");
                    long now = SystemClock.elapsedRealtime();
                    if (rms >= 0.022) {
                        heardSpeech = true;
                        lastVoiceMs = now;
                    }
                    if (!heardSpeech && (now - startMs) >= 4800L) break;
                    if (heardSpeech && (now - lastVoiceMs) >= 950L) break;
                    if ((now - startMs) >= 8500L || collectedLen >= collected.length) break;
                }
                singleUtteranceActive = false;
                if (heardSpeech && collectedLen >= SAMPLE_RATE / 4) {
                    submitSegmentForTranscription(Arrays.copyOf(collected, collectedLen));
                } else {
                    emitTranscript("", "silence", SystemClock.elapsedRealtime() - startMs);
                }
            } catch (Throwable err) {
                Log.w(TAG, "Erro na captura mãos-livres Whisper: " + err.getMessage());
                emitTranscript("", "error", 0L);
            } finally {
                singleUtteranceActive = false;
                captureRunning.set(false);
                listening = false;
                if (record != null) {
                    try { record.stop(); } catch (Exception ignored) { }
                    try { record.release(); } catch (Exception ignored) { }
                }
                if (!speaking) {
                    phase = "off";
                    lastAudioLevel = 0.0;
                }
                emitStatus();
            }
        }, "nix-single-utterance");
        captureThread.setDaemon(true);
        captureThread.start();
    }

    private void finishPushToTalkInternal() {
        pttActive = false;
        float[] captured;
        synchronized (pttLock) {
            captured = Arrays.copyOf(pttBuffer, pttLength);
            pttLength = 0;
        }
        stopCaptureInternal();
        if (captured.length >= SAMPLE_RATE / 4) {
            submitSegmentForTranscription(captured);
        } else {
            emitStatus();
        }
    }

    private void stopCaptureInternal() {
        captureRunning.set(false);
        pttActive = false;
        Thread t = captureThread;
        captureThread = null;
        if (t != null) {
            t.interrupt();
            try { t.join(400L); } catch (InterruptedException ignored) { }
        }
        listening = false;
        aecActive = false;
        nsActive = false;
        sileroVadActive = false;
        sherpaKwsActive = false;
        if (!speaking) {
            phase = "off";
            lastAudioLevel = 0.0;
            emitLevel(0.0, "off");
        }
    }

    private void ensureHearingNativeHandles() {
        if (!NixSherpaJni.ensureLoaded()) return;
        synchronized (vadKwsLock) {
            if (vadHandle == 0L) {
                File vadFile = findHearingFile("silero_vad.onnx");
                if (vadFile != null && vadFile.isFile()) {
                    vadHandle = NixSherpaJni.nativeCreateVad(
                        vadFile.getAbsolutePath(),
                        (float) vadSpeechThreshold,
                        (float) (vadSilenceEndMs / 1000.0),
                        0.20f,
                        20.0f,
                        SAMPLE_RATE,
                        1
                    );
                }
            }
            sileroVadActive = vadHandle != 0L;

            if ("wake_word".equals(conversationMode) && kwsHandle == 0L) {
                File kwsDir = findHearingDir("kws", "sherpa-onnx-kws");
                if (kwsDir != null) {
                    File enc = findFileMatching(kwsDir, "encoder", ".int8.onnx");
                    if (enc == null) enc = findFileMatching(kwsDir, "encoder", ".onnx");
                    File dec = findFileMatching(kwsDir, "decoder", ".onnx");
                    File join = findFileMatching(kwsDir, "joiner", ".int8.onnx");
                    if (join == null) join = findFileMatching(kwsDir, "joiner", ".onnx");
                    File tok = new File(kwsDir, "tokens.txt");
                    File kwFile = new File(kwsDir, "keywords.txt");
                    if (enc != null && dec != null && join != null && tok.isFile()) {
                        String defaultKwBuf =
                            "OY1 AE1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
                            + "OY1 AH1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
                            + "AE1 M B ER0 :1.5 #0.26 @Amber\n"
                            + "EY1 N IH1 K S :1.8 #0.20 @Ei_NIX\n"
                            + "EY1 N IY1 K S :1.8 #0.20 @Ei_NIX\n"
                            + "N IH1 K S :1.6 #0.28 @Nix\n";
                        kwsHandle = NixSherpaJni.nativeCreateKws(
                            enc.getAbsolutePath(),
                            dec.getAbsolutePath(),
                            join.getAbsolutePath(),
                            tok.getAbsolutePath(),
                            kwFile.isFile() ? kwFile.getAbsolutePath() : "",
                            kwFile.isFile() ? "" : defaultKwBuf,
                            0.22f,
                            1.65f,
                            2
                        );
                    }
                }
            }
            sherpaKwsActive = kwsHandle != 0L;
        }
    }

    private void captureLoop() {
        AudioRecord record = null;
        AcousticEchoCanceler aec = null;
        NoiseSuppressor ns = null;
        AutomaticGainControl agc = null;
        ensureHearingNativeHandles();
        try {
            int minBuf = AudioRecord.getMinBufferSize(
                SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            int bufSize = Math.max(minBuf, SAMPLE_RATE / 5 * 2);
            record = new AudioRecord(
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                bufSize
            );
            if (record.getState() != AudioRecord.STATE_INITIALIZED) {
                throw new IllegalStateException("AudioRecord não inicializou.");
            }
            int sessionId = record.getAudioSessionId();
            if (AcousticEchoCanceler.isAvailable()) {
                aec = AcousticEchoCanceler.create(sessionId);
                if (aec != null) { aec.setEnabled(true); aecActive = aec.getEnabled(); }
            }
            if (NoiseSuppressor.isAvailable()) {
                ns = NoiseSuppressor.create(sessionId);
                if (ns != null) { ns.setEnabled(true); nsActive = ns.getEnabled(); }
            }
            if (AutomaticGainControl.isAvailable()) {
                agc = AutomaticGainControl.create(sessionId);
                if (agc != null) agc.setEnabled(true);
            }

            record.startRecording();
            emitStatus();

            short[] frame = new short[512]; // 32 ms @ 16 kHz (janela exata do Silero VAD v5!)
            float[] floatFrame = new float[512];
            boolean inSpeech = false;
            boolean wakeArmedForSpeech = !"wake_word".equals(conversationMode);
            long lastVoiceMs = 0L;
            long lastEmitLevelMs = 0L;

            while (captureRunning.get() && micAllowed && !disposed) {
                int read = record.read(frame, 0, frame.length);
                if (read <= 0) continue;

                double sumSq = 0.0;
                for (int i = 0; i < read; i++) {
                    float f = frame[i] / 32768.0f;
                    floatFrame[i] = f;
                    sumSq += (double) f * f;
                }
                double rms = Math.sqrt(sumSq / read);
                double normalizedLevel = Math.min(1.0, rms * 4.5);
                long now = SystemClock.elapsedRealtime();

                if (!speaking && now - lastEmitLevelMs >= 80L) {
                    lastEmitLevelMs = now;
                    lastAudioLevel = normalizedLevel;
                    emitLevel(normalizedLevel, phase);
                }

                if (pttActive) {
                    synchronized (pttLock) {
                        if (pttLength + read <= MAX_PTT_SAMPLES) {
                            if (pttLength + read > pttBuffer.length) {
                                pttBuffer = Arrays.copyOf(pttBuffer, Math.min(MAX_PTT_SAMPLES, Math.max(pttBuffer.length * 2, pttLength + read)));
                            }
                            System.arraycopy(floatFrame, 0, pttBuffer, pttLength, read);
                            pttLength += read;
                        }
                    }
                    continue;
                }

                // Modo palavra de ativação: executa Sherpa KWS leve até detectar "nix"
                if ("wake_word".equals(conversationMode) && !wakeArmedForSpeech && !speaking) {
                    String hit = null;
                    synchronized (vadKwsLock) {
                        if (kwsHandle != 0L) {
                            hit = NixSherpaJni.nativeKwsAcceptAndDetect(kwsHandle, SAMPLE_RATE, floatFrame);
                        }
                    }
                    if (hit != null && !hit.isEmpty()) {
                        wakeArmedForSpeech = true;
                        phase = "listening";
                        emitWakeWord(hit);
                        emitStatus();
                    }
                    continue;
                }

                // Silero VAD neural quando carregado; fallback energético leve caso silero_vad.onnx ausente
                double vadProb;
                float[] completedSegment = null;
                boolean usedNeuralVad = false;
                synchronized (vadKwsLock) {
                    if (vadHandle != 0L) {
                        usedNeuralVad = true;
                        NixSherpaJni.nativeVadAcceptWaveform(vadHandle, floatFrame);
                        boolean neuralVoice = NixSherpaJni.nativeVadIsSpeechDetected(vadHandle);
                        vadProb = neuralVoice ? Math.max(0.84, Math.min(0.99, rms * 6.5)) : Math.min(0.25, rms * 2.0);
                        if (!speaking && wakeArmedForSpeech) {
                            completedSegment = NixSherpaJni.nativeVadPopSegment(vadHandle);
                        }
                    } else {
                        vadProb = Math.min(1.0, rms * 6.0);
                    }
                }
                if (usedNeuralVad && completedSegment != null && completedSegment.length >= SAMPLE_RATE / 4) {
                    emitVadEvent("speech_end", vadProb, rms);
                    submitSegmentForTranscription(completedSegment);
                    if ("wake_word".equals(conversationMode)) {
                        wakeArmedForSpeech = false;
                        phase = "standby_kws";
                    }
                }

                if (vadProb >= vadSpeechThreshold) {
                    lastVoiceMs = now;
                    if (!inSpeech) {
                        inSpeech = true;
                        emitVadEvent(speaking ? "barge_in_candidate" : "speech_start", vadProb, rms);
                    } else if (speaking) {
                        emitVadEvent("barge_in_candidate", vadProb, rms);
                    }
                } else if (inSpeech && (now - lastVoiceMs) >= vadSilenceEndMs) {
                    inSpeech = false;
                    emitVadEvent("speech_end", vadProb, rms);
                }
            }
        } catch (Throwable error) {
            lastError = "Falha na captura de áudio offline: " + error.getMessage();
            Log.e(TAG, lastError, error);
        } finally {
            captureRunning.set(false);
            listening = false;
            aecActive = false;
            nsActive = false;
            if (aec != null) { try { aec.release(); } catch (RuntimeException ignored) { } }
            if (ns != null) { try { ns.release(); } catch (RuntimeException ignored) { } }
            if (agc != null) { try { agc.release(); } catch (RuntimeException ignored) { } }
            if (record != null) {
                try { record.stop(); } catch (RuntimeException ignored) { }
                try { record.release(); } catch (RuntimeException ignored) { }
            }
            if (!speaking) {
                phase = "off";
                lastAudioLevel = 0.0;
            }
            emitStatus();
        }
    }

    private void submitSegmentForTranscription(float[] samples) {
        sttExecutor.submit(() -> {
            if (disposed || !NixSherpaJni.ensureLoaded()) return;
            long t0 = SystemClock.elapsedRealtime();
            phase = "transcribing";
            emitStatus();
            try {
                String text = null;
                boolean foundModel = false;
                synchronized (sttLock) {
                    if (disposed) return;
                    long handle = ensureWhisperSttHandleLocked();
                    if (handle != 0L) {
                        foundModel = true;
                        text = NixSherpaJni.nativeTranscribeOffline(handle, SAMPLE_RATE, samples);
                        if (unloadSttImmediately) {
                            releaseWhisperSttUnlocked();
                        }
                    }
                }
                long elapsed = SystemClock.elapsedRealtime() - t0;
                if (!foundModel) {
                    lastError = "Pacote Whisper INT8 não encontrado em models/hearing/whisper-int8/.";
                    emitStatus();
                    return;
                }
                if (text != null && !text.trim().isEmpty()) {
                    emitTranscript(text.trim(), "sherpa-whisper-int8", elapsed);
                }
            } catch (Throwable err) {
                lastError = "Falha na transcrição Whisper offline: " + err.getMessage();
                Log.e(TAG, lastError, err);
            } finally {
                phase = speaking ? "speaking" : (listening ? "listening" : "off");
                emitStatus();
            }
        });
    }

    private long ensureWhisperSttHandleLocked() {
        if (sttHandle != 0L) return sttHandle;
        File dir = findHearingDir("whisper-int8", "sherpa-onnx-whisper");
        if (dir == null) return 0L;
        File enc = findFileMatching(dir, "encoder", ".int8.onnx");
        if (enc == null) enc = findFileMatching(dir, "encoder", ".onnx");
        File dec = findFileMatching(dir, "decoder", ".int8.onnx");
        if (dec == null) dec = findFileMatching(dir, "decoder", ".onnx");
        File tok = findFileMatching(dir, "tokens", ".txt");
        if (enc == null || dec == null || tok == null) return 0L;
        sttHandle = NixSherpaJni.nativeCreateWhisperStt(
            enc.getAbsolutePath(),
            dec.getAbsolutePath(),
            tok.getAbsolutePath(),
            "pt",
            "transcribe",
            4
        );
        return sttHandle;
    }

    private void releaseWhisperSttUnlocked() {
        if (sttHandle != 0L) {
            NixSherpaJni.nativeDestroyStt(sttHandle);
            sttHandle = 0L;
        }
    }

    private void releaseNeuralTtsUnlocked() {
        if (neuralTtsHandle != 0L) {
            NixSherpaJni.nativeDestroyTts(neuralTtsHandle);
            neuralTtsHandle = 0L;
            loadedNeuralTtsKey = null;
        }
    }

    private void releaseNeuralTtsLocked() {
        synchronized (ttsLock) {
            releaseNeuralTtsUnlocked();
        }
    }

    private void releaseAuxiliaryNativeModels() {
        synchronized (sttLock) {
            releaseWhisperSttUnlocked();
        }
        synchronized (ttsLock) {
            releaseNeuralTtsUnlocked();
        }
        synchronized (vadKwsLock) {
            if (vadHandle != 0L && !captureRunning.get()) { NixSherpaJni.nativeDestroyVad(vadHandle); vadHandle = 0L; sileroVadActive = false; }
            if (kwsHandle != 0L && !captureRunning.get()) { NixSherpaJni.nativeDestroyKws(kwsHandle); kwsHandle = 0L; sherpaKwsActive = false; }
        }
    }

    // =========================================================================
    // Descoberta local de pacotes (prioriza F2FS interno -> fallback externo)
    // =========================================================================

    private File[] modelRoots(String sub) {
        if (externalModelsDir != null) {
            return new File[]{ new File(internalModelsDir, sub), new File(externalModelsDir, sub) };
        }
        return new File[]{ new File(internalModelsDir, sub) };
    }

    private File findHearingFile(String exactName) {
        for (File root : modelRoots("hearing")) {
            File direct = new File(root, exactName);
            if (direct.isFile()) return direct;
            File nested = new File(new File(root, "silero-vad"), exactName);
            if (nested.isFile()) return nested;
        }
        return null;
    }

    private File findHearingDir(String primary, String prefix) {
        if ("kws".equals(primary)) {
            File extracted = NixWakeWordService.ensureKwsAssetsExtracted(activity);
            if (extracted != null && extracted.isDirectory()) return extracted;
        }
        for (File root : modelRoots("hearing")) {
            File exact = new File(root, primary);
            if (exact.isDirectory()) return exact;
            File[] entries = root.listFiles();
            if (entries == null) continue;
            Arrays.sort(entries);
            for (File f : entries) {
                if (f.isDirectory() && f.getName().toLowerCase(Locale.ROOT).contains(prefix.toLowerCase(Locale.ROOT))) {
                    return f;
                }
            }
        }
        return null;
    }

    private File findVoicePackDir(String voiceIdHint, String prefix) {
        for (File root : modelRoots("voice")) {
            if (!root.isDirectory()) continue;
            File[] entries = root.listFiles();
            if (entries == null) continue;
            Arrays.sort(entries);
            if (voiceIdHint != null && !voiceIdHint.isEmpty()) {
                for (File f : entries) {
                    if (f.isDirectory() && f.getName().toLowerCase(Locale.ROOT).contains(voiceIdHint.toLowerCase(Locale.ROOT))) {
                        return f;
                    }
                }
            }
            for (File f : entries) {
                if (f.isDirectory() && f.getName().toLowerCase(Locale.ROOT).contains(prefix.toLowerCase(Locale.ROOT))) {
                    return f;
                }
            }
        }
        return null;
    }

    private static File findFileByExtension(File dir, String ext) {
        File[] files = dir.listFiles();
        if (files == null) return null;
        Arrays.sort(files);
        for (File f : files) {
            if (f.isFile() && f.getName().endsWith(ext)) return f;
        }
        return null;
    }

    private static File findFileMatching(File dir, String contains, String endsWith) {
        File[] files = dir.listFiles();
        if (files == null) return null;
        Arrays.sort(files);
        for (File f : files) {
            if (f.isFile() && f.getName().contains(contains) && f.getName().endsWith(endsWith)) return f;
        }
        return null;
    }

    private List<String> discoverModelsInSubdir(String sub) {
        List<String> found = new ArrayList<>();
        for (File dir : modelRoots(sub)) {
            if (!dir.isDirectory()) continue;
            File[] entries = dir.listFiles();
            if (entries == null) continue;
            Arrays.sort(entries);
            for (File f : entries) {
                String name = f.getName();
                if (name.startsWith(".")) continue;
                if (f.isDirectory() || name.endsWith(".onnx") || name.endsWith(".bin") || name.endsWith(".gguf")) {
                    if (!found.contains(name)) found.add(name);
                }
            }
        }
        return found;
    }

    // =========================================================================
    // Eventos nativos -> JS
    // =========================================================================

    private void emitStatus() {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("micPermission", SuperLooiApplication.voicePermission());
        payload.put("micActive", captureRunning.get() && listening);
        payload.put("listening", listening);
        payload.put("speaking", speaking);
        payload.put("phase", phase);
        payload.put("audioLevel", lastAudioLevel);
        payload.put("aecAvailable", aecAvailable);
        payload.put("aecActive", aecActive);
        payload.put("nsAvailable", nsAvailable);
        payload.put("nsActive", nsActive);
        payload.put("ttsReady", androidTtsReady || neuralTtsHandle != 0L);
        payload.put("ttsEngineActive", activeTtsEngineLabel);
        payload.put("ttsVoiceName", activeTtsVoiceName != null ? activeTtsVoiceName : voiceId);
        payload.put("ttsFallbackReason", ttsFallbackReason);
        payload.put("sherpaBundled", new File(nativeLibDir, "libsherpa-onnx-c-api.so").isFile());
        payload.put("jniLoaded", NixSherpaJni.isLoaded());
        payload.put("jniAbiVersion", NixSherpaJni.getAbiVersion());
        payload.put("sileroVadActive", sileroVadActive);
        payload.put("sherpaKwsActive", sherpaKwsActive);
        payload.put("installedHearingModels", discoverModelsInSubdir("hearing"));
        payload.put("installedVoiceModels", discoverModelsInSubdir("voice"));
        payload.put("lastError", lastError);
        send("status", payload);
    }

    private void emitLevel(double level, String currentPhase) {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("level", level);
        payload.put("phase", currentPhase);
        send("audioLevel", payload);
    }

    private void emitVadEvent(String kind, double vadProb, double rms) {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("kind", kind);
        payload.put("vadProbability", vadProb);
        payload.put("rms", rms);
        payload.put("aecActive", aecActive);
        payload.put("timestampMs", (double) System.currentTimeMillis());
        send("vad", payload);
    }

    private void emitWakeWord(String keyword) {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("keyword", keyword);
        payload.put("timestampMs", (double) System.currentTimeMillis());
        send("wakeWord", payload);
    }

    private void emitTranscript(String text, String engine, long latencyMs) {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("text", text);
        payload.put("engine", engine);
        payload.put("latencyMs", (double) latencyMs);
        payload.put("timestampMs", (double) System.currentTimeMillis());
        send("transcript", payload);
    }

    private void emitTtsEvent(String kind, String utteranceId) {
        if (disposed) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("kind", kind);
        payload.put("utteranceId", utteranceId);
        payload.put("timestampMs", (double) System.currentTimeMillis());
        send("tts", payload);
    }

    private void send(String event, Map<String, Object> payload) {
        if (disposed) return;
        mainHandler.post(() -> {
            if (disposed) return;
            try {
                emit.invoke(bridge, event, payload);
            } catch (ReflectiveOperationException error) {
                Log.w(TAG, "Falha ao emitir evento " + event, error);
            }
        });
    }

    private static float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }

    private void dispose() {
        disposed = true;
        if (activeInstance.get() == this) activeInstance.clear();
        stopSingleUtteranceRecognizer(false);
        stopCaptureInternal();
        stopSpeakingInternal(false);
        sttExecutor.shutdownNow();
        ttsExecutor.shutdownNow();
        try { sttExecutor.awaitTermination(800L, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { }
        try { ttsExecutor.awaitTermination(800L, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { }
        releaseAuxiliaryNativeModels();
        if (androidTts != null) {
            try { androidTts.shutdown(); } catch (RuntimeException ignored) { }
            androidTts = null;
        }
    }
}
