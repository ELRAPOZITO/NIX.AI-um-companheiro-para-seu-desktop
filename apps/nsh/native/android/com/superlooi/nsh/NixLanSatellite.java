package com.superlooi.nsh;

import android.app.Activity;
import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Módulo 4 — Cliente LAN nativo + Descoberta mDNS (`_nix-amber._tcp.`) para Modo Satélite.
 *
 * Permite que celulares Android antigos deleguem perguntas complexas ao NIX & Amber
 * rodando no PC Windows na mesma rede Wi-Fi (HTTP streaming SSE / ping / mDNS via AOSP NsdManager),
 * restringindo estritamente o tráfego a IPs privados RFC1918 / `.local` (zero telemetria).
 * Licença: GNU GPL-3.0-only.
 */
final class NixLanSatellite {
    private static final String TAG = "NixLanSatellite";
    private static final String MDNS_SERVICE_TYPE = "_nix-amber._tcp.";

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
                    SatelliteView view = new SatelliteView(activity, args[0]);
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
                            default: return "NixLanSatellite";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixLanSatelliteFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.LanSatellite", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_lan_satellite_register", error);
        }
    }

    private static final class SatelliteView extends View {
        private final Activity activity;
        private final Object bridge;
        private final Method emit;
        private final Handler mainHandler = new Handler(Looper.getMainLooper());
        private final ExecutorService netPool = Executors.newCachedThreadPool();
        private final AtomicBoolean cancelChat = new AtomicBoolean(false);
        private NsdManager nsdManager;
        private NsdManager.DiscoveryListener discoveryListener;
        private boolean discovering;
        private String lastCommand = "";
        private volatile boolean disposed;

        SatelliteView(Activity activity, Object bridge) throws NoSuchMethodException {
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
                String action = req.optString("action", "");
                switch (action) {
                    case "discover":
                        startMdnsDiscovery();
                        break;
                    case "stopDiscover":
                        stopMdnsDiscovery();
                        break;
                    case "ping":
                        pingLanHost(req.optString("reqId", ""), req.optString("url", ""), req.optString("token", ""), req.optInt("timeoutMs", 3500));
                        break;
                    case "chat":
                        streamLanChat(req);
                        break;
                    case "cancel":
                        cancelChat.set(true);
                        break;
                    default:
                        break;
                }
            } catch (Exception error) {
                Log.w(TAG, "Erro no comando NixLanSatellite", error);
            }
        }

        private void startMdnsDiscovery() {
            if (discovering || disposed) return;
            try {
                nsdManager = (NsdManager) activity.getSystemService(Context.NSD_SERVICE);
                if (nsdManager == null) return;
                discoveryListener = new NsdManager.DiscoveryListener() {
                    @Override public void onDiscoveryStarted(String regType) {
                        discovering = true;
                    }
                    @Override public void onServiceFound(NsdServiceInfo service) {
                        if (disposed || service == null) return;
                        if (service.getServiceType() != null && service.getServiceType().contains("_nix-amber")) {
                            resolveDiscoveredService(service);
                        }
                    }
                    @Override public void onServiceLost(NsdServiceInfo service) {}
                    @Override public void onDiscoveryStopped(String serviceType) {
                        discovering = false;
                    }
                    @Override public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                        discovering = false;
                    }
                    @Override public void onStopDiscoveryFailed(String serviceType, int errorCode) {
                        discovering = false;
                    }
                };
                nsdManager.discoverServices(MDNS_SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discoveryListener);
            } catch (Exception error) {
                Log.w(TAG, "Falha ao iniciar descoberta mDNS", error);
            }
        }

        private void resolveDiscoveredService(NsdServiceInfo service) {
            if (nsdManager == null || disposed) return;
            try {
                nsdManager.resolveService(service, new NsdManager.ResolveListener() {
                    @Override public void onResolveFailed(NsdServiceInfo info, int errorCode) {}
                    @Override public void onServiceResolved(NsdServiceInfo info) {
                        InetAddress host = info.getHost();
                        int port = info.getPort();
                        if (host == null || port <= 0) return;
                        String ip = host.getHostAddress();
                        if (ip == null || ip.isEmpty()) return;
                        String url = "http://" + ip + ":" + port;
                        if (!NixDeviceActions.isPrivateLanUrl(url)) return;
                        mainHandler.post(() -> {
                            if (disposed) return;
                            Map<String, Object> payload = new HashMap<>();
                            payload.put("serviceName", info.getServiceName() != null ? info.getServiceName() : "NIX Desktop");
                            payload.put("host", ip);
                            payload.put("port", port);
                            payload.put("transport", "http");
                            payload.put("url", url);
                            try {
                                emit.invoke(bridge, "discovered", payload);
                            } catch (ReflectiveOperationException ignored) { }
                        });
                    }
                });
            } catch (Exception ignored) { }
        }

        private void stopMdnsDiscovery() {
            if (!discovering || nsdManager == null || discoveryListener == null) return;
            try {
                nsdManager.stopServiceDiscovery(discoveryListener);
            } catch (Exception ignored) { }
            discovering = false;
        }

        private void pingLanHost(String reqId, String rawUrl, String token, int timeoutMs) {
            if (!NixDeviceActions.isPrivateLanUrl(rawUrl)) {
                emitPing(reqId, false, 0, "Endereço rejeitado: permitido apenas IP/host da rede local (LAN).");
                return;
            }
            netPool.execute(() -> {
                long t0 = System.currentTimeMillis();
                HttpURLConnection conn = null;
                try {
                    String base = rawUrl.replaceAll("/+$", "");
                    URL url = new URL(base.endsWith("/health") || base.endsWith("/v1/models") ? base : base + "/v1/models");
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(Math.max(1000, timeoutMs));
                    conn.setReadTimeout(Math.max(1000, timeoutMs));
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestMethod("GET");
                    if (token != null && !token.isEmpty()) {
                        conn.setRequestProperty("Authorization", "Bearer " + token);
                    }
                    int code = conn.getResponseCode();
                    long latency = System.currentTimeMillis() - t0;
                    boolean ok = code >= 200 && code < 500;
                    emitPing(reqId, ok, (int) latency, ok ? "PC Windows acessível na LAN (HTTP " + code + ")." : "HTTP " + code);
                } catch (Exception error) {
                    emitPing(reqId, false, (int) (System.currentTimeMillis() - t0), error.getMessage());
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }

        private void streamLanChat(JSONObject req) {
            final String reqId = req.optString("reqId", "");
            final String urlStr = req.optString("url", "").trim();
            final String token = req.optString("token", "").trim();
            final int timeoutMs = Math.max(1500, req.optInt("timeoutMs", 4500));
            final String payloadJson = req.optString("payloadJson", "{}");
            if (!NixDeviceActions.isPrivateLanUrl(urlStr)) {
                emitChatResult(reqId, false, "", "", "Endpoint bloqueado: Modo Satélite aceita apenas endereços de rede local privada.");
                return;
            }
            cancelChat.set(false);
            netPool.execute(() -> {
                HttpURLConnection conn = null;
                StringBuilder fullText = new StringBuilder();
                String modelOut = "";
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(timeoutMs);
                    conn.setReadTimeout(45_000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestMethod("POST");
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    conn.setRequestProperty("Accept", "text/event-stream, application/json");
                    if (!token.isEmpty()) {
                        conn.setRequestProperty("Authorization", "Bearer " + token);
                    }
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payloadJson.getBytes(StandardCharsets.UTF_8));
                    }

                    int code = conn.getResponseCode();
                    InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    if (code < 200 || code >= 300 || stream == null) {
                        emitChatResult(reqId, false, "", "", "PC Satélite retornou HTTP " + code);
                        return;
                    }

                    String contentType = conn.getContentType() != null ? conn.getContentType().toLowerCase() : "";
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        if (contentType.contains("text/event-stream")) {
                            String line;
                            while (!cancelChat.get() && !disposed && (line = reader.readLine()) != null) {
                                String trimmed = line.trim();
                                if (!trimmed.startsWith("data:")) continue;
                                String body = trimmed.substring(5).trim();
                                if ("[DONE]".equals(body)) break;
                                JSONObject obj = new JSONObject(body);
                                if (obj.has("model")) modelOut = obj.optString("model", modelOut);
                                String delta = extractDelta(obj);
                                if (delta != null && !delta.isEmpty()) {
                                    fullText.append(delta);
                                    emitToken(reqId, delta);
                                }
                            }
                        } else {
                            StringBuilder raw = new StringBuilder();
                            String line;
                            while ((line = reader.readLine()) != null) raw.append(line);
                            JSONObject obj = new JSONObject(raw.toString());
                            if (obj.has("model")) modelOut = obj.optString("model", modelOut);
                            String content = extractDelta(obj);
                            if (content != null) fullText.append(content);
                        }
                    }

                    if (cancelChat.get()) {
                        emitChatResult(reqId, false, fullText.toString(), modelOut, "Cancelado.");
                    } else {
                        emitChatResult(reqId, true, fullText.toString(), modelOut, "");
                    }
                } catch (Exception error) {
                    emitChatResult(reqId, false, fullText.toString(), modelOut, error.getMessage());
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }

        private String extractDelta(JSONObject obj) {
            if (obj.has("delta") && obj.opt("delta") instanceof String) {
                return obj.optString("delta", "");
            }
            JSONArray choices = obj.optJSONArray("choices");
            if (choices != null && choices.length() > 0) {
                JSONObject c0 = choices.optJSONObject(0);
                if (c0 != null) {
                    JSONObject delta = c0.optJSONObject("delta");
                    if (delta != null && delta.has("content")) return delta.optString("content", "");
                    JSONObject msg = c0.optJSONObject("message");
                    if (msg != null && msg.has("content")) return msg.optString("content", "");
                }
            }
            return null;
        }

        private void emitPing(String reqId, boolean ok, int latencyMs, String message) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("reqId", reqId);
                payload.put("ok", ok);
                payload.put("latencyMs", latencyMs);
                payload.put("message", message != null ? message : "");
                try {
                    emit.invoke(bridge, "ping", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        private void emitToken(String reqId, String delta) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("reqId", reqId);
                payload.put("delta", delta);
                try {
                    emit.invoke(bridge, "token", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        private void emitChatResult(String reqId, boolean ok, String text, String model, String error) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("reqId", reqId);
                payload.put("ok", ok);
                payload.put("text", text != null ? text : "");
                payload.put("model", model != null ? model : "");
                payload.put("error", error != null ? error : "");
                try {
                    emit.invoke(bridge, "result", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void dispose() {
            disposed = true;
            cancelChat.set(true);
            stopMdnsDiscovery();
            netPool.shutdownNow();
        }
    }
}
