package com.superlooi.nsh;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.view.View;
import android.widget.FrameLayout;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

final class NixWelcomeSpeech {
    static void registerComponent(Activity activity) {
        FrameLayout root = activity.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!host.getClass().getName().equals("com.longbridge.nsh.NshView")) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    WelcomeView view = new WelcomeView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "setProp":
                                if ("caption".equals(a[0])) view.update(a[1] instanceof String ? (String) a[1] : "");
                                return null;
                            case "destroy": view.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            default: return "NixWelcomeSpeech";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixWelcomeSpeechFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory).invoke(host, "nix.WelcomeSpeech", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_welcome_component_register", error);
        }
    }

    private static final class WelcomeView extends View {
        private final Activity activity;
        private final Object context;
        private final Method emit;
        private TextToSpeech engine;
        private String caption = "";
        private Locale locale = Locale.forLanguageTag("pt-BR");
        private Locale appliedLocale;
        private long utterance;
        private boolean ready;
        private boolean disposed;

        WelcomeView(Activity activity, Object context) throws NoSuchMethodException {
            super(activity);
            this.activity = activity;
            this.context = context;
            emit = context.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            post(() -> {
                if (disposed || !isAttachedToWindow()) return;
                boolean fresh = false;
                try {
                    PackageInfo installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                    fresh = installed.firstInstallTime == installed.lastUpdateTime;
                } catch (PackageManager.NameNotFoundException ignored) { }
                try {
                    emit.invoke(context, "installation", Collections.singletonMap("fresh", fresh));
                } catch (ReflectiveOperationException error) {
                    throw new IllegalStateException("nix_welcome_installation", error);
                }
                play();
            });
        }

        @Override protected void onDetachedFromWindow() {
            if (engine != null) engine.stop();
            super.onDetachedFromWindow();
        }

        void update(String next) {
            if (disposed) return;
            String text = "";
            Locale target = locale;
            if (!next.isEmpty()) {
                try {
                    JSONObject packet = new JSONObject(next);
                    text = packet.optString("text");
                    target = Locale.forLanguageTag(packet.optString("locale", "pt-BR"));
                } catch (JSONException ignored) { }
            }
            if (caption.equals(text) && locale.equals(target)) return;
            caption = text;
            locale = target;
            play();
        }

        private void play() {
            if (disposed || !isAttachedToWindow()) return;
            if (caption.isEmpty()) {
                if (engine != null) engine.stop();
                return;
            }
            if (engine == null) {
                engine = new TextToSpeech(activity, result -> post(() -> {
                    if (disposed || result != TextToSpeech.SUCCESS || engine == null) return;
                    ready = true;
                    play();
                }));
            } else if (ready) {
                if (!locale.equals(appliedLocale)) {
                    Set<Voice> voices = engine.getVoices();
                    if (voices == null) return;
                    Voice selected = null;
                    for (Voice voice : voices) {
                        if (voice.isNetworkConnectionRequired() || !locale.getLanguage().equals(voice.getLocale().getLanguage())) continue;
                        if (selected == null) selected = voice;
                        if (locale.equals(voice.getLocale())) { selected = voice; break; }
                    }
                    if (selected == null || engine.setVoice(selected) != TextToSpeech.SUCCESS) return;
                    appliedLocale = locale;
                }
                engine.speak(caption, TextToSpeech.QUEUE_FLUSH, null, "nix-welcome-" + (++utterance));
            }
        }

        void dispose() {
            disposed = true;
            if (engine != null) {
                engine.stop();
                engine.shutdown();
            }
        }
    }
}
