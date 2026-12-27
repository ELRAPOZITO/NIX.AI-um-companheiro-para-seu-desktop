package com.superlooi.nsh;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.NoiseSuppressor;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Módulo 3 — ForegroundService de Wake Word Local ("Oi Amber" / "Ei NIX") com Sherpa-ONNX KWS.
 *
 * - Usa `foregroundServiceType="microphone"` (Android 10–17) com notificação persistente discreta.
 * - Extrai automaticamente o modelo Sherpa-ONNX KWS empacotado em `assets/kws/` para `<filesDir>/kws/`.
 * - Motor 100% open-source compatível com GNU GPL-3.0 (Sherpa-ONNX Apache-2.0 via `NixSherpaJni`).
 * - Coordena pausa/liberação imediata do `AudioRecord` ao detectar wake word e rearmamento automático
 *   após o turno (com watchdog de segurança de 25 s) para zero conflito de microfone.
 * - Economia de bateria inteligente: observa carregador/dock (`ACTION_BATTERY_CHANGED`) com modo
 *   "Só na tomada" ou "Sempre" (proteção automática abaixo de 12% de bateria).
 */
public final class NixWakeWordService extends Service {
    private static final String TAG = "NixWakeWord";
    private static final String CHANNEL_ID = "nix_alexa_wake_channel";
    private static final int NOTIFICATION_ID = 7421;
    private static final int SAMPLE_RATE = 16000;
    private static final int REQ_WAKE_PERMISSIONS = 7429;
    private static final long TURN_WATCHDOG_MS = 25_000L;

    static final String PREFS = "nix_smart_display_prefs";
    static final String KEY_ENABLED = "alexa_enabled";
    static final String KEY_ONLY_CHARGING = "only_while_charging";
    static final String KEY_ALLOW_BATTERY = "allow_on_battery";
    static final String KEY_KEYWORDS = "keywords_buf";
    static final String KEY_ACTIVE_CHARACTER = "active_character";

    public static final String ACTION_START = "com.superlooi.nsh.ACTION_START_WAKE_WORD";
    public static final String ACTION_STOP = "com.superlooi.nsh.ACTION_STOP_WAKE_WORD";
    public static final String ACTION_PAUSE_TURN = "com.superlooi.nsh.ACTION_PAUSE_WAKE_WORD";
    public static final String ACTION_RESUME_TURN = "com.superlooi.nsh.ACTION_RESUME_WAKE_WORD";
    public static final String ACTION_WAKE_TRIGGERED = "com.superlooi.nsh.ACTION_WAKE_TRIGGERED";
    public static final String EXTRA_WAKE_KEYWORD = "wake_keyword";
    public static final String EXTRA_WAKE_CHARACTER = "wake_character";
    public static final String EXTRA_DOCK_MODE = "dock_mode";

    private static final String[] KWS_ASSET_FILES = new String[] {
        "encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx",
        "decoder-epoch-13-avg-2-chunk-16-left-64.onnx",
        "joiner-epoch-13-avg-2-chunk-16-left-64.int8.onnx",
        "tokens.txt",
    };

    private static final String DEFAULT_KEYWORDS =
        "OY1 AE1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
        + "OY1 AH1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
        + "OY1 AA1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
        + "OW1 IY0 AE1 M B ER0 :1.8 #0.20 @Oi_Amber\n"
        + "OY1 AE1 M B EH1 R :1.8 #0.20 @Oi_Amber\n"
        + "AE1 M B ER0 :1.5 #0.26 @Amber\n"
        + "AH1 M B ER0 :1.5 #0.26 @Amber\n"
        + "EY1 N IH1 K S :1.8 #0.20 @Ei_NIX\n"
        + "EY1 N IY1 K S :1.8 #0.20 @Ei_NIX\n"
        + "HH EY1 N IH1 K S :1.8 #0.20 @Ei_NIX\n"
        + "EH1 IY0 N IH1 K S :1.8 #0.20 @Ei_NIX\n"
        + "N IH1 K S :1.6 #0.28 @Nix\n"
        + "N IY1 K S :1.6 #0.28 @Nix\n";

    private static volatile NixWakeWordService activeService;
    private static volatile boolean serviceRunning;
    private static volatile boolean listeningNow;
    private static volatile boolean pausedForTurn;
    private static volatile String lastStatusReason = "Chamar por voz em espera.";
    private static volatile WeakReference<ControllerView> activeController = new WeakReference<>(null);

    // Fila de wake pendente para nunca perder evento ao acordar do DreamService ou background
    private static final Object pendingWakeLock = new Object();
    private static String pendingWakeKeyword;
    private static String pendingWakeCharacter;
    private static long pendingWakeTimestampMs;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean workerRunning = new AtomicBoolean(false);
    private Thread kwsThread;
    private long kwsHandle;
    private boolean onlyWhileCharging = true;
    private boolean allowOnBattery = false;
    private boolean currentlyPlugged = false;
    private int currentBatteryLevel = 100;
    private String keywordsBuf = DEFAULT_KEYWORDS;
    private boolean batteryReceiverRegistered;

    private final Runnable turnRearmWatchdog = () -> {
        if (pausedForTurn && serviceRunning) {
            Log.i(TAG, "Watchdog de turno acionado — rearmando KWS automaticamente");
            resumeWorkerAfterTurn("watchdog");
        }
    };

    private final BroadcastReceiver powerReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            updatePowerStateFromIntent(intent);
            evaluateListeningPolicy();
        }
    };

    public static boolean isWakeServiceRunning() {
        return serviceRunning;
    }

    public static boolean isWakeListeningNow() {
        return serviceRunning && listeningNow && !pausedForTurn;
    }

    /** Garante que o serviço suba (ex.: ao entrar no DreamService/tela de descanso) se habilitado. */
    public static void startIfEnabled(Context ctx) {
        if (ctx == null || serviceRunning) return;
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!sp.getBoolean(KEY_ENABLED, false)) return;
        if (Build.VERSION.SDK_INT >= 23
            && ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "startIfEnabled ignorado: RECORD_AUDIO não concedido");
            return;
        }
        Intent svc = new Intent(ctx, NixWakeWordService.class);
        svc.setAction(ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(svc);
            } else {
                ctx.startService(svc);
            }
            Log.i(TAG, "Serviço iniciado automaticamente a partir de " + ctx.getClass().getSimpleName());
        } catch (Exception err) {
            Log.w(TAG, "Não foi possível iniciar serviço em segundo plano: " + err.getMessage());
        }
    }

    /** Pausa imediatamente o KWS e libera o AudioRecord para evitar conflito de microfone com STT. */
    public static void pauseForTurn(String reason) {
        NixWakeWordService svc = activeService;
        if (svc != null) {
            svc.pauseWorkerForTurn(reason);
        } else {
            pausedForTurn = true;
            listeningNow = false;
        }
    }

    /** Rearma o KWS após a conclusão (ou cancelamento) de um turno de voz. */
    public static void resumeAfterTurn(String reason) {
        NixWakeWordService svc = activeService;
        if (svc != null) {
            svc.resumeWorkerAfterTurn(reason);
        } else {
            pausedForTurn = false;
        }
    }

    /** Extrai os arquivos do modelo Sherpa-ONNX KWS de `assets/kws/` para `<filesDir>/kws/`. */
    static File ensureKwsAssetsExtracted(Context ctx) {
        File targetDir = new File(ctx.getFilesDir(), "kws");
        if (!targetDir.isDirectory() && !targetDir.mkdirs()) {
            Log.e(TAG, "Falha ao criar diretório " + targetDir.getAbsolutePath());
            return null;
        }
        boolean allPresent = true;
        for (String name : KWS_ASSET_FILES) {
            File dest = new File(targetDir, name);
            if (dest.isFile() && dest.length() > 0L) continue;
            File tmp = new File(targetDir, name + ".tmp");
            try (InputStream in = ctx.getAssets().open("kws/" + name);
                 FileOutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[32768];
                int n;
                long total = 0L;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                    total += n;
                }
                out.getFD().sync();
                if (!tmp.renameTo(dest)) {
                    // Fallback se rename falhar
                    if (!dest.isFile() || dest.length() == 0L) allPresent = false;
                } else {
                    Log.i(TAG, "Asset KWS extraído: " + name + " (" + total + " bytes)");
                }
            } catch (Exception err) {
                Log.w(TAG, "Não foi possível extrair asset kws/" + name + ": " + err.getMessage());
                if (tmp.exists()) { tmp.delete(); }
                allPresent = false;
            }
        }
        return allPresent && new File(targetDir, "tokens.txt").isFile() ? targetDir : null;
    }

    @Override public void onCreate() {
        super.onCreate();
        activeService = this;
        ensureNotificationChannel();
        loadPrefs();
        registerPowerObserver();
        Log.i(TAG, "NixWakeWordService criado");
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;

        if (ACTION_STOP.equals(action)) {
            Log.i(TAG, "Comando STOP recebido");
            mainHandler.removeCallbacks(turnRearmWatchdog);
            pausedForTurn = false;
            stopKwsWorker();
            serviceRunning = false;
            listeningNow = false;
            savePrefs(false);
            notifyControllerStatus("Chamar por voz desativado.");
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_PAUSE_TURN.equals(action)) {
            pauseWorkerForTurn("intent_pause");
            return START_STICKY;
        }

        if (ACTION_RESUME_TURN.equals(action)) {
            resumeWorkerAfterTurn("intent_resume");
            return START_STICKY;
        }

        boolean keywordsChanged = false;
        if (intent != null) {
            if (intent.hasExtra(KEY_ONLY_CHARGING)) {
                onlyWhileCharging = intent.getBooleanExtra(KEY_ONLY_CHARGING, true);
            }
            if (intent.hasExtra(KEY_ALLOW_BATTERY)) {
                allowOnBattery = intent.getBooleanExtra(KEY_ALLOW_BATTERY, false);
            }
            String customKw = intent.getStringExtra(KEY_KEYWORDS);
            if (customKw != null && !customKw.trim().isEmpty() && !customKw.equals(keywordsBuf)) {
                keywordsBuf = customKw;
                keywordsChanged = true;
            }
            savePrefs(true);
        }

        if (Build.VERSION.SDK_INT >= 23
            && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "Abortando startForeground: permissão RECORD_AUDIO ausente");
            serviceRunning = false;
            listeningNow = false;
            notifyControllerStatus("Permita o microfone para ouvir \"Oi Amber\" ou \"Ei NIX\".");
            stopSelf();
            return START_NOT_STICKY;
        }

        Notification notification = buildNotification("Diga \"Oi Amber\" ou \"Ei NIX\"");
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException err) {
            Log.e(TAG, "Falha em startForeground(microphone): " + err.getMessage(), err);
            serviceRunning = false;
            listeningNow = false;
            notifyControllerStatus("Abra o aplicativo para iniciar a escuta por voz.");
            stopSelf();
            return START_NOT_STICKY;
        }

        serviceRunning = true;
        if (keywordsChanged && workerRunning.get()) {
            stopKwsWorker();
        }
        evaluateListeningPolicy();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        Log.i(TAG, "NixWakeWordService encerrado");
        mainHandler.removeCallbacks(turnRearmWatchdog);
        stopKwsWorker();
        unregisterPowerObserver();
        serviceRunning = false;
        listeningNow = false;
        pausedForTurn = false;
        if (activeService == this) activeService = null;
        notifyControllerStatus("Chamar por voz desativado.");
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    private void loadPrefs() {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        onlyWhileCharging = sp.getBoolean(KEY_ONLY_CHARGING, true);
        allowOnBattery = sp.getBoolean(KEY_ALLOW_BATTERY, false);
        String savedKw = sp.getString(KEY_KEYWORDS, DEFAULT_KEYWORDS);
        // Atualiza keywords legadas (formato antigo "@Oi_Amber :1.4 #0.30") automaticamente
        if (savedKw == null || savedKw.trim().isEmpty() || savedKw.contains("@Oi_Amber :")) {
            keywordsBuf = DEFAULT_KEYWORDS;
        } else {
            keywordsBuf = savedKw;
        }
    }

    private void savePrefs(boolean enabled) {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
            .putBoolean(KEY_ENABLED, enabled)
            .putBoolean(KEY_ONLY_CHARGING, onlyWhileCharging)
            .putBoolean(KEY_ALLOW_BATTERY, allowOnBattery)
            .putString(KEY_KEYWORDS, keywordsBuf)
            .apply();
    }

    private void registerPowerObserver() {
        if (batteryReceiverRegistered) return;
        IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        Intent sticky = Build.VERSION.SDK_INT >= 33
            ? registerReceiver(powerReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            : registerReceiver(powerReceiver, filter);
        batteryReceiverRegistered = true;
        if (sticky != null) updatePowerStateFromIntent(sticky);
    }

    private void unregisterPowerObserver() {
        if (!batteryReceiverRegistered) return;
        try {
            unregisterReceiver(powerReceiver);
        } catch (IllegalArgumentException ignored) { }
        batteryReceiverRegistered = false;
    }

    private void updatePowerStateFromIntent(Intent intent) {
        int plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
        int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN);
        int rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        if (rawLevel >= 0 && scale > 0) {
            currentBatteryLevel = Math.max(0, Math.min(100, Math.round((rawLevel * 100f) / scale)));
        }
        currentlyPlugged = plugged != 0 || status == BatteryManager.BATTERY_STATUS_CHARGING;
    }

    private void pauseWorkerForTurn(String reason) {
        Log.i(TAG, "Pausando KWS e liberando microfone para turno (" + reason + ")");
        pausedForTurn = true;
        mainHandler.removeCallbacks(turnRearmWatchdog);
        mainHandler.postDelayed(turnRearmWatchdog, TURN_WATCHDOG_MS);
        stopKwsWorker();
        notifyControllerStatus("Ouvindo seu comando…");
    }

    private void resumeWorkerAfterTurn(String reason) {
        mainHandler.removeCallbacks(turnRearmWatchdog);
        if (!pausedForTurn && workerRunning.get()) return;
        Log.i(TAG, "Rearmando KWS após turno (" + reason + ")");
        pausedForTurn = false;
        if (serviceRunning) {
            evaluateListeningPolicy();
        }
    }

    private void evaluateListeningPolicy() {
        if (pausedForTurn) {
            listeningNow = false;
            notifyControllerStatus("Ouvindo seu comando…");
            return;
        }
        boolean shouldListen;
        String reason;
        if (currentlyPlugged) {
            shouldListen = true;
            reason = "Ouvindo agora — diga \"Oi Amber\" ou \"Ei NIX\"";
        } else if (onlyWhileCharging && !allowOnBattery) {
            shouldListen = false;
            reason = "Aguardando carregador para ouvir por voz";
        } else if (currentBatteryLevel <= 12) {
            shouldListen = false;
            reason = "Bateria baixa (" + currentBatteryLevel + "%) — escuta pausada";
        } else {
            shouldListen = true;
            reason = "Ouvindo agora — diga \"Oi Amber\" ou \"Ei NIX\"";
        }

        Log.i(TAG, "Política de escuta: shouldListen=" + shouldListen
            + " plugged=" + currentlyPlugged
            + " battery=" + currentBatteryLevel + "%"
            + " onlyCharging=" + onlyWhileCharging
            + " allowBattery=" + allowOnBattery);

        if (shouldListen) {
            boolean started = startKwsWorker();
            if (started) {
                updateNotification("Diga \"Oi Amber\" ou \"Ei NIX\"");
                notifyControllerStatus(reason);
            }
        } else {
            stopKwsWorker();
            updateNotification(reason);
            notifyControllerStatus(reason);
        }
    }

    private File findOrExtractKwsModelDir() {
        File extracted = ensureKwsAssetsExtracted(this);
        if (extracted != null) return extracted;
        File[] roots = new File[] {
            new File(getFilesDir(), "kws"),
            new File(getFilesDir(), "models/kws"),
            new File(getFilesDir(), "models/hearing/kws"),
            getExternalFilesDir(null) != null ? new File(getExternalFilesDir(null), "models/kws") : null,
        };
        for (File dir : roots) {
            if (dir != null && new File(dir, "tokens.txt").isFile()) return dir;
            if (dir != null && dir.isDirectory()) {
                File[] children = dir.listFiles();
                if (children != null) {
                    for (File child : children) {
                        if (child.isDirectory() && new File(child, "tokens.txt").isFile()) return child;
                    }
                }
            }
        }
        return null;
    }

    private synchronized boolean startKwsWorker() {
        if (workerRunning.get()) return true;
        File modelDir = findOrExtractKwsModelDir();
        if (modelDir == null) {
            listeningNow = false;
            Log.e(TAG, "Modelo KWS não encontrado nem nos assets nem em filesDir/kws");
            notifyControllerStatus("Modelo de voz local indisponível neste aparelho.");
            return false;
        }
        if (!NixSherpaJni.ensureLoaded()) {
            listeningNow = false;
            Log.e(TAG, "Falha ao carregar libnix_sherpa_jni.so: " + NixSherpaJni.getLoadError());
            notifyControllerStatus("Motor de voz local indisponível neste aparelho.");
            return false;
        }
        File encoder = findFileWithPrefix(modelDir, "encoder", ".onnx");
        File decoder = findFileWithPrefix(modelDir, "decoder", ".onnx");
        File joiner = findFileWithPrefix(modelDir, "joiner", ".onnx");
        File tokens = new File(modelDir, "tokens.txt");
        if (encoder == null || decoder == null || joiner == null || !tokens.isFile()) {
            listeningNow = false;
            Log.e(TAG, "Arquivos do modelo KWS incompletos em " + modelDir.getAbsolutePath());
            notifyControllerStatus("Arquivos do modelo de voz incompletos.");
            return false;
        }

        // Grava keywords.txt em disco (mesmo fluxo validado do kws.rs) para máxima compatibilidade com Sherpa-ONNX
        File keywordsFile = new File(modelDir, "keywords.txt");
        String effectiveKw = (keywordsBuf != null && !keywordsBuf.trim().isEmpty()) ? keywordsBuf : DEFAULT_KEYWORDS;
        try (FileOutputStream fos = new FileOutputStream(keywordsFile)) {
            fos.write(effectiveKw.getBytes(StandardCharsets.UTF_8));
        } catch (Exception err) {
            Log.w(TAG, "Falha ao gravar keywords.txt em disco, usando buffer em memória: " + err.getMessage());
            keywordsFile = null;
        }

        kwsHandle = NixSherpaJni.nativeCreateKws(
            encoder.getAbsolutePath(),
            decoder.getAbsolutePath(),
            joiner.getAbsolutePath(),
            tokens.getAbsolutePath(),
            keywordsFile != null && keywordsFile.isFile() ? keywordsFile.getAbsolutePath() : "",
            keywordsFile != null && keywordsFile.isFile() ? "" : effectiveKw,
            0.22f,
            1.65f,
            2
        );
        if (kwsHandle == 0L) {
            listeningNow = false;
            Log.e(TAG, "nativeCreateKws retornou 0L! dir=" + modelDir.getAbsolutePath());
            notifyControllerStatus("Não foi possível iniciar a escuta por voz.");
            return false;
        }

        Log.i(TAG, "Sherpa-ONNX KWS carregado com sucesso! dir=" + modelDir.getAbsolutePath()
            + " keywordsLines=" + effectiveKw.split("\n").length);

        workerRunning.set(true);
        listeningNow = true;
        kwsThread = new Thread(this::runKwsLoop, "nix-wake-kws");
        kwsThread.setDaemon(true);
        kwsThread.start();
        return true;
    }

    private synchronized void stopKwsWorker() {
        workerRunning.set(false);
        listeningNow = false;
        Thread t = kwsThread;
        kwsThread = null;
        if (t != null && t != Thread.currentThread()) {
            t.interrupt();
            try {
                t.join(650L);
            } catch (InterruptedException ignored) { }
        }
        if (kwsHandle != 0L) {
            try {
                NixSherpaJni.nativeDestroyKws(kwsHandle);
            } catch (Exception ignored) { }
            kwsHandle = 0L;
        }
    }

    private AudioRecord createRecorder(int bufBytes) {
        int[] sources = new int[] {
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            MediaRecorder.AudioSource.MIC,
        };
        for (int source : sources) {
            try {
                AudioRecord rec = new AudioRecord(
                    source,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufBytes
                );
                if (rec.getState() == AudioRecord.STATE_INITIALIZED) {
                    Log.i(TAG, "AudioRecord inicializado (source=" + source + ", bufBytes=" + bufBytes + ")");
                    return rec;
                }
                rec.release();
            } catch (Exception err) {
                Log.w(TAG, "Falha ao abrir AudioRecord source=" + source + ": " + err.getMessage());
            }
        }
        return null;
    }

    private void runKwsLoop() {
        AudioRecord recorder = null;
        AcousticEchoCanceler aec = null;
        NoiseSuppressor ns = null;
        String detectedKeyword = null;
        try {
            int minBuf = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            );
            int bufBytes = Math.max(minBuf * 2, SAMPLE_RATE * 2 / 4);
            recorder = createRecorder(bufBytes);
            if (recorder == null) {
                Log.e(TAG, "Nenhum AudioRecord pôde ser inicializado");
                listeningNow = false;
                notifyControllerStatus("Microfone ocupado no momento.");
                return;
            }
            int sessionId = recorder.getAudioSessionId();
            if (AcousticEchoCanceler.isAvailable()) {
                aec = AcousticEchoCanceler.create(sessionId);
                if (aec != null) aec.setEnabled(true);
            }
            if (NoiseSuppressor.isAvailable()) {
                ns = NoiseSuppressor.create(sessionId);
                if (ns != null) ns.setEnabled(true);
            }

            short[] pcm = new short[1600]; // 100 ms @ 16 kHz
            float[] floats = new float[1600];
            recorder.startRecording();
            Log.i(TAG, "Captura de microfone KWS iniciada (16 kHz mono) — aguardando \"Oi Amber\" ou \"Ei NIX\"");

            long frameCount = 0L;
            while (workerRunning.get() && !pausedForTurn && !Thread.currentThread().isInterrupted()) {
                int read = recorder.read(pcm, 0, pcm.length);
                if (read < 0) {
                    Log.w(TAG, "AudioRecord.read retornou erro: " + read);
                    break;
                }
                if (read == 0) continue;

                double sumSq = 0.0;
                float peak = 0f;
                for (int i = 0; i < read; i++) {
                    float f = pcm[i] / 32768.0f;
                    floats[i] = f;
                    sumSq += (double) f * f;
                    float abs = Math.abs(f);
                    if (abs > peak) peak = abs;
                }
                frameCount++;
                double rms = Math.sqrt(sumSq / read);
                if (frameCount == 5L || frameCount == 20L || (frameCount % 300L) == 0L) {
                    Log.i(TAG, String.format(
                        Locale.US,
                        "Mic ativo (frames=%d, rms=%.4f, peak=%.4f)",
                        frameCount, rms, peak
                    ));
                }

                long handle = kwsHandle;
                if (handle == 0L) break;
                float[] slice = read == floats.length ? floats : java.util.Arrays.copyOf(floats, read);
                String detected = NixSherpaJni.nativeKwsAcceptAndDetect(handle, SAMPLE_RATE, slice);
                if (detected != null && !detected.trim().isEmpty()) {
                    detectedKeyword = detected.trim();
                    Log.i(TAG, "WAKE WORD DETECTADA: raw=\"" + detectedKeyword + "\" (rms=" + String.format(Locale.US, "%.4f", rms) + ")");
                    // Libera IMEDIATAMENTE o AudioRecord antes de acionar a UI / VoicePack / STT
                    pausedForTurn = true;
                    workerRunning.set(false);
                    break;
                }
            }
        } catch (SecurityException error) {
            Log.w(TAG, "Microfone bloqueado pelo sistema", error);
            notifyControllerStatus("Permita o microfone para ouvir por voz.");
        } catch (Exception error) {
            Log.w(TAG, "Erro no loop Sherpa KWS", error);
        } finally {
            listeningNow = false;
            if (ns != null) { try { ns.release(); } catch (Exception ignored) { } }
            if (aec != null) { try { aec.release(); } catch (Exception ignored) { } }
            if (recorder != null) {
                try { recorder.stop(); } catch (Exception ignored) { }
                try { recorder.release(); } catch (Exception ignored) { }
                Log.i(TAG, "AudioRecord KWS liberado");
            }
            if (detectedKeyword != null) {
                final String kw = detectedKeyword;
                mainHandler.removeCallbacks(turnRearmWatchdog);
                mainHandler.postDelayed(turnRearmWatchdog, TURN_WATCHDOG_MS);
                // Pequeno intervalo de 90 ms após release() garante zero contenção de HAL de áudio
                mainHandler.postDelayed(() -> handleWakeDetected(kw), 90L);
            }
        }
    }

    private void handleWakeDetected(String rawKeyword) {
        String lower = rawKeyword.toLowerCase(Locale.ROOT);
        String character = lower.contains("amber") ? "amber" : "nix";
        String pretty = rawKeyword.replace('_', ' ');

        Log.i(TAG, "Despachando Wake Word para interface: \"" + pretty + "\" -> " + character);
        notifyControllerStatus("Ouvindo seu comando…");

        ControllerView ctrl = activeController.get();
        boolean deliveredDirectly = false;
        if (ctrl != null && ctrl.isAttachedToWindow() && ctrl.hasWindowFocus()) {
            ctrl.emitWake(pretty, character);
            deliveredDirectly = true;
        }

        if (!deliveredDirectly) {
            synchronized (pendingWakeLock) {
                pendingWakeKeyword = pretty;
                pendingWakeCharacter = character;
                pendingWakeTimestampMs = System.currentTimeMillis();
            }
            if (ctrl != null && ctrl.isAttachedToWindow()) {
                ctrl.emitWake(pretty, character);
                clearPendingWake();
            }
            // Traz o app para primeiro plano caso esteja em background ou no DreamService (tela de descanso)
            Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (launch != null) {
                launch.addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                );
                launch.putExtra(EXTRA_WAKE_KEYWORD, pretty);
                launch.putExtra(EXTRA_WAKE_CHARACTER, character);
                try {
                    startActivity(launch);
                } catch (Exception err) {
                    Log.w(TAG, "Falha ao trazer Activity ao primeiro plano: " + err.getMessage());
                }
            }
        }
    }

    private static void clearPendingWake() {
        synchronized (pendingWakeLock) {
            pendingWakeKeyword = null;
            pendingWakeCharacter = null;
            pendingWakeTimestampMs = 0L;
        }
    }

    private static File findFileWithPrefix(File dir, String prefix, String suffix) {
        File[] files = dir.listFiles();
        if (files == null) return null;
        for (File f : files) {
            String n = f.getName().toLowerCase(Locale.ROOT);
            if (f.isFile() && n.startsWith(prefix) && n.endsWith(suffix)) return f;
        }
        return null;
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "AmberDex — Chamar por voz",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Escuta no aparelho para responder a \"Oi Amber\" e \"Ei NIX\".");
        ch.setShowBadge(false);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification(String text) {
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = launch != null
            ? PendingIntent.getActivity(
                this,
                0,
                launch,
                Build.VERSION.SDK_INT >= 23
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT
            )
            : null;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        builder.setContentTitle("AmberDex · Ouvindo por voz")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true);
        if (pi != null) builder.setContentIntent(pi);
        return builder.build();
    }

    private void updateNotification(String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && serviceRunning) {
            nm.notify(NOTIFICATION_ID, buildNotification(text));
        }
    }

    private static void notifyControllerStatus(String reason) {
        lastStatusReason = reason != null ? reason : "";
        ControllerView ctrl = activeController.get();
        if (ctrl != null) ctrl.emitStatus(lastStatusReason);
    }

    /** Registra o componente NSH `nix.WakeWordController` para controle pelo app TSX. */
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
                    ControllerView view = new ControllerView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "setProp":
                                if ("command".equals(a[0])) {
                                    view.handleCommand(a[1] instanceof String ? (String) a[1] : "");
                                }
                                return null;
                            case "destroy": view.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            default: return "NixWakeWordController";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixWakeWordControllerFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.WakeWordController", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_wake_controller_register", error);
        }
    }

    private static final class ControllerView extends View {
        private final Activity activity;
        private final Object bridge;
        private final Method emit;
        private final Handler mainHandler = new Handler(Looper.getMainLooper());
        private String lastCommand = "";
        private Intent pendingStartIntent;
        private boolean awaitingPermissionResult;
        private volatile boolean disposed;

        ControllerView(Activity activity, Object bridge) throws NoSuchMethodException {
            super(activity);
            this.activity = activity;
            this.bridge = bridge;
            this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            activeController = new WeakReference<>(this);
        }

        private boolean hasRecordAudioPermission() {
            return Build.VERSION.SDK_INT < 23
                || activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        }

        private void requestWakePermissionsIfNeeded() {
            if (Build.VERSION.SDK_INT < 23) return;
            List<String> needed = new ArrayList<>();
            if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
            if (Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
            if (!needed.isEmpty()) {
                awaitingPermissionResult = true;
                Log.i(TAG, "Solicitando permissões em runtime: " + needed);
                try {
                    activity.requestPermissions(needed.toArray(new String[0]), REQ_WAKE_PERMISSIONS);
                } catch (Exception err) {
                    awaitingPermissionResult = false;
                    Log.w(TAG, "Falha ao solicitar permissões: " + err.getMessage());
                }
            }
        }

        private void startServiceNow(Intent svc) {
            try {
                if (Build.VERSION.SDK_INT >= 26) {
                    activity.startForegroundService(svc);
                } else {
                    activity.startService(svc);
                }
            } catch (Exception err) {
                Log.e(TAG, "Erro ao iniciar NixWakeWordService: " + err.getMessage(), err);
                emitStatus("Não foi possível iniciar a escuta agora.");
            }
        }

        private void deliverPendingWakeOrLaunchIntent() {
            String kw = null;
            String ch = null;
            synchronized (pendingWakeLock) {
                if (pendingWakeKeyword != null && (System.currentTimeMillis() - pendingWakeTimestampMs) < 10_000L) {
                    kw = pendingWakeKeyword;
                    ch = pendingWakeCharacter;
                }
                pendingWakeKeyword = null;
                pendingWakeCharacter = null;
                pendingWakeTimestampMs = 0L;
            }
            Intent launchIntent = activity.getIntent();
            if (launchIntent != null) {
                if (launchIntent.getBooleanExtra(EXTRA_DOCK_MODE, false)) {
                    launchIntent.removeExtra(EXTRA_DOCK_MODE);
                    emitDockLaunch(true);
                }
                if (kw == null && launchIntent.hasExtra(EXTRA_WAKE_KEYWORD)) {
                    kw = launchIntent.getStringExtra(EXTRA_WAKE_KEYWORD);
                    ch = launchIntent.getStringExtra(EXTRA_WAKE_CHARACTER);
                    launchIntent.removeExtra(EXTRA_WAKE_KEYWORD);
                    launchIntent.removeExtra(EXTRA_WAKE_CHARACTER);
                }
            }
            if (kw != null && !kw.isEmpty()) {
                emitWake(kw, ch != null ? ch : "amber");
            }
        }

        @Override protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            post(() -> {
                emitStatus(serviceRunning ? lastStatusReason : (hasRecordAudioPermission() ? "Chamar por voz em espera." : "Permita o microfone para ouvir por voz."));
                deliverPendingWakeOrLaunchIntent();
            });
        }

        @Override public void onWindowFocusChanged(boolean hasWindowFocus) {
            super.onWindowFocusChanged(hasWindowFocus);
            if (!hasWindowFocus || disposed) return;
            if (awaitingPermissionResult) {
                awaitingPermissionResult = false;
                if (hasRecordAudioPermission()) {
                    Log.i(TAG, "Permissão RECORD_AUDIO concedida! Iniciando NixWakeWordService");
                    Intent pending = pendingStartIntent;
                    pendingStartIntent = null;
                    if (pending != null) {
                        startServiceNow(pending);
                    }
                } else {
                    Log.w(TAG, "Permissão RECORD_AUDIO negada pelo usuário");
                    pendingStartIntent = null;
                    emitStatus("Permissão do microfone necessária para chamar por voz.");
                }
            }
            deliverPendingWakeOrLaunchIntent();
        }

        void handleCommand(String raw) {
            if (disposed || raw == null || raw.isEmpty() || raw.equals(lastCommand)) return;
            lastCommand = raw;
            try {
                JSONObject req = new JSONObject(raw);
                String action = req.optString("action", "");
                if ("start".equals(action)) {
                    Intent svc = new Intent(activity, NixWakeWordService.class);
                    svc.setAction(ACTION_START);
                    svc.putExtra(KEY_ONLY_CHARGING, req.optBoolean("onlyWhileCharging", true));
                    svc.putExtra(KEY_ALLOW_BATTERY, req.optBoolean("allowOnBattery", false));
                    if (req.has("keywordsBuf")) {
                        svc.putExtra(KEY_KEYWORDS, req.optString("keywordsBuf", DEFAULT_KEYWORDS));
                    }
                    if (!hasRecordAudioPermission()) {
                        pendingStartIntent = svc;
                        emitStatus("Permita o microfone para ativar \"Oi Amber\" e \"Ei NIX\".");
                        requestWakePermissionsIfNeeded();
                        return;
                    }
                    // Se POST_NOTIFICATIONS ainda não foi solicitada no Android 13+, pede sem bloquear o microfone
                    if (Build.VERSION.SDK_INT >= 33
                        && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                        && !activity.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("notif_asked", false)) {
                        activity.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("notif_asked", true).apply();
                        try {
                            activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_WAKE_PERMISSIONS);
                        } catch (Exception ignored) { }
                    }
                    startServiceNow(svc);
                } else if ("stop".equals(action)) {
                    pendingStartIntent = null;
                    if (serviceRunning) {
                        Intent svc = new Intent(activity, NixWakeWordService.class);
                        svc.setAction(ACTION_STOP);
                        activity.startService(svc);
                    } else {
                        activity.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(KEY_ENABLED, false).apply();
                        emitStatus("Chamar por voz desativado.");
                    }
                } else if ("pause".equals(action)) {
                    pauseForTurn("js_pause");
                } else if ("resume".equals(action)) {
                    resumeAfterTurn("js_resume");
                } else if ("setCharacter".equals(action)) {
                    String ch = "nix".equals(req.optString("character", "amber")) ? "nix" : "amber";
                    activity.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_ACTIVE_CHARACTER, ch).apply();
                } else if ("requestPermission".equals(action)) {
                    requestWakePermissionsIfNeeded();
                } else if ("openAssistantSettings".equals(action)) {
                    Intent settings = new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS);
                    settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(settings);
                } else if ("openDreamSettings".equals(action)) {
                    Intent dream = new Intent(Settings.ACTION_DREAM_SETTINGS);
                    dream.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(dream);
                } else if ("status".equals(action)) {
                    emitStatus(serviceRunning ? lastStatusReason : (hasRecordAudioPermission() ? "Chamar por voz desativado." : "Permissão do microfone necessária."));
                }
            } catch (Exception error) {
                Log.w(TAG, "Erro no comando NixWakeWordController", error);
            }
        }

        void emitStatus(String reason) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("running", serviceRunning);
                payload.put("listening", listeningNow && !pausedForTurn);
                payload.put("micPermissionGranted", hasRecordAudioPermission());
                payload.put("reason", reason != null ? reason : "");
                try {
                    emit.invoke(bridge, "status", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void emitWake(String keyword, String character) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("keyword", keyword);
                payload.put("character", character);
                payload.put("timestampMs", (double) System.currentTimeMillis());
                try {
                    emit.invoke(bridge, "wake", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void emitDockLaunch(boolean dockMode) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("dockMode", dockMode);
                try {
                    emit.invoke(bridge, "dock", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void dispose() {
            disposed = true;
            if (activeController.get() == this) activeController.clear();
        }
    }
}
