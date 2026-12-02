package com.superlooi.nsh;

import android.app.Activity;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.util.Log;
import android.view.Surface;
import android.view.View;
import android.widget.FrameLayout;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;

/** Raw acceleration for gestures and the system gravity estimate for continuous gaze. */
final class MotionSensor {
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
                    MotionView view = new MotionView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "destroy": view.destroy(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            case "toString": return "NixMotionSensor";
                            default: return null;
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixMotionSensorFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                    .invoke(host, "nix.MotionSensor", value);
        } catch (ReflectiveOperationException failure) {
            throw new IllegalStateException("nix_motion_component_register", failure);
        }
    }

    private static final class MotionView extends View implements SensorEventListener {
        private final SensorManager manager;
        private final Sensor accelerometer;
        private final Sensor gravity;
        private final Object context;
        private final Method emit;
        private boolean listening;
        private boolean destroyed;
        private long lastSentNs;
        private long gravityNs;
        private float gravityX, gravityY, gravityZ;

        MotionView(Activity owner, Object context) throws NoSuchMethodException {
            super(owner);
            this.context = context;
            emit = context.getClass().getMethod("emit", String.class, Object.class);
            manager = (SensorManager) owner.getSystemService(Context.SENSOR_SERVICE);
            accelerometer = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            gravity = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_GRAVITY);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            updateListening();
        }

        @Override protected void onDetachedFromWindow() {
            stopListening();
            super.onDetachedFromWindow();
        }

        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            updateListening();
        }

        private void updateListening() {
            if (destroyed || !isAttachedToWindow() || getWindowVisibility() != View.VISIBLE) {
                stopListening();
            } else if (!listening && accelerometer != null) {
                lastSentNs = 0;
                gravityNs = 0;
                listening = manager.registerListener(this, accelerometer, 16_667);
                if (listening && gravity != null) manager.registerListener(this, gravity, 16_667);
            }
        }

        private void stopListening() {
            if (!listening) return;
            manager.unregisterListener(this);
            listening = false;
        }

        private void destroy() {
            destroyed = true;
            stopListening();
        }

        @Override public void onSensorChanged(SensorEvent event) {
            if (!listening) return;
            if (event.sensor.getType() == Sensor.TYPE_GRAVITY) {
                gravityX = event.values[0];
                gravityY = event.values[1];
                gravityZ = event.values[2];
                gravityNs = event.timestamp;
                return;
            }
            if (event.timestamp - lastSentNs < 15_000_000L || getDisplay() == null) return;
            lastSentNs = event.timestamp;
            int rotation = getDisplay().getRotation();
            Map<String, Object> sample = screenAxes(event.values[0], event.values[1], event.values[2], rotation);
            if (gravityNs != 0 && Math.abs(lastSentNs - gravityNs) <= 100_000_000L) {
                sample.put("gravity", screenAxes(gravityX, gravityY, gravityZ, rotation));
            }
            sample.put("ms", event.timestamp / 1_000_000.0);
            try {
                emit.invoke(context, "sample", sample);
            } catch (ReflectiveOperationException failure) {
                Log.e("NixMotion", "nix_motion_sample", failure);
                destroy();
            }
        }

        private static Map<String, Object> screenAxes(float rawX, float rawY, float z, int rotation) {
            float x = rawX, y = rawY;
            switch (rotation) {
                case Surface.ROTATION_90: x = rawY; y = -rawX; break;
                case Surface.ROTATION_180: x = -rawX; y = -rawY; break;
                case Surface.ROTATION_270: x = -rawY; y = rawX; break;
            }
            Map<String, Object> axes = new HashMap<>();
            axes.put("x", x);
            axes.put("y", y);
            axes.put("z", z);
            return axes;
        }

        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    }
}
