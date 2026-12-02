package com.superlooi.nsh;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Captures stylus input and exports only the ink board, never the screen. */
final class NixSketchPad extends View {
    private static final int WIDTH = 896;
    private static final int HEIGHT = 504;
    private final Object bridge;
    private final Method emit;
    private final boolean supported;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArrayList<Stroke> strokes = new ArrayList<>();
    private Stroke active;
    private int pointer = -1;
    private int samples;
    private long lastGaze;
    private long eraseAt;
    private boolean locked;

    static void registerComponent(Activity owner) {
        FrameLayout root = owner.findViewById(android.R.id.content);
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
                        NixSketchPad pad = new NixSketchPad(owner, args[0]);
                        return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (c, m, a) -> {
                            switch (m.getName()) {
                                case "view": return pad;
                                case "setProp":
                                    if ("command".equals(a[0]) && a[1] instanceof String) pad.command((String) a[1]);
                                    return null;
                                case "hashCode": return System.identityHashCode(c);
                                case "equals": return c == a[0];
                                case "toString": return "NixSketchPad";
                                default: return null;
                            }
                        });
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    default: return "NixSketchPadFactory";
                }
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                    .invoke(host, "nix.SketchPad", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_sketch_register", error);
        }
    }

    private NixSketchPad(Activity owner, Object bridge) throws NoSuchMethodException {
        super(owner);
        this.bridge = bridge;
        emit = bridge.getClass().getMethod("emit", String.class, Object.class);
        supported = "samsung".equalsIgnoreCase(Build.MANUFACTURER)
                && owner.getPackageManager().hasSystemFeature("com.sec.feature.spen_usp");
        setContentDescription("S Pen");
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        post(() -> {
            if (isAttachedToWindow()) send("support", Collections.singletonMap("available", supported));
        });
    }

    private void send(String name, Object payload) {
        try {
            emit.invoke(bridge, name, payload);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_sketch_" + name, error);
        }
    }

    private float scale() { return Math.max(.001f, Math.min(getWidth() / (float) WIDTH, getHeight() / (float) HEIGHT)); }
    private float left() { return (getWidth() - WIDTH * scale()) / 2; }
    private float top() { return (getHeight() - HEIGHT * scale()) / 2; }
    private float x(float viewX) { return Math.max(0, Math.min(WIDTH, (viewX - left()) / scale())); }
    private float y(float viewY) { return Math.max(0, Math.min(HEIGHT, (viewY - top()) / scale())); }

    private boolean stylus(MotionEvent event, int index) {
        return event.getToolType(index) == MotionEvent.TOOL_TYPE_STYLUS;
    }

    @Override public boolean onHoverEvent(MotionEvent event) {
        if (!supported || locked || !stylus(event, 0)) return super.onHoverEvent(event);
        if (event.getActionMasked() == MotionEvent.ACTION_HOVER_EXIT) {
            sendGaze(WIDTH / 2f, HEIGHT / 2f, true);
        } else {
            sendGaze(x(event.getX()), y(event.getY()), false);
        }
        return true;
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        if (!supported) return false;
        if (locked) return true;
        int action = event.getActionMasked();
        int index = event.getActionIndex();
        if ((action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN)
                && pointer < 0 && stylus(event, index) && strokes.size() < 384 && samples < 22000) {
            pointer = event.getPointerId(index);
            active = new Stroke(x(event.getX(index)), y(event.getY(index)), event.getPressure(index));
            strokes.add(active);
            changed();
        }
        if (active == null) return true;
        int penIndex = event.findPointerIndex(pointer);
        if (action == MotionEvent.ACTION_CANCEL || penIndex < 0) {
            samples -= active.segments;
            strokes.remove(active);
            finishStroke();
        } else if (action == MotionEvent.ACTION_MOVE) {
            for (int history = 0; history < event.getHistorySize(); history++) {
                append(x(event.getHistoricalX(penIndex, history)), y(event.getHistoricalY(penIndex, history)));
            }
            append(x(event.getX(penIndex)), y(event.getY(penIndex)));
            invalidate();
        } else if ((action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_POINTER_UP) && index == penIndex) {
            append(x(event.getX(penIndex)), y(event.getY(penIndex)));
            finishStroke();
        }
        if (penIndex >= 0 && action != MotionEvent.ACTION_CANCEL) {
            sendGaze(x(event.getX(penIndex)), y(event.getY(penIndex)), false);
        }
        return true;
    }

    private void append(float inkX, float inkY) {
        if (samples >= 22000) return;
        if (active.append(inkX, inkY)) samples++;
    }

    private void finishStroke() {
        active = null;
        pointer = -1;
        changed();
    }

    private void sendGaze(float inkX, float inkY, boolean force) {
        long now = SystemClock.uptimeMillis();
        if (!force && now - lastGaze < 30) return;
        lastGaze = now;
        Map<String, Object> position = new HashMap<>();
        position.put("x", inkX / WIDTH);
        position.put("y", inkY / HEIGHT);
        send("gaze", position);
    }

    private void changed() {
        invalidate();
        send("ink", Collections.singletonMap("hasInk", !strokes.isEmpty()));
    }

    private void command(String value) {
        if (!supported) return;
        String action = value.split(":", 2)[0];
        switch (action) {
            case "analyze":
                if (strokes.isEmpty() || locked) return;
                locked = true;
                finishStroke();
                Bitmap image = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888);
                try {
                    Canvas canvas = new Canvas(image);
                    canvas.drawColor(Color.WHITE);
                    drawInk(canvas, Color.BLACK);
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    if (!image.compress(Bitmap.CompressFormat.PNG, 100, bytes)) {
                        send("snapshot", Collections.singletonMap("png", ""));
                    } else {
                        send("snapshot", Collections.singletonMap("png", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)));
                    }
                } finally {
                    image.recycle();
                }
                break;
            case "unlock":
                locked = false;
                break;
            case "undo":
                if (locked || strokes.isEmpty()) return;
                samples -= strokes.remove(strokes.size() - 1).segments;
                finishStroke();
                break;
            case "erase":
                if (strokes.isEmpty()) return;
                locked = true;
                eraseAt = SystemClock.uptimeMillis() + 650;
                postInvalidateOnAnimation();
                break;
            case "clear":
                clear();
                break;
        }
    }

    private void clear() {
        strokes.clear();
        samples = 0;
        locked = false;
        eraseAt = 0;
        finishStroke();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        canvas.save();
        canvas.translate(left(), top());
        canvas.scale(scale(), scale());
        canvas.clipRect(0, 0, WIDTH, HEIGHT);
        canvas.drawColor(0xff141923);
        long eraseStart = eraseAt;
        float progress = eraseStart == 0 ? 0 : (SystemClock.uptimeMillis() - eraseStart) / 760f;
        if (progress >= 1) {
            clear();
        } else if (progress > 0) {
            float edge = WIDTH * progress * progress * (3 - 2 * progress);
            canvas.save();
            canvas.clipRect(edge, 0, WIDTH, HEIGHT);
            drawInk(canvas, 0xffeef1ff);
            canvas.restore();
            drawEraser(canvas, edge, HEIGHT / 2f + 54 * (float) Math.sin(progress * 14));
        } else {
            drawInk(canvas, 0xffeef1ff);
        }
        canvas.restore();
        if (eraseAt != 0) postInvalidateOnAnimation();
    }

    private void drawInk(Canvas canvas, int color) {
        paint.setColor(color);
        for (Stroke stroke : strokes) {
            paint.setStrokeWidth(stroke.width);
            paint.setStyle(Paint.Style.STROKE);
            if (stroke.segments > 0) canvas.drawPath(stroke.path, paint);
            else {
                paint.setStyle(Paint.Style.FILL);
                canvas.drawCircle(stroke.x, stroke.y, stroke.width / 2, paint);
            }
        }
    }

    private void drawEraser(Canvas canvas, float x, float y) {
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate(-24);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xfff997ad);
        canvas.drawRoundRect(-30, -15, 30, 15, 7, 7, paint);
        paint.setColor(0xfffbe9ec);
        canvas.drawRoundRect(3, -15, 30, 15, 7, 7, paint);
        canvas.restore();
    }

    private static final class Stroke {
        final Path path = new Path();
        final float width;
        float x, y;
        int segments;

        Stroke(float x, float y, float pressure) {
            this.x = x;
            this.y = y;
            width = 3 + 5 * Math.max(0, Math.min(1, pressure));
            path.moveTo(x, y);
        }

        boolean append(float nextX, float nextY) {
            if (Math.abs(x - nextX) + Math.abs(y - nextY) < .5f) return false;
            path.lineTo(nextX, nextY);
            x = nextX;
            y = nextY;
            segments++;
            return true;
        }
    }
}
