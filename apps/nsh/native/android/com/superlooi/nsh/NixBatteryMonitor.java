package com.superlooi.nsh;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;

/** Observa nível e estado de carregamento da bateria do aparelho via broadcast sticky do Android. */
final class NixBatteryMonitor {
    static void registerComponent(Activity activity) {
        FrameLayout content = activity.findViewById(android.R.id.content);
        if (content == null || content.getChildCount() == 0) return;
        View host = content.getChildAt(0);
        if (!host.getClass().getName().equals("com.longbridge.nsh.NshView")) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    BatteryView view = new BatteryView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "destroy": view.destroy(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            case "toString": return "NixBatteryMonitor";
                            default: return null;
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixBatteryMonitorFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                    .invoke(host, "nix.BatteryMonitor", value);
        } catch (ReflectiveOperationException failure) {
            throw new IllegalStateException("nix_battery_component_register", failure);
        }
    }

    private static final class BatteryView extends View {
        private final Context appContext;
        private final Object context;
        private final Method emit;
        private boolean registered;
        private boolean destroyed;
        private int lastLevel = -1;
        private boolean lastCharging;
        private boolean lastFull;
        private String lastPlugged = "";

        private final BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                if (intent != null) dispatch(intent);
            }
        };

        BatteryView(Activity owner, Object context) throws NoSuchMethodException {
            super(owner);
            this.appContext = owner.getApplicationContext();
            this.context = context;
            this.emit = context.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            updateRegistration();
        }

        @Override protected void onDetachedFromWindow() {
            unregister();
            super.onDetachedFromWindow();
        }

        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            updateRegistration();
        }

        private void updateRegistration() {
            if (destroyed || !isAttachedToWindow() || getWindowVisibility() != View.VISIBLE) {
                unregister();
                return;
            }
            if (registered) return;
            IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent sticky;
            if (Build.VERSION.SDK_INT >= 33) {
                sticky = appContext.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                sticky = appContext.registerReceiver(receiver, filter);
            }
            registered = true;
            if (sticky != null) dispatch(sticky);
        }

        private void unregister() {
            if (!registered) return;
            try {
                appContext.unregisterReceiver(receiver);
            } catch (IllegalArgumentException ignored) {
            }
            registered = false;
        }

        private void destroy() {
            destroyed = true;
            unregister();
        }

        private void dispatch(Intent intent) {
            if (destroyed) return;
            int rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            if (rawLevel < 0 || scale <= 0) return;
            int level = Math.max(0, Math.min(100, Math.round((rawLevel * 100f) / scale)));
            int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN);
            int pluggedRaw = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            boolean pluggedIn = pluggedRaw != 0;
            boolean full = pluggedIn && (status == BatteryManager.BATTERY_STATUS_FULL || level >= 100);
            boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || pluggedIn;
            String plugged;
            if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_WIRELESS) != 0) plugged = "wireless";
            else if ((pluggedRaw & 8) != 0) plugged = "dock";
            else if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_AC) != 0) plugged = "ac";
            else if ((pluggedRaw & BatteryManager.BATTERY_PLUGGED_USB) != 0) plugged = "usb";
            else plugged = "none";

            if (level == lastLevel && charging == lastCharging && full == lastFull && plugged.equals(lastPlugged)) {
                return;
            }
            lastLevel = level;
            lastCharging = charging;
            lastFull = full;
            lastPlugged = plugged;

            Map<String, Object> payload = new HashMap<>();
            payload.put("level", level);
            payload.put("charging", charging);
            payload.put("full", full);
            payload.put("plugged", plugged);
            payload.put("ms", (double) SystemClock.elapsedRealtime());
            try {
                emit.invoke(context, "change", payload);
            } catch (ReflectiveOperationException failure) {
                Log.e("NixBattery", "nix_battery_emit", failure);
                destroy();
            }
        }
    }
}
