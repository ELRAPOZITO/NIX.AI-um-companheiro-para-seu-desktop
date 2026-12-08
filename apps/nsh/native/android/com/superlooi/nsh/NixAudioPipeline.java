package com.superlooi.nsh;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;

/**
 * Pipeline preparatório 100% offline de Audição e Voz do NIX.AI para Android ARM64.
 *
 * Recursos:
 * - Privacidade por padrão: microfone começa fisicamente DESLIGADO (`micAllowed = false`)
 *   e libera `AudioRecord`, AEC e NS imediatamente ao pausar ou desativar.
 * - Cancelamento de eco de hardware via `VOICE_COMMUNICATION` + `AcousticEchoCanceler` +
 *   `NoiseSuppressor` + `AutomaticGainControl` (DSP nativo do Snapdragon 8 Gen 2).
 * - Medição contínua de nível RMS (0..1) para sincronizar olhos e expressões do NIX sem usar GPU para IA.
 * - Síntese de voz local 100% offline filtrando estritamente vozes sem rede (`!isNetworkConnectionRequired`),
 *   com suporte a fila por frase (streaming do LLM), velocidade, entonação, volume e interrupção instantânea (barge-in).
 * - Descoberta de modelos neurais locais (Whisper ONNX / Silero VAD / KWS / Kokoro-82M / Piper VITS)
 *   prontos para uso sobre a `libsherpa-onnx-c-api.so` (v1.12.26) já empacotada no APK.
 */
public final class NixAudioPipeline extends View {
    private static final String TAG = "NixAudioPipeline";
    private static final int SAMPLE_RATE = 16000;
    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    private final Activity activity;
    private final Object bridge;
    private final Method emit;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final File nativeLibDir;
    private final File internalModelsDir;
    private final File externalModelsDir;

    private volatile boolean disposed;
    private volatile boolean micAllowed;
    private volatile boolean speaking;
    private volatile boolean listening;
    private volatile String phase = "off";
    private volatile double lastAudioLevel;
    private volatile float voiceSpeed = 1.02f;
    private volatile float voicePitch = 1.0f;
    private volatile float voiceVolume = 0.92f;
    private volatile String preferredVoiceEngine = "piper-vits-ptbr";
    private volatile double vadSpeechThreshold = 0.52;
    private volatile long vadSilenceEndMs = 750L;

    // Captura de microfone + AEC/NS de hardware
    private final AtomicBoolean captureRunning = new AtomicBoolean(false);
    private Thread captureThread;
    private volatile boolean aecActive;
    private volatile boolean nsActive;
    private final boolean aecAvailable = AcousticEchoCanceler.isAvailable();
    private final boolean nsAvailable = NoiseSuppressor.isAvailable();

    // TTS local offline
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private volatile String activeTtsVoiceName;
    private final AtomicInteger utteranceSeq = new AtomicInteger(0);
    private String lastCommandJson = "";
    private volatile String lastError;

    // Pulso suave de amplitude durante fala local para sincronizar olhos/rosto
    private final Runnable speechLevelPulse = new Runnable() {
        private int tick = 0;

        @Override public void run() {
            if (disposed || !speaking) {
                lastAudioLevel = 0.0;
                return;
            }
            tick++;
            // Cadência orgânica simulada (0.28 .. 0.78) quando o TTS do sistema não expõe PCM direto
            double level = 0.38 + 0.24 * Math.sin(tick * 0.75) + 0.14 * Math.cos(tick * 1.45);
            level = Math.max(0.12, Math.min(0.88, level));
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
                case "setPrivacy":
                    boolean nextMicAllowed = cmd.optBoolean("micAllowed", false);
                    this.micAllowed = nextMicAllowed;
                    if (!nextMicAllowed) {
                        stopCaptureInternal();
                        if (!speaking) phase = "off";
                    }
                    emitStatus();
                    break;
                case "configureVoice":
                    voiceSpeed = clamp((float) cmd.optDouble("speed", voiceSpeed), 0.70f, 1.40f);
                    voicePitch = clamp((float) cmd.optDouble("pitch", voicePitch), 0.75f, 1.30f);
                    voiceVolume = clamp((float) cmd.optDouble("volume", voiceVolume), 0.0f, 1.0f);
                    preferredVoiceEngine = cmd.optString("engine", preferredVoiceEngine);
                    applyTtsParams();
                    emitStatus();
                    break;
                case "configureHearing":
                    vadSpeechThreshold = Math.max(0.25, Math.min(0.92, cmd.optDouble("vadSpeechThreshold", vadSpeechThreshold)));
                    vadSilenceEndMs = Math.max(400L, Math.min(2000L, cmd.optLong("vadSilenceEndMs", vadSilenceEndMs)));
                    emitStatus();
                    break;
                case "startListening":
                    startCaptureInternal();
                    break;
                case "stopListening":
                    stopCaptureInternal();
                    emitStatus();
                    break;
                case "speak": {
                    String text = cmd.optString("text", "").trim();
                    boolean queue = cmd.optBoolean("queue", false);
                    if (!text.isEmpty()) {
                        speakOffline(text, queue);
                    }
                    break;
                }
                case "stopSpeaking":
                    stopSpeakingInternal(true);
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

    private void ensureTtsReady(Runnable onReady) {
        if (disposed) return;
        if (tts != null && ttsReady) {
            if (onReady != null) onReady.run();
            return;
        }
        if (tts == null) {
            tts = new TextToSpeech(activity, status -> mainHandler.post(() -> {
                if (disposed || tts == null) return;
                if (status != TextToSpeech.SUCCESS) {
                    lastError = "TTS offline do sistema indisponível (código " + status + ").";
                    ttsReady = false;
                    emitStatus();
                    return;
                }
                selectBestOfflinePtBrVoice();
                applyTtsParams();
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String utteranceId) {
                        mainHandler.post(() -> {
                            speaking = true;
                            phase = "speaking";
                            emitTtsEvent("start", utteranceId);
                            mainHandler.removeCallbacks(speechLevelPulse);
                            mainHandler.post(speechLevelPulse);
                            emitStatus();
                        });
                    }

                    @Override public void onDone(String utteranceId) {
                        mainHandler.post(() -> {
                            speaking = false;
                            mainHandler.removeCallbacks(speechLevelPulse);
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
                            mainHandler.removeCallbacks(speechLevelPulse);
                            lastAudioLevel = 0.0;
                            phase = listening ? "listening" : "off";
                            emitTtsEvent("error", utteranceId);
                            emitStatus();
                        });
                    }

                    @Override public void onStop(String utteranceId, boolean interrupted) {
                        mainHandler.post(() -> {
                            speaking = false;
                            mainHandler.removeCallbacks(speechLevelPulse);
                            lastAudioLevel = 0.0;
                            phase = listening ? "listening" : "off";
                            emitLevel(0.0, phase);
                            emitTtsEvent(interrupted ? "interrupted" : "done", utteranceId);
                            emitStatus();
                        });
                    }
                });
                ttsReady = true;
                lastError = null;
                emitStatus();
                if (onReady != null) onReady.run();
            }));
        }
    }

    private void selectBestOfflinePtBrVoice() {
        if (tts == null) return;
        try {
            Set<Voice> voices = tts.getVoices();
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
            if (best != null && tts.setVoice(best) == TextToSpeech.SUCCESS) {
                activeTtsVoiceName = best.getName();
            } else {
                tts.setLanguage(PT_BR);
                activeTtsVoiceName = "pt-BR-local";
            }
        } catch (RuntimeException error) {
            Log.w(TAG, "Falha ao selecionar voz offline PT-BR", error);
            tts.setLanguage(PT_BR);
            activeTtsVoiceName = "pt-BR-local";
        }
    }

    private void applyTtsParams() {
        if (tts == null) return;
        try {
            tts.setSpeechRate(voiceSpeed);
            tts.setPitch(voicePitch);
        } catch (RuntimeException ignored) { }
    }

    private void speakOffline(String text, boolean queue) {
        ensureTtsReady(() -> {
            if (disposed || tts == null || !ttsReady) return;
            applyTtsParams();
            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, voiceVolume);
            String id = "nix-utt-" + utteranceSeq.incrementAndGet();
            int mode = queue ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH;
            int res = tts.speak(text, mode, params, id);
            if (res != TextToSpeech.SUCCESS) {
                lastError = "Falha ao sintetizar voz local (código " + res + ").";
                emitStatus();
            }
        });
    }

    private void stopSpeakingInternal(boolean interrupted) {
        mainHandler.removeCallbacks(speechLevelPulse);
        boolean wasSpeaking = speaking;
        speaking = false;
        lastAudioLevel = 0.0;
        if (tts != null) {
            try { tts.stop(); } catch (RuntimeException ignored) { }
        }
        phase = listening ? "listening" : "off";
        emitLevel(0.0, phase);
        if (wasSpeaking && interrupted) {
            emitTtsEvent("interrupted", "barge-in");
        }
    }

    private void startCaptureInternal() {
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
        if (captureRunning.get()) {
            emitStatus();
            return;
        }
        captureRunning.set(true);
        listening = true;
        phase = speaking ? "speaking" : "listening";
        lastError = null;
        emitStatus();

        captureThread = new Thread(this::captureLoop, "nix-offline-hearing");
        captureThread.setDaemon(true);
        captureThread.start();
    }

    private void stopCaptureInternal() {
        captureRunning.set(false);
        Thread t = captureThread;
        captureThread = null;
        if (t != null) {
            t.interrupt();
            try { t.join(400L); } catch (InterruptedException ignored) { }
        }
        listening = false;
        aecActive = false;
        nsActive = false;
        if (!speaking) {
            phase = "off";
            lastAudioLevel = 0.0;
            emitLevel(0.0, "off");
        }
    }

    private void captureLoop() {
        AudioRecord record = null;
        AcousticEchoCanceler aec = null;
        NoiseSuppressor ns = null;
        AutomaticGainControl agc = null;
        try {
            int minBuf = AudioRecord.getMinBufferSize(
                SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            int bufSize = Math.max(minBuf, SAMPLE_RATE / 5 * 2);
            // VOICE_COMMUNICATION ativa o caminho de DSP/AEC de hardware no Snapdragon 8 Gen 2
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
                if (aec != null) {
                    aec.setEnabled(true);
                    aecActive = aec.getEnabled();
                }
            }
            if (NoiseSuppressor.isAvailable()) {
                ns = NoiseSuppressor.create(sessionId);
                if (ns != null) {
                    ns.setEnabled(true);
                    nsActive = ns.getEnabled();
                }
            }
            if (AutomaticGainControl.isAvailable()) {
                agc = AutomaticGainControl.create(sessionId);
                if (agc != null) agc.setEnabled(true);
            }

            record.startRecording();
            emitStatus();

            short[] frame = new short[640]; // 40 ms @ 16 kHz
            boolean inSpeech = false;
            long lastVoiceMs = 0L;
            long lastEmitLevelMs = 0L;

            while (captureRunning.get() && micAllowed && !disposed) {
                int read = record.read(frame, 0, frame.length);
                if (read <= 0) continue;

                double sumSq = 0.0;
                for (int i = 0; i < read; i++) {
                    double s = frame[i] / 32768.0;
                    sumSq += s * s;
                }
                double rms = Math.sqrt(sumSq / read);
                double normalizedLevel = Math.min(1.0, rms * 4.5);
                // Estimativa local de probabilidade de voz (preparada para Silero VAD ONNX)
                double vadProb = Math.min(1.0, rms * 6.0);
                long now = SystemClock.elapsedRealtime();

                if (!speaking && now - lastEmitLevelMs >= 80L) {
                    lastEmitLevelMs = now;
                    lastAudioLevel = normalizedLevel;
                    emitLevel(normalizedLevel, "listening");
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

    private List<String> discoverModelsInSubdir(String sub) {
        List<String> found = new ArrayList<>();
        File[] roots = externalModelsDir != null
            ? new File[]{ new File(internalModelsDir, sub), new File(externalModelsDir, sub) }
            : new File[]{ new File(internalModelsDir, sub) };
        for (File dir : roots) {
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
        payload.put("ttsReady", ttsReady);
        payload.put("ttsEngineActive", "android-offline-tts");
        payload.put("ttsVoiceName", activeTtsVoiceName);
        payload.put("sherpaBundled", new File(nativeLibDir, "libsherpa-onnx-c-api.so").isFile());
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
        stopCaptureInternal();
        stopSpeakingInternal(false);
        if (tts != null) {
            try { tts.shutdown(); } catch (RuntimeException ignored) { }
            tts = null;
        }
    }
}
