package com.superlooi.nsh;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.AlarmClock;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ações determinísticas locais do Fast Path (Módulo 1):
 * - Alarmes e timers nativos via Android AlarmClock Intents;
 * - Controle básico de mídia (pause/play/next/previous/volume) via AudioManager;
 * - Lanterna via CameraManager.setTorchMode;
 * - Abertura de aplicativos instalados via PackageManager;
 * - Webhooks HTTP restritos estritamente à rede local privada (Home Assistant / automação LAN).
 *
 * Licença: GNU GPL-3.0-only (zero telemetria, 100% local-first).
 */
final class NixDeviceActions {
    private static final String TAG = "NixDeviceActions";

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
                    ActionsView view = new ActionsView(activity, args[0]);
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
                            default: return "NixDeviceActions";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixDeviceActionsFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.DeviceActions", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_device_actions_register", error);
        }
    }

    static boolean isPrivateLanUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URI uri = URI.create(rawUrl.trim());
            String scheme = uri.getScheme();
            if (scheme == null) return false;
            String s = scheme.toLowerCase(Locale.ROOT);
            if (!"http".equals(s) && !"https".equals(s)) return false;
            if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) return false;
            String host = uri.getHost();
            if (host == null || host.isEmpty()) return false;
            String h = host.toLowerCase(Locale.ROOT);
            if ("localhost".equals(h) || "127.0.0.1".equals(h) || "::1".equals(h) || h.endsWith(".local")) {
                return true;
            }
            InetAddress addr = InetAddress.getByName(h);
            return addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress();
        } catch (Exception ignored) {
            return false;
        }
    }

    private static final class ActionsView extends View {
        private final Activity activity;
        private final Object bridge;
        private final Method emit;
        private final Handler mainHandler = new Handler(Looper.getMainLooper());
        private final ExecutorService ioPool = Executors.newSingleThreadExecutor();
        private String lastCommand = "";
        private volatile boolean disposed;

        ActionsView(Activity activity, Object bridge) throws NoSuchMethodException {
            super(activity);
            this.activity = activity;
            this.bridge = bridge;
            this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void handleCommand(String raw) {
            if (disposed || raw == null || raw.isEmpty() || raw.equals(lastCommand)) return;
            lastCommand = raw;
            try {
                JSONObject req = new JSONObject(raw);
                String reqId = req.optString("reqId", "");
                String action = req.optString("action", "");
                switch (action) {
                    case "setAlarm":
                        setAlarm(reqId, req.optInt("hour", 7), req.optInt("minute", 0), req.optString("message", "Alarme NIX & Amber"));
                        break;
                    case "setTimer":
                        setSystemTimer(reqId, req.optInt("durationSeconds", 60), req.optString("label", "Timer NIX & Amber"));
                        break;
                    case "mediaControl":
                        mediaControl(reqId, req.optString("command", ""), req.optInt("percent", -1));
                        break;
                    case "flashlight":
                        setFlashlight(reqId, req.optBoolean("enabled", false));
                        break;
                    case "openApp":
                        openApp(reqId, req.optString("appQuery", ""));
                        break;
                    case "localWebhook":
                        triggerLocalWebhook(reqId, req);
                        break;
                    case "listApps":
                        listInstalledApps(reqId);
                        break;
                    default:
                        emitResult(reqId, false, "Ação não suportada: " + action, null);
                }
            } catch (Exception error) {
                Log.w(TAG, "Falha ao processar comando Fast Path", error);
                emitResult("", false, error.getMessage(), null);
            }
        }

        private void setAlarm(String reqId, int hour, int minute, String message) {
            try {
                Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
                    .putExtra(AlarmClock.EXTRA_HOUR, Math.max(0, Math.min(23, hour)))
                    .putExtra(AlarmClock.EXTRA_MINUTES, Math.max(0, Math.min(59, minute)))
                    .putExtra(AlarmClock.EXTRA_MESSAGE, message)
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                emitResult(reqId, true, "Alarme agendado.", null);
            } catch (Exception error) {
                emitResult(reqId, false, "Não foi possível abrir o relógio do sistema: " + error.getMessage(), null);
            }
        }

        private void setSystemTimer(String reqId, int seconds, String label) {
            try {
                Intent intent = new Intent(AlarmClock.ACTION_SET_TIMER)
                    .putExtra(AlarmClock.EXTRA_LENGTH, Math.max(1, seconds))
                    .putExtra(AlarmClock.EXTRA_MESSAGE, label)
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                emitResult(reqId, true, "Timer do sistema criado.", null);
            } catch (Exception error) {
                emitResult(reqId, false, "Timer interno ativo; relógio do sistema indisponível.", null);
            }
        }

        private void mediaControl(String reqId, String command, int percent) {
            AudioManager am = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) {
                emitResult(reqId, false, "AudioManager indisponível.", null);
                return;
            }
            try {
                switch (command) {
                    case "pause":
                        dispatchMediaKey(am, KeyEvent.KEYCODE_MEDIA_PAUSE);
                        break;
                    case "play":
                        dispatchMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                        break;
                    case "next":
                        dispatchMediaKey(am, KeyEvent.KEYCODE_MEDIA_NEXT);
                        break;
                    case "previous":
                        dispatchMediaKey(am, KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                        break;
                    case "volume_up":
                        am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI);
                        break;
                    case "volume_down":
                        am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
                        break;
                    case "mute":
                        if (Build.VERSION.SDK_INT >= 23) {
                            am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, AudioManager.FLAG_SHOW_UI);
                        } else {
                            am.setStreamVolume(AudioManager.STREAM_MUSIC, 0, AudioManager.FLAG_SHOW_UI);
                        }
                        break;
                    case "set_volume": {
                        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                        int clamped = Math.max(0, Math.min(100, percent));
                        int target = Math.round((clamped / 100f) * max);
                        am.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI);
                        break;
                    }
                    default:
                        emitResult(reqId, false, "Comando de mídia desconhecido.", null);
                        return;
                }
                emitResult(reqId, true, "Comando de mídia aplicado.", null);
            } catch (Exception error) {
                emitResult(reqId, false, error.getMessage(), null);
            }
        }

        private void dispatchMediaKey(AudioManager am, int keyCode) {
            long now = SystemClock.uptimeMillis();
            am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0));
            am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0));
        }

        private void setFlashlight(String reqId, boolean enabled) {
            if (Build.VERSION.SDK_INT < 23) {
                emitResult(reqId, false, "Lanterna requer Android 6+.", null);
                return;
            }
            try {
                CameraManager cm = (CameraManager) activity.getSystemService(Context.CAMERA_SERVICE);
                if (cm == null) {
                    emitResult(reqId, false, "CameraManager indisponível.", null);
                    return;
                }
                String torchCameraId = null;
                for (String cameraId : cm.getCameraIdList()) {
                    CameraCharacteristics chars = cm.getCameraCharacteristics(cameraId);
                    Boolean hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    Integer facing = chars.get(CameraCharacteristics.LENS_FACING);
                    if (Boolean.TRUE.equals(hasFlash)) {
                        torchCameraId = cameraId;
                        if (facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) break;
                    }
                }
                if (torchCameraId == null) {
                    emitResult(reqId, false, "Nenhuma câmera com flash disponível.", null);
                    return;
                }
                cm.setTorchMode(torchCameraId, enabled);
                emitResult(reqId, true, enabled ? "Lanterna ligada." : "Lanterna desligada.", null);
            } catch (Exception error) {
                emitResult(reqId, false, "Falha ao controlar lanterna: " + error.getMessage(), null);
            }
        }

        private void openApp(String reqId, String rawQuery) {
            String query = normalizeLabel(rawQuery);
            if (query.isEmpty()) {
                emitResult(reqId, false, "Nome do aplicativo vazio.", null);
                return;
            }
            try {
                PackageManager pm = activity.getPackageManager();
                Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> apps = pm.queryIntentActivities(mainIntent, 0);
                String bestPackage = null;
                String bestLabel = null;
                int bestScore = 0;
                for (ResolveInfo info : apps) {
                    if (info.activityInfo == null) continue;
                    String pkg = info.activityInfo.packageName;
                    String label = info.loadLabel(pm) != null ? info.loadLabel(pm).toString() : pkg;
                    String normLabel = normalizeLabel(label);
                    String normPkg = normalizeLabel(pkg);
                    int score = 0;
                    if (normLabel.equals(query)) score = 100;
                    else if (normLabel.startsWith(query)) score = 80;
                    else if (normLabel.contains(query)) score = 60;
                    else if (normPkg.contains(query)) score = 40;
                    if (score > bestScore) {
                        bestScore = score;
                        bestPackage = pkg;
                        bestLabel = label;
                    }
                }
                if (bestPackage == null) {
                    emitResult(reqId, false, "Aplicativo não encontrado: " + rawQuery, null);
                    return;
                }
                Intent launch = pm.getLaunchIntentForPackage(bestPackage);
                if (launch == null) {
                    emitResult(reqId, false, "Não foi possível abrir " + bestLabel, null);
                    return;
                }
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(launch);
                emitResult(reqId, true, "Abrindo " + bestLabel, bestPackage);
            } catch (Exception error) {
                emitResult(reqId, false, error.getMessage(), null);
            }
        }

        private void listInstalledApps(String reqId) {
            ioPool.execute(() -> {
                if (disposed) return;
                try {
                    PackageManager pm = activity.getPackageManager();
                    Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> apps = pm.queryIntentActivities(mainIntent, 0);
                    JSONArray arr = new JSONArray();
                    for (ResolveInfo info : apps) {
                        if (info.activityInfo == null) continue;
                        JSONObject item = new JSONObject();
                        item.put("package", info.activityInfo.packageName);
                        item.put("label", info.loadLabel(pm) != null ? info.loadLabel(pm).toString() : info.activityInfo.packageName);
                        arr.put(item);
                    }
                    emitResult(reqId, true, "Lista de apps carregada.", arr.toString());
                } catch (Exception error) {
                    emitResult(reqId, false, error.getMessage(), null);
                }
            });
        }

        private void triggerLocalWebhook(String reqId, JSONObject req) {
            String urlStr = req.optString("url", "").trim();
            String method = req.optString("method", "POST").toUpperCase(Locale.ROOT);
            String bodyJson = req.optString("bodyJson", "");
            JSONObject headers = req.optJSONObject("headers");
            if (!isPrivateLanUrl(urlStr)) {
                emitResult(reqId, false, "Webhook bloqueado: permitido apenas em rede local privada (LAN).", null);
                return;
            }
            ioPool.execute(() -> {
                if (disposed) return;
                HttpURLConnection conn = null;
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(4000);
                    conn.setReadTimeout(4000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestMethod("GET".equals(method) || "PUT".equals(method) ? method : "POST");
                    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    if (headers != null) {
                        Iterator<String> keys = headers.keys();
                        while (keys.hasNext()) {
                            String k = keys.next();
                            conn.setRequestProperty(k, headers.optString(k, ""));
                        }
                    }
                    if (!"GET".equals(conn.getRequestMethod())) {
                        conn.setDoOutput(true);
                        byte[] payload = (bodyJson.isEmpty() ? "{}" : bodyJson).getBytes(StandardCharsets.UTF_8);
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(payload);
                        }
                    }
                    int code = conn.getResponseCode();
                    InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    String respBody = "";
                    if (stream != null) {
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        byte[] buf = new byte[2048];
                        int n;
                        int total = 0;
                        while ((n = stream.read(buf)) != -1 && total < 16384) {
                            baos.write(buf, 0, n);
                            total += n;
                        }
                        respBody = baos.toString("UTF-8");
                    }
                    boolean ok = code >= 200 && code < 300;
                    emitResult(reqId, ok, ok ? "Webhook local executado (HTTP " + code + ")." : "Webhook respondeu HTTP " + code, respBody);
                } catch (Exception error) {
                    emitResult(reqId, false, "Falha no webhook local: " + error.getMessage(), null);
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }

        private String normalizeLabel(String raw) {
            if (raw == null) return "";
            String normalized = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
            return normalized;
        }

        private void emitResult(String reqId, boolean ok, String message, String data) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("reqId", reqId != null ? reqId : "");
                payload.put("ok", ok);
                payload.put("message", message != null ? message : "");
                if (data != null) payload.put("data", data);
                try {
                    emit.invoke(bridge, "result", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void dispose() {
            disposed = true;
            ioPool.shutdownNow();
        }
    }
}
