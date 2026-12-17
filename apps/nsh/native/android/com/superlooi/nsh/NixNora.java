package com.superlooi.nsh;

import android.app.Activity;
import android.app.Fragment;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Motor local residente e modular do NIX.AI para Android ARM64 (Snapdragon 8 Gen 2 / SM-S918B).
 *
 * Recursos:
 * - Executa `libnix_server.so` (`llama-server` do llama.cpp b13045) em loopback 127.0.0.1
 *   autenticado com token aleatório por sessão, mantendo o modelo residente na memória/NPU.
 * - Prioriza a NPU Qualcomm Hexagon (`HTP0` v73) mantendo a GPU Adreno 740 livre para animações,
 *   com fallback automático e transparente para CPU ARM64 (`i8mm`) caso `HTP0` não esteja disponível.
 * - Suporta múltiplos modelos `.gguf` intercambiáveis sem perder identidade, personalidade ou memórias,
 *   pois o `systemPrompt` e o histórico vêm do NIX Core (camada JS/TS).
 */
public final class NixNora extends View {
    private static final String TAG = "NixLocalEngine";
    private static final String SERVER_BIN = "libnix_server.so";
    private static final String PREFERRED_MODEL = "Qwen3-4B-Instruct-2507-Q4_0.gguf";
    private static final String LEGACY_MODEL = "Qwen3-0.6B-Q8_0.gguf";
    private static final String PREFS_NAME = "nix_local_ai_engine";
    private static final String KEY_MODEL = "selected_model";
    private static final String KEY_BACKEND = "selected_backend";
    private static final String KEY_LAST_PID = "last_server_pid";
    private static final int DEFAULT_CTX = 2048;
    private static final int DEFAULT_THREADS = 4;
    private static final int HEALTH_TIMEOUT_MS = 60_000;
    private static final long NO_HOST_THRESHOLD_BYTES = 2_500_000_000L;

    private final Activity activity;
    private final Object bridge;
    private final Method emit;
    private final File nativeLibDir;
    private final File serverBin;
    private final File internalModelsDir;
    private final File externalModelsDir;
    private final SharedPreferences prefs;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Object serverLock = new Object();

    private volatile boolean closed;
    private Request activeRequest;

    // Estado do processo residente llama-server
    private Process serverProcess;
    private int serverPid = -1;
    private int serverPort = -1;
    private String serverToken;
    private String loadedModelName;
    private String loadedModelPath;
    private int loadedContextLimit = DEFAULT_CTX;
    private int loadedNgl = -1;
    private boolean noHostActive;
    private boolean flashAttentionActive;
    private String loadedKvCacheType;
    private String loadedLoadMode;
    private String loadedStorageKind;
    private boolean visionActive;
    private String loadedMmprojName;
    private String loadedVisionDevice;
    private boolean migratingF2fs;
    private long lastSwapMs = -1L;
    private String activeBackendId;     // "npu-hexagon-qnn" | "cpu-arm64" | "gpu-opencl-adreno"
    private String activeBackendLabel;  // "HTP0" | "CPU" | "GPUOpenCL"
    private String fallbackReason;
    private volatile boolean htpIncompatibleLatched;
    private boolean switchingModel;
    private String switchingTargetModel;
    private String lastSwitchError;
    private String previousModelName;
    private int previousContextLimit = DEFAULT_CTX;
    private final StringBuilder lastStderr = new StringBuilder();

    static void registerComponent(Activity activity) {
        FrameLayout root = activity.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!"com.longbridge.nsh.NshView".equals(host.getClass().getName())) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (p, method, args) -> {
                switch (method.getName()) {
                    case "create":
                        NixNora nora = new NixNora(activity, args[0]);
                        return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (c, m, a) -> {
                            switch (m.getName()) {
                                case "view": return nora;
                                case "setProp":
                                    if ("request".equals(a[0]) && a[1] instanceof String) nora.handleRequest((String) a[1]);
                                    return null;
                                case "destroy": nora.close(); return null;
                                case "hashCode": return System.identityHashCode(c);
                                case "equals": return c == a[0];
                                default: return "NixNora";
                            }
                        });
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    default: return "NixNoraFactory";
                }
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.Nora", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_nora_register", error);
        }
    }

    private NixNora(Activity activity, Object bridge) throws NoSuchMethodException {
        super(activity);
        this.activity = activity;
        this.bridge = bridge;
        this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
        this.nativeLibDir = new File(activity.getApplicationInfo().nativeLibraryDir);
        this.serverBin = new File(nativeLibDir, SERVER_BIN);
        this.internalModelsDir = new File(activity.getFilesDir(), "models");
        this.externalModelsDir = activity.getExternalFilesDir("models");
        this.prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!internalModelsDir.exists()) internalModelsDir.mkdirs();
        if (externalModelsDir != null && !externalModelsDir.exists()) externalModelsDir.mkdirs();
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        cleanupOrphanServerIfAny();
    }

    /** Limpa eventual processo órfão `libnix_server.so` deixado por queda abrupta anterior do app (mesmo UID, sem root). */
    private void cleanupOrphanServerIfAny() {
        int stalePid = prefs.getInt(KEY_LAST_PID, -1);
        if (stalePid <= 0 || stalePid == android.os.Process.myPid()) return;
        File cmdline = new File("/proc/" + stalePid + "/cmdline");
        if (!cmdline.isFile()) {
            prefs.edit().remove(KEY_LAST_PID).apply();
            return;
        }
        try {
            byte[] raw = Files.readAllBytes(cmdline.toPath());
            String cmd = new String(raw, StandardCharsets.UTF_8);
            if (cmd.contains(SERVER_BIN) || cmd.contains("libnix_tensor.so")) {
                Log.w(TAG, "Encerrando libnix_server.so órfão de sessão anterior (pid=" + stalePid + ")");
                android.os.Process.killProcess(stalePid);
            }
        } catch (IOException | RuntimeException ignored) { }
        prefs.edit().remove(KEY_LAST_PID).apply();
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        post(() -> {
            if (closed || !isAttachedToWindow()) return;
            boolean enabled = serverBin.canExecute();
            Map<String, Object> avail = new HashMap<>();
            avail.put("enabled", enabled);
            avail.put("residentSupported", true);
            File selected = resolveTargetModel(null);
            avail.put("activeModel", selected != null ? selected.getName() : null);
            avail.put("preferredBackend", prefs.getString(KEY_BACKEND, "auto"));
            avail.put("availableModels", listModelNames());
            send("available", avail);
            emitStatus();
        });
    }

    private void send(String event, Object value) {
        try {
            emit.invoke(bridge, event, value);
        } catch (ReflectiveOperationException error) {
            Log.e(TAG, "nix_nora_emit_" + event, error);
        }
    }

    private void emitStatus() {
        Map<String, Object> st = new HashMap<>();
        boolean alive;
        String mName;
        int pid;
        int ctx;
        int ngl;
        boolean noHost;
        boolean fa;
        String kvType;
        String lMode;
        String sKind;
        boolean vActive;
        String mmName;
        String vDev;
        boolean migrating;
        String bId;
        String bLabel;
        String fb;
        long swap;
        boolean switching;
        String switchingTarget;
        String err;
        String prevModel;
        synchronized (serverLock) {
            alive = serverProcess != null && serverProcess.isAlive();
            mName = alive ? loadedModelName : null;
            pid = alive ? serverPid : -1;
            ctx = alive ? loadedContextLimit : 0;
            ngl = alive ? loadedNgl : -1;
            noHost = alive && noHostActive;
            fa = alive && flashAttentionActive;
            kvType = alive ? loadedKvCacheType : null;
            lMode = alive ? loadedLoadMode : null;
            sKind = alive ? loadedStorageKind : null;
            vActive = alive && visionActive;
            mmName = alive ? loadedMmprojName : null;
            vDev = alive ? loadedVisionDevice : null;
            migrating = migratingF2fs;
            bId = alive ? activeBackendId : null;
            bLabel = alive ? activeBackendLabel : null;
            fb = fallbackReason;
            swap = lastSwapMs;
            switching = switchingModel;
            switchingTarget = switchingTargetModel;
            err = lastSwitchError;
            prevModel = previousModelName;
        }
        File configured = resolveTargetModel(null);
        List<String> visionReadyModels = listVisionCapableModels();
        boolean visionSup = (mName != null && visionReadyModels.contains(mName)) || vActive;
        if (mmName == null && mName != null) {
            File paired = discoverMmprojFor(discoverModels().get(mName));
            if (paired != null) mmName = paired.getName();
        }
        st.put("resident", alive);
        st.put("activeModel", mName);
        st.put("configuredModel", configured != null ? configured.getName() : null);
        st.put("activeBackend", bId);
        st.put("activeBackendLabel", bLabel);
        st.put("preferredBackend", prefs.getString(KEY_BACKEND, "auto"));
        st.put("availableModels", listModelNames());
        st.put("fallbackReason", fb);
        st.put("switching", switching);
        st.put("switchingTarget", switchingTarget);
        st.put("lastError", err);
        st.put("previousModel", prevModel);
        st.put("noHostActive", noHost);
        st.put("flashAttention", fa);
        st.put("kvCacheType", kvType);
        st.put("loadMode", lMode);
        st.put("storageKind", sKind);
        st.put("visionSupported", visionSup);
        st.put("visionActive", vActive);
        st.put("mmprojFile", mmName);
        st.put("visionDevice", vDev);
        st.put("visionAvailableModels", visionReadyModels);
        st.put("internalModelsCount", countGgufFiles(internalModelsDir, false));
        st.put("externalModelsCount", countGgufFiles(externalModelsDir, false));
        st.put("migratingF2fs", migrating);
        if (ngl >= 0) st.put("offloadLayers", ngl); else st.put("offloadLayers", null);
        if (pid > 0) st.put("serverPid", pid); else st.put("serverPid", null);
        if (ctx > 0) st.put("contextLimit", ctx); else st.put("contextLimit", null);
        if (swap >= 0) st.put("lastSwapMs", (double) swap);
        st.put("modelsDir", externalModelsDir != null ? externalModelsDir.getAbsolutePath() : internalModelsDir.getAbsolutePath());
        activity.runOnUiThread(() -> {
            if (!closed) send("status", st);
        });
    }

    private void handleRequest(String data) {
        if (closed || data.isEmpty()) return;
        try {
            JSONObject packet = new JSONObject(data);

            // Cancelamento de inferência em andamento sem derrubar o servidor residente
            if (activeRequest != null && packet.has("cancel")) {
                if (packet.optLong("cancel") == activeRequest.id
                    && !(activeRequest.selectingModel && packet.optBoolean("background"))) {
                    Request req = activeRequest;
                    req.cancel();
                    finish(req, null, "Resposta local do NIX cancelada.", null);
                }
                return;
            }

            // Ações de controle (trocar modelo, trocar backend, importar GGUF, warmup, status)
            String action = packet.optString("action", "");
            if (!action.isEmpty()) {
                handleControlAction(action, packet);
                return;
            }

            if (activeRequest != null) return;
            long id = packet.optLong("id");
            if (id <= 0 || !serverBin.canExecute()) return;

            Request req = new Request(id, packet);
            activeRequest = req;

            File targetModel = resolveTargetModel(packet.optString("model", null));
            if (targetModel != null && targetModel.isFile() && targetModel.length() > 1024 * 1024) {
                runInference(req, targetModel, null);
                return;
            }

            // Nenhum arquivo GGUF encontrado: abre o seletor Android para importar um modelo
            req.selectingModel = true;
            openModelPicker(uri -> {
                if (activeRequest != req) return;
                req.selectingModel = false;
                if (uri == null) {
                    finish(req, null, "Selecione um modelo .gguf (ex.: " + PREFERRED_MODEL + ") para usar a IA local.", null);
                } else {
                    runInference(req, null, uri);
                }
            }, () -> finish(req, null, "Não foi possível abrir o seletor de modelos GGUF.", null));
        } catch (org.json.JSONException ignored) { }
    }

    private void handleControlAction(String action, JSONObject packet) {
        switch (action) {
            case "status":
                emitStatus();
                break;
            case "switchModel": {
                String modelName = packet.optString("model", "").trim();
                String backend = packet.optString("backend", "").trim();
                int requestedCtx = packet.optInt("contextLimit", DEFAULT_CTX);
                int safeCtx = Math.max(1024, Math.min(4096, requestedCtx));
                if (!backend.isEmpty()) {
                    prefs.edit().putString(KEY_BACKEND, backend).apply();
                }
                worker.execute(() -> performModelSwitch(modelName, backend, safeCtx));
                break;
            }
            case "rollbackPrevious": {
                worker.execute(() -> {
                    String prev;
                    int prevCtx;
                    synchronized (serverLock) {
                        prev = previousModelName;
                        prevCtx = previousContextLimit > 0 ? previousContextLimit : DEFAULT_CTX;
                    }
                    if (prev != null && !prev.isEmpty()) {
                        performModelSwitch(prev, prefs.getString(KEY_BACKEND, "auto"), prevCtx);
                    } else {
                        synchronized (serverLock) {
                            lastSwitchError = "Nenhum modelo anterior disponível para restauração.";
                        }
                        emitStatus();
                    }
                });
                break;
            }
            case "warmup": {
                String modelName = packet.optString("model", "").trim();
                int reqCtx = Math.max(1024, Math.min(4096, packet.optInt("contextLimit", DEFAULT_CTX)));
                worker.execute(() -> performModelSwitch(modelName, prefs.getString(KEY_BACKEND, "auto"), reqCtx));
                break;
            }
            case "importModel": {
                openDocumentPicker("*/*", uri -> {
                    if (uri == null) return;
                    worker.execute(() -> {
                        try {
                            File imported = importModelFromUri(null, uri);
                            if (isAuxiliaryGguf(imported.getName())) {
                                // Projetor visual mmproj importado em F2FS interno: recarrega modelo atual se compatível
                                String current = loadedModelName;
                                if (current != null && discoverMmprojFor(discoverModels().get(current)) != null) {
                                    performModelSwitch(current, prefs.getString(KEY_BACKEND, "auto"),
                                        loadedContextLimit > 0 ? loadedContextLimit : DEFAULT_CTX);
                                } else {
                                    emitStatus();
                                }
                            } else {
                                performModelSwitch(imported.getName(), prefs.getString(KEY_BACKEND, "auto"), DEFAULT_CTX);
                            }
                        } catch (Exception err) {
                            Log.e(TAG, "import_model_fail", err);
                            synchronized (serverLock) {
                                lastSwitchError = "Falha ao importar GGUF: " + err.getMessage();
                            }
                            emitStatus();
                        }
                    });
                }, () -> { });
                break;
            }
            case "pickVisionImage": {
                openDocumentPicker("image/*", uri -> {
                    if (uri == null) return;
                    worker.execute(() -> handlePickedVisionImage(uri, "vision"));
                }, () -> {
                    Map<String, Object> errMap = new HashMap<>();
                    errMap.put("error", "Não foi possível abrir a galeria de imagens.");
                    send("visionImage", errMap);
                });
                break;
            }
            case "pickFeedbackScreenshot": {
                openDocumentPicker("image/*", uri -> {
                    if (uri == null) return;
                    worker.execute(() -> handlePickedVisionImage(uri, "feedback"));
                }, () -> {
                    Map<String, Object> errMap = new HashMap<>();
                    errMap.put("purpose", "feedback");
                    errMap.put("error", "Não foi possível abrir o seletor de imagens.");
                    send("visionImage", errMap);
                });
                break;
            }
            case "shareText": {
                String title = packet.optString("title", "Relato NIX.AI");
                String text = packet.optString("text", "");
                activity.runOnUiThread(() -> {
                    try {
                        Intent sendIntent = new Intent(Intent.ACTION_SEND);
                        sendIntent.setType("text/plain");
                        sendIntent.putExtra(Intent.EXTRA_SUBJECT, title);
                        sendIntent.putExtra(Intent.EXTRA_TEXT, text);
                        Intent chooser = Intent.createChooser(sendIntent, title);
                        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        activity.startActivity(chooser);
                    } catch (RuntimeException err) {
                        Log.w(TAG, "share_text_fail", err);
                    }
                });
                break;
            }
            case "migrateToF2fs": {
                worker.execute(this::migrateExternalModelsToInternalF2fs);
                break;
            }
            default:
                break;
        }
    }

    private void openModelPicker(java.util.function.Consumer<Uri> onPick, Runnable onError) {
        openDocumentPicker("*/*", onPick, onError);
    }

    private void openDocumentPicker(String mimeType, java.util.function.Consumer<Uri> onPick, Runnable onError) {
        ModelPicker picker = new ModelPicker();
        picker.onPick = onPick;
        picker.mimeType = mimeType;
        try {
            activity.getFragmentManager().beginTransaction().add(picker, "nix-local-doc-picker").commitNow();
            picker.open();
        } catch (RuntimeException failure) {
            picker.dismiss();
            onError.run();
        }
    }

    private static boolean isAuxiliaryGguf(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.ROOT);
        return lower.startsWith("mmproj") || lower.startsWith("mtp-") || lower.startsWith("dflash-");
    }

    private int countGgufFiles(File dir, boolean includeAux) {
        if (dir == null || !dir.isDirectory()) return 0;
        File[] files = dir.listFiles();
        if (files == null) return 0;
        int count = 0;
        for (File f : files) {
            if (!f.isFile()) continue;
            String n = f.getName();
            if (!n.toLowerCase(Locale.ROOT).endsWith(".gguf") || f.length() <= 1024 * 1024) continue;
            if (!includeAux && isAuxiliaryGguf(n)) continue;
            count++;
        }
        return count;
    }

    /** Descobre arquivo mmproj compatível (priorizando F2FS interno) para ativação de visão offline via libmtmd.so. */
    private File discoverMmprojFor(File modelFile) {
        if (modelFile == null) return null;
        String mLower = modelFile.getName().toLowerCase(Locale.ROOT);
        String familyKey = null;
        if (mLower.contains("gemma-4-e4b") || mLower.contains("gemma4")) familyKey = "gemma-4-e4b";
        else if (mLower.contains("qwen3") && mLower.contains("vl")) familyKey = "qwen3";
        else if (mLower.contains("qwen2.5") && mLower.contains("vl")) familyKey = "qwen2.5";
        else if (mLower.contains("smolvlm")) familyKey = "smolvlm";
        if (familyKey == null) return null;

        File[] dirs = new File[]{internalModelsDir, externalModelsDir};
        for (File dir : dirs) {
            if (dir == null || !dir.isDirectory()) continue;
            File[] files = dir.listFiles();
            if (files == null) continue;
            File fallback = null;
            for (File f : files) {
                if (!f.isFile() || f.length() <= 1024 * 1024) continue;
                String n = f.getName().toLowerCase(Locale.ROOT);
                if (!n.endsWith(".gguf") || !n.startsWith("mmproj")) continue;
                if (n.contains(familyKey) || (familyKey.equals("gemma-4-e4b") && n.contains("gemma4"))) {
                    if (n.contains("q8_0")) return f;
                    fallback = f;
                }
            }
            if (fallback != null) return fallback;
        }
        return null;
    }

    private List<String> listVisionCapableModels() {
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, File> entry : discoverModels().entrySet()) {
            if (discoverMmprojFor(entry.getValue()) != null) {
                out.add(entry.getKey());
            }
        }
        return out;
    }

    private void handlePickedVisionImage(Uri uri, String purpose) {
        try {
            Bitmap original;
            try (InputStream in = activity.getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IOException("Não foi possível abrir a imagem selecionada.");
                original = BitmapFactory.decodeStream(in);
            }
            if (original == null) throw new IOException("Formato de imagem inválido ou corrompido.");

            int w = original.getWidth();
            int h = original.getHeight();
            int maxDim = "feedback".equals(purpose) ? 512 : 768;
            Bitmap scaled = original;
            if (w > maxDim || h > maxDim) {
                float ratio = Math.min((float) maxDim / w, (float) maxDim / h);
                scaled = Bitmap.createScaledBitmap(original, Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)), true);
                if (scaled != original) original.recycle();
            }

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 82, baos);
            scaled.recycle();
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            String label = queryDisplayName(uri);
            Map<String, Object> out = new HashMap<>();
            out.put("purpose", purpose);
            out.put("dataUrl", "data:image/jpeg;base64," + b64);
            out.put("label", label != null && !label.isEmpty() ? label : "Imagem da galeria");
            activity.runOnUiThread(() -> {
                if (!closed) send("visionImage", out);
            });
        } catch (Exception err) {
            Log.e(TAG, "pick_vision_image_fail", err);
            Map<String, Object> errMap = new HashMap<>();
            errMap.put("purpose", purpose);
            errMap.put("error", "Falha ao processar imagem local: " + err.getMessage());
            activity.runOnUiThread(() -> {
                if (!closed) send("visionImage", errMap);
            });
        }
    }

    private void migrateExternalModelsToInternalF2fs() {
        if (externalModelsDir == null || !externalModelsDir.isDirectory()) return;
        synchronized (serverLock) {
            migratingF2fs = true;
            lastSwitchError = null;
        }
        emitStatus();
        try {
            if (!internalModelsDir.exists()) internalModelsDir.mkdirs();
            File[] files = externalModelsDir.listFiles();
            int moved = 0;
            if (files != null) {
                byte[] buf = new byte[512 * 1024];
                for (File src : files) {
                    if (!src.isFile() || !src.getName().toLowerCase(Locale.ROOT).endsWith(".gguf")) continue;
                    File dst = new File(internalModelsDir, src.getName());
                    if (dst.isFile() && dst.length() == src.length()) {
                        src.delete();
                        moved++;
                        continue;
                    }
                    File tmp = new File(internalModelsDir, src.getName() + ".f2fs.part");
                    try (InputStream in = Files.newInputStream(src.toPath());
                         OutputStream out = Files.newOutputStream(tmp.toPath())) {
                        int n;
                        while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                    }
                    if (tmp.length() == src.length()) {
                        Files.move(tmp.toPath(), dst.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                        src.delete();
                        moved++;
                    } else {
                        tmp.delete();
                    }
                }
            }
            Log.i(TAG, "Migração F2FS concluída: " + moved + " arquivo(s) GGUF.");
        } catch (Exception err) {
            Log.e(TAG, "migrate_f2fs_fail", err);
            synchronized (serverLock) {
                lastSwitchError = "Falha na migração F2FS: " + err.getMessage();
            }
        } finally {
            synchronized (serverLock) {
                migratingF2fs = false;
            }
            emitStatus();
        }
    }

    private void runInference(Request req, File existingModel, Uri importUri) {
        worker.execute(() -> {
            String stage = importUri != null ? "importação" : "inicialização";
            long startWallMs = SystemClock.elapsedRealtime();
            try {
                File modelFile = existingModel;
                if (importUri != null) {
                    modelFile = importModelFromUri(req, importUri);
                    prefs.edit().putString(KEY_MODEL, modelFile.getName()).apply();
                }
                if (req.cancelled) throw new InterruptedException();

                String preferredBackend = req.packet.optString("backend", prefs.getString(KEY_BACKEND, "auto"));
                int reqCtx = Math.max(1024, Math.min(4096, req.packet.optInt("contextLimit", DEFAULT_CTX)));
                long swapMs = ensureServerReady(modelFile, preferredBackend, reqCtx);
                emitStatus();

                stage = "inferência";
                InferenceResult res;
                try {
                    res = callChatCompletion(req);
                } catch (IOException ioErr) {
                    boolean dead;
                    synchronized (serverLock) {
                        dead = serverProcess == null || !serverProcess.isAlive();
                    }
                    if (!req.cancelled && dead) {
                        Log.w(TAG, "Servidor local encerrou inesperadamente; tentando recuperação automática única.");
                        stage = "recuperação";
                        stopServer();
                        ensureServerReady(modelFile, preferredBackend, reqCtx);
                        emitStatus();
                        stage = "inferência";
                        res = callChatCompletion(req);
                    } else {
                        throw ioErr;
                    }
                }
                res.latencyMs = SystemClock.elapsedRealtime() - startWallMs;
                if (swapMs >= 0) res.swapMs = swapMs;
                final InferenceResult finalRes = res;
                activity.runOnUiThread(() -> finish(req, finalRes.answer, null, finalRes));
            } catch (InterruptedException ignored) {
                activity.runOnUiThread(() -> finish(req, null, "Resposta local do NIX cancelada.", null));
            } catch (Exception failure) {
                Log.e(TAG, "nix_local_" + stage, failure);
                String detail = failure.getMessage() != null ? failure.getMessage() : "Falha na operação local.";
                String message = "NIX Local · " + stage + " · " + detail;
                activity.runOnUiThread(() -> finish(req, null, message, null));
            }
        });
    }

    private Map<String, File> discoverModels() {
        Map<String, File> found = new LinkedHashMap<>();
        List<File> candidates = new ArrayList<>();
        // Prioriza armazenamento interno F2FS (internalModelsDir, ~1,6 GiB/s) antes do externo FUSE (~1,3 GiB/s)
        File[] dirs = new File[]{internalModelsDir, externalModelsDir};
        for (File dir : dirs) {
            if (dir == null || !dir.isDirectory()) continue;
            File[] files = dir.listFiles();
            if (files == null) continue;
            List<File> dirFiles = new ArrayList<>();
            for (File f : files) {
                if (f.isFile() && f.getName().toLowerCase(Locale.ROOT).endsWith(".gguf")
                    && !isAuxiliaryGguf(f.getName()) && f.length() > 1024 * 1024) {
                    dirFiles.add(f);
                }
            }
            dirFiles.sort(Comparator.comparing(File::getName));
            for (File f : dirFiles) {
                if (!found.containsKey(f.getName())) {
                    found.put(f.getName(), f);
                }
            }
        }
        File legacy = new File(activity.getFilesDir(), LEGACY_MODEL);
        if (legacy.isFile() && legacy.length() > 1024 * 1024 && !found.containsKey(legacy.getName())) {
            found.put(legacy.getName(), legacy);
        }
        return found;
    }

    private List<String> listModelNames() {
        return new ArrayList<>(discoverModels().keySet());
    }

    private File resolveTargetModel(String explicitName) {
        Map<String, File> models = discoverModels();
        if (models.isEmpty()) return null;
        if (explicitName != null && !explicitName.isEmpty() && models.containsKey(explicitName)) {
            return models.get(explicitName);
        }
        String saved = prefs.getString(KEY_MODEL, null);
        if (saved != null && models.containsKey(saved)) {
            return models.get(saved);
        }
        if (models.containsKey(PREFERRED_MODEL)) {
            return models.get(PREFERRED_MODEL);
        }
        return models.values().iterator().next();
    }

    private File importModelFromUri(Request req, Uri source) throws Exception {
        String name = queryDisplayName(source);
        if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".gguf")) {
            name = "nix-imported-" + System.currentTimeMillis() + ".gguf";
        }
        name = name.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!internalModelsDir.exists()) internalModelsDir.mkdirs();
        File target = new File(internalModelsDir, name);
        File pending = File.createTempFile("nix-gguf-", ".part", internalModelsDir);
        try (InputStream input = activity.getContentResolver().openInputStream(source);
             FileOutputStream output = new FileOutputStream(pending)) {
            if (input == null) throw new IOException("Não consegui abrir o arquivo GGUF selecionado.");
            byte[] buffer = new byte[256 * 1024];
            long total = 0;
            for (int count; (count = input.read(buffer)) != -1;) {
                if (req != null && req.cancelled) throw new InterruptedException();
                output.write(buffer, 0, count);
                total += count;
            }
            if (total < 1024 * 1024) throw new IOException("Arquivo GGUF muito pequeno ou inválido.");
            Files.move(pending.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            return target;
        } finally {
            pending.delete();
        }
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor cursor = activity.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                return cursor.getString(0);
            }
        } catch (RuntimeException ignored) { }
        return null;
    }

    // A presença de uma NPU genérica não autoriza o uso do driver Hexagon v73.
    static boolean supportsHtp(Context context) {
        File libs = new File(context.getApplicationInfo().nativeLibraryDir);
        String soc = (Build.VERSION.SDK_INT >= 31 ? Build.SOC_MODEL : "") + " " + Build.BOARD + " " + Build.MODEL;
        String id = soc.toLowerCase(Locale.ROOT);
        return (id.contains("sm8550") || id.contains("kalama") || id.contains("sm-s918"))
            && new File("/vendor/lib64/libcdsprpc.so").isFile()
            && new File(libs, "libnix_tensor.so").canExecute()
            && new File(libs, "libggmq-hexagon.so").isFile()
            && new File(libs, "libggml-htp-v73.so").isFile();
    }

    private boolean canTryHexagon() {
        // O pacote .universal inclui os dois motores. Falhas ficam memorizadas nesta sessão.
        return !htpIncompatibleLatched && supportsHtp(activity);
    }

    private long ensureServerReady(File modelFile, String preferredBackend) throws Exception {
        return ensureServerReady(modelFile, preferredBackend, DEFAULT_CTX);
    }

    private static final class ModelProfile {
        final String id;
        final int[] htpNglLadder;
        final boolean useNoHost;
        final boolean flashAttention;
        final String htpKvK;
        final String htpKvV;
        final String cpuKvK;
        final String cpuKvV;

        ModelProfile(String id, int[] htpNglLadder, boolean useNoHost, boolean flashAttention,
                     String htpKvK, String htpKvV, String cpuKvK, String cpuKvV) {
            this.id = id;
            this.htpNglLadder = htpNglLadder;
            this.useNoHost = useNoHost;
            this.flashAttention = flashAttention;
            this.htpKvK = htpKvK;
            this.htpKvV = htpKvV;
            this.cpuKvK = cpuKvK;
            this.cpuKvV = cpuKvV;
        }
    }

    /**
     * Resolve perfil empírico por modelo respeitando o teto de ~3,3 GiB do IOVA 32 bits do Hexagon HTP v73.
     * Nota validada em silício real: em HTP0, `-ctk q8_0` dispara `dspqueue_read 0x2e` em Qwen3;
     * por isso HTP0 usa K em `f16` (com V `q8_0` no Gemma 4 E4B) e CPU usa `q8_0/q8_0` completo.
     */
    private static ModelProfile resolveModelProfile(File modelFile) {
        String lower = modelFile.getName().toLowerCase(Locale.ROOT);
        long bytes = modelFile.length();
        if (lower.contains("0.6b") || lower.contains("0.5b") || lower.contains("1.5b") || lower.contains("1.7b")) {
            return new ModelProfile("qwen3-tiny", new int[]{99}, false, true, "f16", "f16", "q8_0", "q8_0");
        }
        if (lower.contains("gemma-4-e4b") || lower.contains("gemma4")) {
            return new ModelProfile("gemma4-e4b", new int[]{99, 32, 24}, true, true, "f16", "q8_0", "q8_0", "q8_0");
        }
        if (lower.contains("qwen3-8b") || lower.contains("qwen_qwen3-8b") || lower.contains("8b")) {
            return new ModelProfile("qwen3-8b-hybrid", new int[]{28, 24, 18}, true, true, "f16", "f16", "q8_0", "q8_0");
        }
        if (lower.contains("qwen3-4b") || lower.contains("4b")) {
            return new ModelProfile("qwen3-4b", new int[]{99, 28, 20}, false, true, "f16", "f16", "q8_0", "q8_0");
        }
        boolean large = bytes > NO_HOST_THRESHOLD_BYTES;
        return new ModelProfile(
            large ? "generic-large" : "generic-std",
            large ? new int[]{99, 28, 24, 16} : new int[]{99, 24},
            large,
            true,
            "f16",
            "f16",
            "q8_0",
            "q8_0"
        );
    }

    private long ensureServerReady(File modelFile, String preferredBackend, int contextLimit) throws Exception {
        synchronized (serverLock) {
            if (serverProcess != null && serverProcess.isAlive()
                && modelFile.getAbsolutePath().equals(loadedModelPath)
                && loadedContextLimit == contextLimit) {
                if ("auto".equalsIgnoreCase(preferredBackend)
                    || preferredBackend.equalsIgnoreCase(activeBackendLabel)) {
                    return 0L;
                }
            }
            long swapStart = SystemClock.elapsedRealtime();
            stopServerLocked();

            ModelProfile profile = resolveModelProfile(modelFile);
            boolean wantHexagon = ("auto".equalsIgnoreCase(preferredBackend) || "HTP0".equalsIgnoreCase(preferredBackend))
                && canTryHexagon();
            boolean wantOpenCl = "GPUOpenCL".equalsIgnoreCase(preferredBackend)
                && canTryHexagon() && new File(nativeLibDir, "libggmq-opencl.so").isFile();
            Log.i(TAG, "ensureServerReady model=" + modelFile.getName() + " profile=" + profile.id
                + " pref=" + preferredBackend + " wantHexagon=" + wantHexagon + " ctx=" + contextLimit);

            // Fallback progressivo de offload na NPU Hexagon HTP0 (ex.: 99 -> 28 -> 24 -> 18) antes de cair para CPU
            if (wantHexagon) {
                String lastErr = null;
                for (int i = 0; i < profile.htpNglLadder.length; i++) {
                    int ngl = profile.htpNglLadder[i];
                    boolean useNoHost = profile.useNoHost || modelFile.length() > NO_HOST_THRESHOLD_BYTES;
                    String bId = ngl >= 99 ? "npu-hexagon-qnn" : "hybrid-npu-cpu";
                    String bLabel = ngl >= 99 ? "HTP0" : ("HTP0(" + ngl + "L)");
                    try {
                        startServerLocked(modelFile, "HTP0", ngl, bId, bLabel, contextLimit,
                            useNoHost, profile.flashAttention, profile.htpKvK, profile.htpKvV, "mmap");
                        fallbackReason = (i > 0)
                            ? ("IOVA HTP0 ajustado automaticamente para offload parcial (ngl=" + ngl + ").")
                            : null;
                        lastSwapMs = SystemClock.elapsedRealtime() - swapStart;
                        return lastSwapMs;
                    } catch (Exception htpFailure) {
                        lastErr = htpFailure.getMessage();
                        Log.w(TAG, "HTP0 ngl=" + ngl + " falhou (" + lastErr + "); tentando próximo degrau de offload.");
                        stopServerLocked();
                    }
                }
                htpIncompatibleLatched = true;
                fallbackReason = "HTP0 indisponível após fallback progressivo (" + lastErr + "); usando CPU ARM64.";
                Log.w(TAG, fallbackReason);
            } else if (wantOpenCl) {
                try {
                    startServerLocked(modelFile, "GPUOpenCL", 99, "gpu-opencl-adreno", "GPUOpenCL", contextLimit,
                        false, false, "f16", "f16", "mmap");
                    fallbackReason = null;
                    lastSwapMs = SystemClock.elapsedRealtime() - swapStart;
                    return lastSwapMs;
                } catch (Exception oclFailure) {
                    fallbackReason = "GPUOpenCL falhou (" + oclFailure.getMessage() + "); usando CPU ARM64.";
                    Log.w(TAG, fallbackReason);
                    stopServerLocked();
                }
            }

            // Fallback garantido: CPU ARM64 multi-ISA
            try {
                startServerLocked(modelFile, "none", 0, "cpu-arm64", "CPU", contextLimit,
                    false, profile.flashAttention, profile.cpuKvK, profile.cpuKvV, "mmap");
            } catch (Exception cpuQuantFailure) {
                Log.w(TAG, "CPU com KV quantizado falhou (" + cpuQuantFailure.getMessage() + "); tentando f16 padrão.");
                stopServerLocked();
                startServerLocked(modelFile, "none", 0, "cpu-arm64", "CPU", contextLimit,
                    false, false, "f16", "f16", "mmap");
            }
            lastSwapMs = SystemClock.elapsedRealtime() - swapStart;
            return lastSwapMs;
        }
    }

    private void startServerLocked(File modelFile, String devArg, int ngl, String backendId, String backendLabel,
                                   int contextLimit, boolean useNoHost, boolean flashAttention,
                                   String kvK, String kvV, String loadMode) throws Exception {
        int port = allocateFreeLoopbackPort();
        String token = randomHexToken(16);
        lastStderr.setLength(0);

        List<String> cmd = new ArrayList<>();
        File executable = "none".equals(devArg) ? serverBin : new File(nativeLibDir, "libnix_tensor.so");
        cmd.add(executable.getAbsolutePath());
        cmd.add("-m"); cmd.add(modelFile.getAbsolutePath());
        cmd.add("--host"); cmd.add("127.0.0.1");
        cmd.add("--port"); cmd.add(String.valueOf(port));
        cmd.add("--api-key"); cmd.add(token);
        cmd.add("-dev"); cmd.add(devArg);
        cmd.add("-ngl"); cmd.add(String.valueOf(ngl));
        cmd.add("-t"); cmd.add(String.valueOf(DEFAULT_THREADS));
        cmd.add("-c"); cmd.add(String.valueOf(contextLimit));
        cmd.add("-lm"); cmd.add(loadMode);
        if (flashAttention) {
            cmd.add("-fa"); cmd.add("on");
        }
        if (kvK != null && !"f16".equals(kvK)) {
            cmd.add("-ctk"); cmd.add(kvK);
        }
        if (kvV != null && !"f16".equals(kvV)) {
            cmd.add("-ctv"); cmd.add(kvV);
        }
        if ("HTP0".equals(devArg) && useNoHost) {
            cmd.add("--no-host");
        }
        // Se houver mmproj compatível (ex.: Gemma 4 E4B), ativa codificação visual na CPU ARM64 (`-mmdev none`),
        // preservando 100% do IOVA da NPU Hexagon para o LLM e mantendo a GPU Adreno livre para animações.
        File mmproj = discoverMmprojFor(modelFile);
        if (mmproj != null && mmproj.isFile()) {
            cmd.add("-mm"); cmd.add(mmproj.getAbsolutePath());
            cmd.add("-mmdev"); cmd.add("none");
        }
        cmd.add("--no-webui");
        cmd.add("--metrics");

        ProcessBuilder pb = new ProcessBuilder(cmd);
        Map<String, String> env = pb.environment();
        env.put("LD_LIBRARY_PATH", nativeLibDir.getAbsolutePath() + ":/vendor/lib64");
        env.put("ADSP_LIBRARY_PATH", nativeLibDir.getAbsolutePath() + ";/vendor/dsp/cdsp;/system/lib/rfsa/adsp");
        env.put("GGML_HEXAGON_VERBOSE", "0");
        pb.redirectErrorStream(true);

        Process proc = pb.start();
        serverProcess = proc;
        serverPid = extractPid(proc);
        if (serverPid > 0) {
            prefs.edit().putInt(KEY_LAST_PID, serverPid).apply();
        }
        serverPort = port;
        serverToken = token;
        loadedModelName = modelFile.getName();
        loadedModelPath = modelFile.getAbsolutePath();
        loadedContextLimit = contextLimit;
        loadedNgl = ngl;
        noHostActive = "HTP0".equals(devArg) && useNoHost;
        flashAttentionActive = flashAttention;
        loadedKvCacheType = (kvK != null ? kvK : "f16") + "/" + (kvV != null ? kvV : "f16");
        loadedLoadMode = loadMode;
        loadedStorageKind = modelFile.getAbsolutePath().startsWith(internalModelsDir.getAbsolutePath())
            ? "F2FS interno"
            : "FUSE externo";
        visionActive = mmproj != null && mmproj.isFile();
        loadedMmprojName = visionActive ? mmproj.getName() : null;
        loadedVisionDevice = visionActive ? "CPU ARM64 (-mmdev none)" : null;
        activeBackendId = backendId;
        activeBackendLabel = backendLabel;

        // Drena stdout/stderr em background para evitar bloqueio de pipe e capturar diagnóstico real
        Thread drainer = new Thread(() -> {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    synchronized (lastStderr) {
                        if (lastStderr.length() > 4096) lastStderr.delete(0, 2048);
                        lastStderr.append(line).append('\n');
                    }
                    if (line.contains("error") || line.contains("HTP") || line.contains("ggml-hex") || line.contains("listening")) {
                        Log.i(TAG, "[" + backendLabel + "] " + line);
                    }
                }
            } catch (IOException ignored) { }
        }, "nix-llama-log");
        drainer.setDaemon(true);
        drainer.start();

        // Aguarda /health retornar 200 OK
        long deadline = SystemClock.elapsedRealtime() + HEALTH_TIMEOUT_MS;
        while (SystemClock.elapsedRealtime() < deadline) {
            if (!proc.isAlive()) {
                throw new IOException("servidor encerrou com código " + proc.exitValue() + " (" + tailLog() + ")");
            }
            if (isServerHealthy(port, token)) {
                Log.i(TAG, "Servidor residente pronto: " + loadedModelName + " em " + backendLabel + " (127.0.0.1:" + port + ")");
                return;
            }
            Thread.sleep(250);
        }
        throw new IOException("tempo esgotado ao carregar " + modelFile.getName() + " em " + backendLabel);
    }

    private String tailLog() {
        synchronized (lastStderr) {
            String s = lastStderr.toString().trim();
            if (s.length() > 240) s = s.substring(s.length() - 240);
            return s.replace('\n', ' ');
        }
    }

    private boolean isServerHealthy(int port, String token) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/health").openConnection();
            conn.setConnectTimeout(500);
            conn.setReadTimeout(500);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            return conn.getResponseCode() == 200;
        } catch (IOException ignored) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private InferenceResult callChatCompletion(Request req) throws Exception {
        int port;
        String token;
        String modelName;
        String backendId;
        String backendLabel;
        String fbReason;
        synchronized (serverLock) {
            if (serverProcess == null || !serverProcess.isAlive()) {
                throw new IOException("O motor local não está ativo.");
            }
            port = serverPort;
            token = serverToken;
            modelName = loadedModelName;
            backendId = activeBackendId;
            backendLabel = activeBackendLabel;
            fbReason = fallbackReason;
        }

        JSONObject body = new JSONObject();
        JSONArray messages = new JSONArray();

        String sysPrompt = req.packet.optString("systemPrompt", "").trim();
        if (sysPrompt.isEmpty()) {
            sysPrompt = "Você é o NIX, um companheiro de inteligência artificial que funciona prioritariamente no próprio dispositivo, "
                + "podendo utilizar ferramentas autorizadas para pesquisar na internet, consultar dados do aparelho e ler arquivos permitidos. "
                + "Responda em português do Brasil de forma natural, útil e concisa sem inventar resultados.";
        }
        messages.put(new JSONObject().put("role", "system").put("content", sysPrompt));

        JSONArray history = req.packet.optJSONArray("history");
        if (history != null) {
            int maxHistoryTurns = Math.max(2, Math.min(8, req.packet.optInt("historyTurns", 8)));
            for (int i = Math.max(0, history.length() - maxHistoryTurns); i < history.length(); i++) {
                JSONObject turn = history.optJSONObject(i);
                if (turn == null) continue;
                String u = safe(turn.optString("user"), 640);
                String a = safe(turn.optString("assistant"), 640);
                if (!u.isEmpty()) messages.put(new JSONObject().put("role", "user").put("content", u));
                if (!a.isEmpty()) messages.put(new JSONObject().put("role", "assistant").put("content", a));
            }
        }
        String userText = safe(req.packet.optString("text"), 1500);
        String imageDataUrl = req.packet.optString("imageDataUrl", "").trim();
        if (!imageDataUrl.isEmpty()) {
            boolean hasVision;
            synchronized (serverLock) {
                hasVision = visionActive;
            }
            if (!hasVision) {
                throw new IOException("O modelo carregado (" + modelName + ") não está com projetor visual (mmproj) ativo.");
            }
            // Regra Gemma 4 mtmd: imagem ANTES do texto no array de conteúdo OpenAI multimodal
            JSONArray parts = new JSONArray();
            parts.put(new JSONObject()
                .put("type", "image_url")
                .put("image_url", new JSONObject().put("url", imageDataUrl)));
            parts.put(new JSONObject()
                .put("type", "text")
                .put("text", userText.isEmpty() ? "Descreva o que você vê nesta imagem de forma natural e honesta." : userText));
            messages.put(new JSONObject().put("role", "user").put("content", parts));
        } else {
            messages.put(new JSONObject().put("role", "user").put("content", userText));
        }

        boolean streamMode = req.packet.optBoolean("stream", false);
        body.put("messages", messages);
        body.put("max_tokens", req.packet.optInt("maxTokens", 256));
        body.put("temperature", req.packet.optDouble("temperature", 0.55));
        if (req.packet.has("topP")) {
            double topP = req.packet.optDouble("topP", 0.90);
            if (!Double.isNaN(topP) && topP > 0.05 && topP <= 1.0) body.put("top_p", topP);
        }
        if (req.packet.has("topK")) {
            int topK = req.packet.optInt("topK", 40);
            if (topK > 0 && topK <= 200) body.put("top_k", topK);
        }
        if (req.packet.has("repeatPenalty")) {
            double rp = req.packet.optDouble("repeatPenalty", 1.09);
            if (!Double.isNaN(rp) && rp >= 1.0 && rp <= 1.5) body.put("repeat_penalty", rp);
        }
        body.put("stream", streamMode);
        // Suporte opcional ao modo de raciocínio (padrão false para chat direto e ágil)
        boolean enableThinking = req.packet.optBoolean("enableThinking", false);
        JSONObject templateKwargs = new JSONObject();
        templateKwargs.put("enable_thinking", enableThinking);
        body.put("chat_template_kwargs", templateKwargs);

        HttpURLConnection conn = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/v1/chat/completions").openConnection();
        req.connection = conn;
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(90_000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        conn.setRequestProperty("Authorization", "Bearer " + token);

        byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(payload);
        }

        if (req.cancelled) throw new InterruptedException();
        int code = conn.getResponseCode();
        InputStream stream = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
        if (code < 200 || code >= 300) {
            String errBody = readAll(stream);
            conn.disconnect();
            throw new IOException("HTTP " + code + " do motor local: " + errBody);
        }

        if (streamMode) {
            return readStreamingCompletion(req, conn, stream, modelName, backendId, backendLabel, fbReason);
        }

        String responseText = readAll(stream);
        conn.disconnect();

        JSONObject json = new JSONObject(responseText);
        JSONArray choices = json.optJSONArray("choices");
        if (choices == null || choices.length() == 0) {
            throw new IOException("O motor local não retornou resposta.");
        }
        JSONObject messageObj = choices.getJSONObject(0).getJSONObject("message");
        String content = optNonNullString(messageObj, "content");
        // Remove eventuais blocos internos de raciocínio (<think> do Qwen3 ou <|thought|> do Gemma 4)
        content = stripInternalThoughts(content);
        if (content.isEmpty()) {
            content = optNonNullString(messageObj, "reasoning_content").trim();
        }
        if (content.isEmpty()) throw new IOException("O motor retornou texto vazio.");

        InferenceResult res = new InferenceResult();
        res.answer = content;
        res.model = modelName;
        res.backendId = backendId;
        res.backendLabel = backendLabel;
        res.fallbackReason = fbReason;
        JSONObject timings = json.optJSONObject("timings");
        if (timings != null) {
            if (timings.has("predicted_per_second")) res.tokensPerSecond = timings.optDouble("predicted_per_second");
            if (timings.has("prompt_ms")) res.ttftMs = timings.optDouble("prompt_ms");
            int pn = timings.optInt("prompt_n", 0);
            int gn = timings.optInt("predicted_n", 0);
            if (pn + gn > 0) res.contextUsed = pn + gn;
        }
        return res;
    }

    private InferenceResult readStreamingCompletion(
            Request req,
            HttpURLConnection conn,
            InputStream stream,
            String modelName,
            String backendId,
            String backendLabel,
            String fbReason
    ) throws Exception {
        StringBuilder fullContent = new StringBuilder();
        StringBuilder reasoningFallback = new StringBuilder();
        long startMs = SystemClock.elapsedRealtime();
        Double ttftMs = null;
        Double tps = null;
        Integer ctxUsed = null;
        boolean insideThink = false;

        try (BufferedReader br = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                if (req.cancelled) throw new InterruptedException();
                String trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                String data = trimmed.substring(5).trim();
                if (data.isEmpty() || "[DONE]".equals(data)) break;
                JSONObject chunk = new JSONObject(data);
                JSONObject timings = chunk.optJSONObject("timings");
                if (timings != null) {
                    if (timings.has("predicted_per_second")) tps = timings.optDouble("predicted_per_second");
                    if (timings.has("prompt_ms")) ttftMs = timings.optDouble("prompt_ms");
                    int pn = timings.optInt("prompt_n", 0);
                    int gn = timings.optInt("predicted_n", 0);
                    if (pn + gn > 0) ctxUsed = pn + gn;
                }
                JSONArray choices = chunk.optJSONArray("choices");
                if (choices == null || choices.length() == 0) continue;
                JSONObject delta = choices.getJSONObject(0).optJSONObject("delta");
                if (delta == null) continue;
                String piece = optNonNullString(delta, "content");
                String rPiece = optNonNullString(delta, "reasoning_content");
                if (!rPiece.isEmpty()) reasoningFallback.append(rPiece);
                if (piece.isEmpty()) continue;

                fullContent.append(piece);
                if (piece.contains("<think>") || piece.contains("<|thought|>")) insideThink = true;
                if (!insideThink) {
                    if (ttftMs == null) ttftMs = (double) (SystemClock.elapsedRealtime() - startMs);
                    Map<String, Object> ev = new HashMap<>();
                    ev.put("id", req.id);
                    ev.put("delta", piece);
                    send("token", ev);
                }
                if (piece.contains("</think>") || piece.contains("<thought|>")) insideThink = false;
            }
        } finally {
            conn.disconnect();
        }

        String content = stripInternalThoughts(fullContent.toString());
        if (content.isEmpty()) content = reasoningFallback.toString().trim();
        if (content.isEmpty()) throw new IOException("O motor retornou texto vazio em modo streaming.");

        InferenceResult res = new InferenceResult();
        res.answer = content;
        res.model = modelName;
        res.backendId = backendId;
        res.backendLabel = backendLabel;
        res.fallbackReason = fbReason;
        res.tokensPerSecond = tps;
        res.ttftMs = ttftMs;
        res.contextUsed = ctxUsed;
        return res;
    }

    /**
     * Lê uma string JSON de forma segura no Android: ao contrário de `JSONObject.optString`,
     * que converte `JSONObject.NULL` na string literal "null", este helper retorna "" para
     * chaves ausentes, valores `null` ou metadados que não sejam String.
     */
    private static String optNonNullString(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) return "";
        Object val = obj.opt(key);
        return (val instanceof String) ? (String) val : "";
    }

    private static String stripInternalThoughts(String content) {
        if (content == null) return "";
        return content
            .replaceAll("(?s)<think>.*?</think>\\s*", "")
            .replaceAll("(?s)<\\|thought\\|>.*?<thought\\|>\\s*", "")
            .trim();
    }

    private static String readAll(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) baos.write(buf, 0, n);
        return baos.toString("UTF-8");
    }

    private static int allocateFreeLoopbackPort() throws IOException {
        try (ServerSocket socket = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
            return socket.getLocalPort();
        }
    }

    private static String randomHexToken(int bytes) {
        byte[] raw = new byte[bytes];
        new SecureRandom().nextBytes(raw);
        StringBuilder sb = new StringBuilder(bytes * 2);
        for (byte b : raw) sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return sb.toString();
    }

    private static String safe(String text, int max) {
        if (text == null) return "";
        return text.substring(0, Math.min(text.length(), max)).replace("\0", "");
    }

    private void performModelSwitch(String requestedModelName, String requestedBackend, int contextLimit) {
        File target = resolveTargetModel(requestedModelName != null && !requestedModelName.isEmpty() ? requestedModelName : null);
        if (target == null || !target.isFile()) {
            synchronized (serverLock) {
                switchingModel = false;
                switchingTargetModel = null;
                lastSwitchError = "Arquivo GGUF não encontrado: " + (requestedModelName != null ? requestedModelName : "(nenhum)");
            }
            emitStatus();
            return;
        }

        String backendToUse = (requestedBackend != null && !requestedBackend.isEmpty())
            ? requestedBackend
            : prefs.getString(KEY_BACKEND, "auto");

        synchronized (serverLock) {
            if (loadedModelName != null && !loadedModelName.equals(target.getName())) {
                previousModelName = loadedModelName;
                previousContextLimit = loadedContextLimit > 0 ? loadedContextLimit : DEFAULT_CTX;
            }
            switchingModel = true;
            switchingTargetModel = target.getName();
            lastSwitchError = null;
        }
        emitStatus();

        try {
            // Descarrega explicitamente o modelo anterior antes de carregar o próximo para liberar RAM
            stopServer();
            ensureServerReady(target, backendToUse, contextLimit);
            prefs.edit().putString(KEY_MODEL, target.getName()).apply();
            synchronized (serverLock) {
                switchingModel = false;
                switchingTargetModel = null;
                lastSwitchError = null;
            }
            Log.i(TAG, "Troca de modelo concluída: " + target.getName() + " pid=" + serverPid + " swapMs=" + lastSwapMs);
        } catch (Exception err) {
            Log.e(TAG, "switchModel_boot_fail: " + target.getName(), err);
            stopServer();
            synchronized (serverLock) {
                switchingModel = false;
                switchingTargetModel = null;
                lastSwitchError = "Falha ao carregar " + target.getName() + ": " + err.getMessage();
            }
        }
        emitStatus();
    }

    private static int extractPid(Process proc) {
        if (proc == null) return -1;
        String s = proc.toString();
        int idx = s.indexOf("pid=");
        if (idx >= 0) {
            int end = idx + 4;
            while (end < s.length() && Character.isDigit(s.charAt(end))) end++;
            if (end > idx + 4) {
                try {
                    return Integer.parseInt(s.substring(idx + 4, end));
                } catch (NumberFormatException ignored) { }
            }
        }
        return -1;
    }

    private void stopServer() {
        synchronized (serverLock) {
            stopServerLocked();
        }
    }

    private void stopServerLocked() {
        if (serverProcess != null) {
            int oldPid = serverPid;
            String oldModel = loadedModelName;
            try {
                serverProcess.destroy();
                if (!serverProcess.waitFor(2000, TimeUnit.MILLISECONDS)) {
                    serverProcess.destroyForcibly();
                    serverProcess.waitFor(2000, TimeUnit.MILLISECONDS);
                }
            } catch (InterruptedException ignored) {
                serverProcess.destroyForcibly();
            }
            Log.i(TAG, "Modelo anterior descarregado: " + oldModel + " (pid=" + oldPid + ")");
            serverProcess = null;
        }
        prefs.edit().remove(KEY_LAST_PID).apply();
        serverPid = -1;
        serverPort = -1;
        serverToken = null;
        loadedModelName = null;
        loadedModelPath = null;
        loadedContextLimit = 0;
        loadedNgl = -1;
        noHostActive = false;
        flashAttentionActive = false;
        loadedKvCacheType = null;
        loadedLoadMode = null;
        loadedStorageKind = null;
        visionActive = false;
        loadedMmprojName = null;
        loadedVisionDevice = null;
        activeBackendId = null;
        activeBackendLabel = null;
    }

    private void finish(Request req, String answer, String error, InferenceResult metrics) {
        if (closed || activeRequest != req) return;
        activeRequest = null;
        Map<String, Object> result = new HashMap<>();
        result.put("id", req.id);
        if (answer != null) result.put("answer", answer);
        if (error != null) result.put("error", error);
        if (metrics != null) {
            result.put("model", metrics.model);
            result.put("backend", metrics.backendId);
            result.put("backendLabel", metrics.backendLabel);
            result.put("resident", true);
            if (metrics.tokensPerSecond != null) result.put("tokensPerSecond", metrics.tokensPerSecond);
            if (metrics.ttftMs != null) result.put("ttftMs", metrics.ttftMs);
            result.put("latencyMs", (double) metrics.latencyMs);
            if (metrics.swapMs != null) result.put("swapMs", (double) metrics.swapMs);
            if (metrics.contextUsed != null) result.put("contextUsed", metrics.contextUsed);
            result.put("contextLimit", loadedContextLimit);
            if (metrics.fallbackReason != null) result.put("fallbackReason", metrics.fallbackReason);
        }
        send("result", result);
    }

    private void close() {
        closed = true;
        if (activeRequest != null) activeRequest.cancel();
        stopServer();
        worker.shutdownNow();
    }

    private static final class InferenceResult {
        String answer;
        String model;
        String backendId;
        String backendLabel;
        String fallbackReason;
        Double tokensPerSecond;
        Double ttftMs;
        long latencyMs;
        Long swapMs;
        Integer contextUsed;
    }

    private static final class Request {
        final long id;
        final JSONObject packet;
        boolean selectingModel;
        volatile boolean cancelled;
        volatile HttpURLConnection connection;

        Request(long id, JSONObject packet) {
            this.id = id;
            this.packet = packet;
        }

        void cancel() {
            cancelled = true;
            HttpURLConnection conn = connection;
            if (conn != null) {
                try { conn.disconnect(); } catch (RuntimeException ignored) { }
            }
        }
    }

    public static final class ModelPicker extends Fragment {
        private java.util.function.Consumer<Uri> onPick;
        private String mimeType = "*/*";

        void open() {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(mimeType != null ? mimeType : "*/*")
                .addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), 1);
        }

        void dismiss() {
            if (isAdded()) getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
        }

        @Override public void onActivityResult(int request, int result, Intent data) {
            super.onActivityResult(request, result, data);
            if (request != 1) return;
            if (onPick != null) onPick.accept(result == Activity.RESULT_OK && data != null ? data.getData() : null);
            dismiss();
        }
    }
}
