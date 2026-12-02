package com.superlooi.nsh;

import android.app.Activity;
import android.credentials.CredentialManager;
import android.credentials.CredentialOption;
import android.credentials.GetCredentialException;
import android.credentials.GetCredentialRequest;
import android.credentials.GetCredentialResponse;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.OutcomeReceiver;
import android.view.View;
import android.widget.FrameLayout;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.Collections;

/** Launches Android's account selector using Google's official credential option. */
final class GoogleCredential {
    static void registerComponent(Activity owner) {
        FrameLayout root = owner.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!host.getClass().getName().equals("com.longbridge.nsh.NshView")) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    Prompt prompt = new Prompt(owner, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return prompt;
                            case "setProp":
                                if ("clientId".equals(a[0]) && a[1] instanceof String) prompt.open((String) a[1]);
                                return null;
                            case "destroy": prompt.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            case "toString": return "NixGoogleCredential";
                            default: return null;
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixGoogleCredentialFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.GoogleCredential", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_google_component_register", error);
        }
    }

    private static final class Prompt extends View {
        private final Activity owner;
        private final Object context;
        private final Method emit;
        private final CancellationSignal cancel = new CancellationSignal();
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final Runnable timeout = () -> finish("error", "timeout");
        private boolean started;
        private boolean finished;

        Prompt(Activity owner, Object context) throws NoSuchMethodException {
            super(owner);
            this.owner = owner;
            this.context = context;
            emit = context.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void open(String clientId) {
            if (clientId.isEmpty() || started) return;
            started = true;
            owner.getWindow().getDecorView().post(() -> {
                if (cancel.isCanceled() || owner.isFinishing()) return;
                if (Build.VERSION.SDK_INT < 34) {
                    finish("error", "unsupported");
                } else {
                    try {
                        handler.postDelayed(timeout, 90_000);
                        Api34.request(owner, clientId, this);
                    } catch (RuntimeException | LinkageError error) {
                        finish("error", error.getClass().getSimpleName());
                    }
                }
            });
        }

        void finish(String key, String value) {
            if (finished) return;
            dispose();
            try {
                emit.invoke(context, "result", Collections.singletonMap(key, value));
            } catch (ReflectiveOperationException error) {
                throw new IllegalStateException("nix_google_result", error);
            }
        }

        void dispose() {
            finished = true;
            handler.removeCallbacks(timeout);
            cancel.cancel();
        }
    }

    private static final class Api34 {
        static void request(Activity owner, String clientId, Prompt prompt) {
            CredentialManager manager = owner.getSystemService(CredentialManager.class);
            if (manager == null) {
                prompt.finish("error", "unavailable");
                return;
            }
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).build();
            CredentialOption platformOption = new CredentialOption.Builder(
                option.getType(), option.getRequestData(), option.getCandidateQueryData())
                .setIsSystemProviderRequired(option.isSystemProviderRequired())
                .setAllowedProviders(option.getAllowedProviders())
                .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder(new Bundle())
                .addCredentialOption(platformOption).build();
            manager.getCredential(owner, request, prompt.cancel, owner.getMainExecutor(),
                new OutcomeReceiver<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse response) {
                        try {
                            if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(response.getCredential().getType())) {
                                prompt.finish("error", "unavailable");
                                return;
                            }
                            GoogleIdTokenCredential result = GoogleIdTokenCredential.createFrom(response.getCredential().getData());
                            prompt.finish("token", result.getIdToken());
                        } catch (RuntimeException error) {
                            prompt.finish("error", error.getClass().getSimpleName());
                        }
                    }
                    @Override public void onError(GetCredentialException error) {
                        prompt.finish("error", GetCredentialException.TYPE_USER_CANCELED.equals(error.getType()) ? "cancelled" : error.getType());
                    }
                });
        }
    }
}
