package com.superlooi.nsh;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.StatFs;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.IOException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Telemetria somente leitura de hardware, energia, temperatura e backends de IA
 * para o painel de diagnóstico, NIX Power Manager e NIX Thermal Manager.
 *
 * Regras de segurança:
 * - Apenas consultas somente leitura; nunca modifica limites térmicos ou elétricos.
 * - Métricas indisponíveis retornam null (nunca valores simulados).
 */
public final class NixHardwareTelemetry extends View {
    private static final String TAG = "NixHwTelemetry";
    private static final long MIN_INTERVAL_MS = 2000L;
    private static final long DEFAULT_INTERVAL_MS = 5000L;

    private final Context appContext;
    private final Object bridge;
    private final Method emit;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile boolean destroyed;
    private boolean polling;
    private long intervalMs = DEFAULT_INTERVAL_MS;

    private final Runnable pollTask = new Runnable() {
        @Override public void run() {
            if (destroyed || !polling) return;
            collectAsync();
            mainHandler.postDelayed(this, intervalMs);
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
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (p, method, args) -> {
                switch (method.getName()) {
                    case "create":
                        NixHardwareTelemetry view = new NixHardwareTelemetry(activity, args[0]);
                        return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (c, m, a) -> {
                            switch (m.getName()) {
                                case "view": return view;
                                case "setProp":
                                    if ("intervalMs".equals(a[0]) && a[1] instanceof Number) {
                                        view.setIntervalMs(((Number) a[1]).longValue());
                                    } else if ("refresh".equals(a[0])) {
                                        view.collectAsync();
                                    }
                                    return null;
                                case "destroy": view.destroy(); return null;
                                case "hashCode": return System.identityHashCode(c);
                                case "equals": return c == a[0];
                                default: return "NixHardwareTelemetry";
                            }
                        });
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    default: return "NixHardwareTelemetryFactory";
                }
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.HardwareTelemetry", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_hw_telemetry_register", error);
        }
    }

    private NixHardwareTelemetry(Activity activity, Object bridge) throws NoSuchMethodException {
        super(activity);
        this.appContext = activity.getApplicationContext();
        this.bridge = bridge;
        this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    private void setIntervalMs(long ms) {
        if (ms <= 0) {
            stopPolling();
            return;
        }
        this.intervalMs = Math.max(MIN_INTERVAL_MS, ms);
        if (isAttachedToWindow() && getWindowVisibility() == View.VISIBLE) {
            startPolling();
        }
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        startPolling();
    }

    @Override protected void onDetachedFromWindow() {
        stopPolling();
        super.onDetachedFromWindow();
    }

    @Override protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility == View.VISIBLE && isAttachedToWindow()) startPolling();
        else stopPolling();
    }

    private void startPolling() {
        if (destroyed || polling) return;
        polling = true;
        mainHandler.removeCallbacks(pollTask);
        mainHandler.post(pollTask);
    }

    private void stopPolling() {
        polling = false;
        mainHandler.removeCallbacks(pollTask);
    }

    private void destroy() {
        destroyed = true;
        stopPolling();
        worker.shutdownNow();
    }

    private void collectAsync() {
        if (destroyed) return;
        worker.execute(() -> {
            if (destroyed) return;
            Map<String, Object> snapshot = collectSnapshot();
            mainHandler.post(() -> {
                if (destroyed) return;
                try {
                    emit.invoke(bridge, "snapshot", snapshot);
                } catch (ReflectiveOperationException failure) {
                    Log.e(TAG, "nix_hw_telemetry_emit", failure);
                    destroy();
                }
            });
        });
    }

    private Map<String, Object> collectSnapshot() {
        Map<String, Object> out = new HashMap<>();
        out.put("timestampMs", (double) System.currentTimeMillis());
        out.put("uptimeMs", (double) SystemClock.elapsedRealtime());
        out.put("deviceModel", Build.MODEL);
        out.put("deviceManufacturer", Build.MANUFACTURER);
        out.put("deviceBoard", Build.BOARD);
        out.put("deviceHardware", Build.HARDWARE);
        if (Build.VERSION.SDK_INT >= 31) {
            out.put("socModel", Build.SOC_MODEL);
            out.put("socManufacturer", Build.SOC_MANUFACTURER);
        }
        String[] abis = Build.SUPPORTED_ABIS;
        out.put("primaryAbi", (abis != null && abis.length > 0) ? abis[0] : null);
        out.put("cpuArch", System.getProperty("os.arch"));
        String pkg = appContext.getPackageName();
        out.put("packageName", pkg);
        out.put("edition", (pkg != null && pkg.endsWith(".universal")) ? "universal" : "npu");
        out.put("androidSdk", Build.VERSION.SDK_INT);
        out.put("androidRelease", Build.VERSION.RELEASE);
        out.put("oneUiVersion", resolveOneUiVersion());

        collectPower(out);
        collectThermal(out);
        collectCpuGpu(out);
        collectMemoryStorage(out);
        collectNetwork(out);
        collectBackends(out);
        return out;
    }

    private static String resolveOneUiVersion() {
        try {
            int sem = Build.VERSION.class.getField("SEM_PLATFORM_INT").getInt(null);
            if (sem >= 90000) {
                int major = (sem - 90000) / 10000;
                int minor = ((sem - 90000) % 10000) / 100;
                return major + "." + minor;
            }
        } catch (Throwable ignored) { }
        return null;
    }

    private void collectNetwork(Map<String, Object> out) {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                out.put("networkConnected", null);
                out.put("networkTransport", null);
                return;
            }
            Network active = cm.getActiveNetwork();
            NetworkCapabilities caps = active != null ? cm.getNetworkCapabilities(active) : null;
            if (caps == null) {
                out.put("networkConnected", false);
                out.put("networkTransport", "none");
                return;
            }
            boolean hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            String transport = "other";
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) transport = "wifi";
            else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) transport = "cellular";
            else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) transport = "ethernet";
            out.put("networkConnected", hasInternet);
            out.put("networkTransport", transport);
        } catch (RuntimeException ignored) {
            out.put("networkConnected", null);
            out.put("networkTransport", null);
        }
    }

    private void collectPower(Map<String, Object> out) {
        IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        Intent intent = Build.VERSION.SDK_INT >= 33
            ? appContext.registerReceiver(null, filter, Context.RECEIVER_NOT_EXPORTED)
            : appContext.registerReceiver(null, filter);

        Integer androidPercent = null;
        Integer voltageMv = null;
        Double batteryTempC = null;
        boolean thermistorValid = false;
        boolean charging = false;
        String plugged = "none";

        if (intent != null) {
            int rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            if (rawLevel >= 0 && scale > 0) {
                androidPercent = Math.max(0, Math.min(100, Math.round((rawLevel * 100f) / scale)));
            }
            int v = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1);
            if (v > 0) voltageMv = v;

            int rawTemp = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
            if (rawTemp != Integer.MIN_VALUE) {
                double tc = rawTemp / 10.0;
                batteryTempC = tc;
                // Leituras <= -10 °C (ex.: -20,0 °C no S23 Ultra sem NTC) indicam termistor ausente/aberto.
                thermistorValid = (tc > -10.0 && tc < 95.0);
            }
            int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN);
            int pluggedRaw = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            charging = (status == BatteryManager.BATTERY_STATUS_CHARGING || pluggedRaw != 0);
            if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_WIRELESS) != 0) plugged = "wireless";
            else if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_AC) != 0) plugged = "ac";
            else if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_USB) != 0) plugged = "usb";
        }

        BatteryManager bm = (BatteryManager) appContext.getSystemService(Context.BATTERY_SERVICE);
        Long currentNowUa = null;
        Long currentAvgUa = null;
        Long chargeCounterUah = null;
        if (bm != null) {
            long cn = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
            if (cn != Long.MIN_VALUE && cn != Integer.MIN_VALUE) currentNowUa = cn;
            long ca = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE);
            if (ca != Long.MIN_VALUE && ca != Integer.MIN_VALUE) currentAvgUa = ca;
            long cc = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
            if (cc != Long.MIN_VALUE && cc > 0) chargeCounterUah = cc;
        }

        Double powerWatts = null;
        if (voltageMv != null && currentNowUa != null) {
            // Alguns aparelhos Samsung reportam corrente em mA ou uA; normaliza heuristica somente se > 15000 uA.
            double amps = Math.abs(currentNowUa) > 15000L ? (Math.abs(currentNowUa) / 1_000_000.0) : (Math.abs(currentNowUa) / 1_000.0);
            powerWatts = (voltageMv / 1000.0) * amps;
        }

        out.put("androidBatteryPercent", androidPercent);
        out.put("batteryVoltageMv", voltageMv);
        out.put("batteryTempC", batteryTempC);
        out.put("batteryThermistorValid", thermistorValid);
        out.put("batteryCurrentNowRaw", currentNowUa);
        out.put("batteryCurrentAvgRaw", currentAvgUa);
        out.put("batteryChargeCounterUah", chargeCounterUah);
        out.put("powerWatts", powerWatts);
        out.put("batteryCharging", charging);
        out.put("batteryPlugged", plugged);
    }

    private void collectThermal(Map<String, Object> out) {
        PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
        Integer thermalStatus = null;
        Double thermalHeadroom = null;
        if (pm != null && Build.VERSION.SDK_INT >= 29) {
            thermalStatus = pm.getCurrentThermalStatus();
            if (Build.VERSION.SDK_INT >= 30) {
                float hr = pm.getThermalHeadroom(10);
                if (!Float.isNaN(hr) && !Float.isInfinite(hr)) {
                    thermalHeadroom = (double) hr;
                }
            }
        }
        out.put("thermalStatus", thermalStatus);
        out.put("thermalHeadroom", thermalHeadroom);

        Double cpuMax = null;
        Double gpuMax = null;
        Double npuMax = null;
        Double ddrTemp = null;
        File thermalDir = new File("/sys/class/thermal");
        File[] zones = thermalDir.listFiles();
        if (zones != null) {
            for (File zone : zones) {
                if (!zone.getName().startsWith("thermal_zone")) continue;
                String type = readTrimmed(new File(zone, "type"));
                Long raw = readLong(new File(zone, "temp"));
                if (type == null || raw == null || raw <= -100000L) continue;
                double c = raw > 1000L ? (raw / 1000.0) : (double) raw;
                if (c < -50.0 || c > 130.0) continue;
                String lower = type.toLowerCase(Locale.ROOT);
                if (lower.startsWith("cpuss") || lower.startsWith("cpu-")) {
                    cpuMax = (cpuMax == null || c > cpuMax) ? c : cpuMax;
                } else if (lower.startsWith("gpuss")) {
                    gpuMax = (gpuMax == null || c > gpuMax) ? c : gpuMax;
                } else if (lower.startsWith("nspss") || lower.contains("npu")) {
                    npuMax = (npuMax == null || c > npuMax) ? c : npuMax;
                } else if (lower.equals("ddr")) {
                    ddrTemp = c;
                }
            }
        }
        out.put("cpuTempC", cpuMax);
        out.put("gpuTempC", gpuMax);
        out.put("npuTempC", npuMax);
        out.put("ddrTempC", ddrTemp);
    }

    private void collectCpuGpu(Map<String, Object> out) {
        int cores = Runtime.getRuntime().availableProcessors();
        out.put("cpuCores", cores);
        Long primeInfoMax = readLong(new File("/sys/devices/system/cpu/cpu" + Math.max(0, cores - 1) + "/cpufreq/cpuinfo_max_freq"));
        Long primeScalingMax = readLong(new File("/sys/devices/system/cpu/cpu" + Math.max(0, cores - 1) + "/cpufreq/scaling_max_freq"));
        out.put("cpuPrimeInfoMaxKhz", primeInfoMax);
        out.put("cpuPrimeScalingMaxKhz", primeScalingMax);
        Double cpuThrottleRatio = (primeInfoMax != null && primeInfoMax > 0 && primeScalingMax != null)
            ? ((double) primeScalingMax / (double) primeInfoMax) : null;
        out.put("cpuThrottleRatio", cpuThrottleRatio);

        out.put("gpuModel", readTrimmed(new File("/sys/class/kgsl/kgsl-3d0/gpu_model")));
        out.put("gpuClockMhz", readLong(new File("/sys/class/kgsl/kgsl-3d0/clock_mhz")));
        out.put("gpuMaxClockMhz", readLong(new File("/sys/class/kgsl/kgsl-3d0/max_clock_mhz")));
        out.put("gpuThermalPwrLevel", readLong(new File("/sys/class/kgsl/kgsl-3d0/thermal_pwrlevel")));
        String busyRaw = readTrimmed(new File("/sys/class/kgsl/kgsl-3d0/gpu_busy_percentage"));
        Integer gpuBusy = null;
        if (busyRaw != null) {
            try {
                gpuBusy = Integer.parseInt(busyRaw.replace("%", "").trim());
            } catch (NumberFormatException ignored) { }
        }
        out.put("gpuBusyPercent", gpuBusy);
    }

    private void collectMemoryStorage(Map<String, Object> out) {
        ActivityManager am = (ActivityManager) appContext.getSystemService(Context.ACTIVITY_SERVICE);
        if (am != null) {
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            out.put("ramTotalMb", (double) (mi.totalMem / (1024L * 1024L)));
            out.put("ramAvailMb", (double) (mi.availMem / (1024L * 1024L)));
            out.put("ramLowMemory", mi.lowMemory);
        }
        try {
            StatFs stat = new StatFs(Environment.getDataDirectory().getPath());
            double totalGb = (double) stat.getTotalBytes() / (1024.0 * 1024.0 * 1024.0);
            double availGb = (double) stat.getAvailableBytes() / (1024.0 * 1024.0 * 1024.0);
            out.put("storageTotalGb", totalGb);
            out.put("storageAvailGb", availGb);
            out.put("storageUsedGb", Math.max(0.0, totalGb - availGb));
        } catch (RuntimeException ignored) { }
        try {
            long modelsBytes = 0L;
            int nixFiles = 0;
            File extFiles = appContext.getExternalFilesDir(null);
            if (extFiles != null && extFiles.isDirectory()) {
                File modelsDir = new File(extFiles, "models");
                modelsBytes += sumDirBytes(modelsDir, 3);
                nixFiles += countFiles(extFiles, 3);
            }
            File intModels = new File(appContext.getFilesDir(), "models");
            modelsBytes += sumDirBytes(intModels, 3);
            out.put("modelsStorageMb", (double) modelsBytes / (1024.0 * 1024.0));
            out.put("nixFilesCount", nixFiles);
        } catch (RuntimeException ignored) { }
    }

    private static long sumDirBytes(File dir, int depth) {
        if (dir == null || !dir.isDirectory() || depth < 0) return 0L;
        File[] children = dir.listFiles();
        if (children == null) return 0L;
        long total = 0L;
        for (File f : children) {
            if (f.isFile()) total += f.length();
            else if (f.isDirectory()) total += sumDirBytes(f, depth - 1);
        }
        return total;
    }

    private static int countFiles(File dir, int depth) {
        if (dir == null || !dir.isDirectory() || depth < 0) return 0;
        File[] children = dir.listFiles();
        if (children == null) return 0;
        int count = 0;
        for (File f : children) {
            if (f.isFile()) count++;
            else if (f.isDirectory()) count += countFiles(f, depth - 1);
        }
        return count;
    }

    private void collectBackends(Map<String, Object> out) {
        String nativeDir = appContext.getApplicationInfo().nativeLibraryDir;
        boolean cdspLib = new File("/vendor/lib64/libcdsprpc.so").exists();
        boolean cdspDev = new File("/dev/adsprpc-smd").exists() || new File("/dev/adsprpc-smd-secure").exists();
        boolean hexBundled = new File(nativeDir, "libggml-hexagon.so").exists();
        boolean htpV73Bundled = new File(nativeDir, "libggml-htp-v73.so").exists();
        boolean oclBundled = new File(nativeDir, "libggml-opencl.so").exists();
        boolean uniCpuBundled = new File(nativeDir, "libggml-cpu-android_armv8.0_1.so").exists()
            || new File(nativeDir, "libggml-cpu.so").exists();
        out.put("backendOpenClAvailable", new File("/vendor/lib64/libOpenCL.so").exists());
        out.put("backendVulkanAvailable", new File("/vendor/lib64/hw/vulkan.adreno.so").exists() || new File("/system/lib64/libvulkan.so").exists());
        out.put("backendCdspRpcLibPresent", cdspLib);
        out.put("backendHexagonRpcAvailable", cdspLib && cdspDev);
        out.put("backendHexagonBundled", hexBundled);
        out.put("backendHexagonHtpV73Bundled", htpV73Bundled);
        out.put("backendOpenClBundled", oclBundled);
        out.put("backendUniversalCpuBundled", uniCpuBundled);
        out.put("backendQnnHtpBundled", new File(nativeDir, "libQnnHtp.so").exists());
        out.put(
            "backendLlamaBundled",
            new File(nativeDir, "libnix_server.so").exists()
                || new File(nativeDir, "libllama.so").exists()
                || new File(nativeDir, "libmtmd.so").exists()
                || new File(nativeDir, "libnix_completion.so").exists()
        );
    }

    private static String readTrimmed(File file) {
        if (!file.canRead()) return null;
        try (BufferedReader br = new BufferedReader(new FileReader(file))) {
            String line = br.readLine();
            return line != null ? line.trim() : null;
        } catch (IOException ignored) {
            return null;
        }
    }

    private static Long readLong(File file) {
        String s = readTrimmed(file);
        if (s == null || s.isEmpty()) return null;
        try {
            return Long.parseLong(s);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }
}
