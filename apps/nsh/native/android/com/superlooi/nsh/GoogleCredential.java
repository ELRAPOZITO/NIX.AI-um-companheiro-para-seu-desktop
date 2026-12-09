package com.superlooi.nsh;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.credentials.ClearCredentialStateException;
import android.credentials.ClearCredentialStateRequest;
import android.credentials.CredentialManager;
import android.credentials.CredentialOption;
import android.credentials.GetCredentialException;
import android.credentials.GetCredentialRequest;
import android.credentials.GetCredentialResponse;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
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
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Native Android Credential Manager bridge for Sign in with Google.
 *
 * Supports:
 * - action="signin" (default when clientId is set): official GetSignInWithGoogleOption selector
 * - action="clear": clears Credential Manager state on sign-out / account switch
 * - action="probe": emits read-only device diagnostics (SDK, Play Services, network, signing cert SHA-1/SHA-256)
 *
 * Never logs tokens or secrets.
 */
final class GoogleCredential {
    private static final String GMS_PACKAGE = "com.google.android.gms";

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
                                if (a[0] instanceof String) {
                                    prompt.setProp((String) a[0], a[1]);
                                }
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
        private final Runnable timeout = () -> finishError("timeout", "Account selector did not respond within 90s");
        private String pendingClientId = "";
        private String pendingAction = "";
        private boolean started;
        private boolean finished;
        private boolean scheduled;

        Prompt(Activity owner, Object context) throws NoSuchMethodException {
            super(owner);
            this.owner = owner;
            this.context = context;
            emit = context.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void setProp(String name, Object value) {
            if ("clientId".equals(name) && value instanceof String) {
                pendingClientId = ((String) value).trim();
                scheduleDispatch();
            } else if ("action".equals(name) && value instanceof String) {
                pendingAction = ((String) value).trim().toLowerCase(Locale.US);
                scheduleDispatch();
            }
        }

        private void scheduleDispatch() {
            if (started || scheduled || finished) return;
            scheduled = true;
            owner.getWindow().getDecorView().post(() -> {
                scheduled = false;
                if (started || finished || cancel.isCanceled() || owner.isFinishing()) return;
                String action = pendingAction.isEmpty() ? "signin" : pendingAction;
                if ("probe".equals(action)) {
                    started = true;
                    emitProbe();
                    return;
                }
                if ("clear".equals(action)) {
                    started = true;
                    runClearState();
                    return;
                }
                if (pendingClientId.isEmpty()) return;
                started = true;
                runSignIn(pendingClientId);
            });
        }

        private void emitProbe() {
            Map<String, Object> payload = new HashMap<>();
            payload.put("sdkInt", Build.VERSION.SDK_INT);
            payload.put("packageName", owner.getPackageName());
            payload.put("networkOnline", isNetworkOnline(owner));
            GmsStatus gms = inspectGms(owner);
            payload.put("gmsInstalled", gms.installed);
            payload.put("gmsEnabled", gms.enabled);
            payload.put("gmsVersionName", gms.versionName);
            boolean cmAvailable = Build.VERSION.SDK_INT >= 34 && Api34.hasManager(owner);
            payload.put("credentialManagerAvailable", cmAvailable);
            CertHashes certs = readSigningCerts(owner);
            payload.put("signingCertSha1", certs.sha1);
            payload.put("signingCertSha256", certs.sha256);
            emitEvent("probe", payload);
        }

        private void runClearState() {
            if (Build.VERSION.SDK_INT < 34) {
                Map<String, Object> ok = new HashMap<>();
                ok.put("cleared", true);
                finishResult(ok);
                return;
            }
            try {
                handler.postDelayed(timeout, 15_000);
                Api34.clearState(owner, this);
            } catch (RuntimeException | LinkageError error) {
                Map<String, Object> ok = new HashMap<>();
                ok.put("cleared", false);
                ok.put("error", error.getClass().getSimpleName());
                finishResult(ok);
            }
        }

        private void runSignIn(String clientId) {
            if (!isNetworkOnline(owner)) {
                finishError("offline", "No validated internet connection detected");
                return;
            }
            GmsStatus gms = inspectGms(owner);
            if (!gms.installed || !gms.enabled) {
                finishError("gms_unavailable", gms.installed ? "Google Play Services disabled" : "Google Play Services not installed");
                return;
            }
            if (Build.VERSION.SDK_INT < 34) {
                finishError("android_below_14", "Android API " + Build.VERSION.SDK_INT + " (< 34)");
                return;
            }
            try {
                handler.postDelayed(timeout, 90_000);
                Api34.request(owner, clientId, this);
            } catch (RuntimeException | LinkageError error) {
                finishError("service_unavailable", sanitizeDetail(error.getClass().getSimpleName() + ": " + error.getMessage()));
            }
        }

        void finishToken(String idToken, String displayName, String email, String photoUrl) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("token", idToken);
            if (displayName != null && !displayName.isEmpty()) payload.put("displayName", displayName);
            if (email != null && !email.isEmpty()) payload.put("email", email);
            if (photoUrl != null && !photoUrl.isEmpty()) payload.put("photoUrl", photoUrl);
            finishResult(payload);
        }

        void finishError(String code, String detail) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("error", code);
            if (detail != null && !detail.isEmpty()) payload.put("detail", sanitizeDetail(detail));
            finishResult(payload);
        }

        void finishResult(Map<String, Object> payload) {
            if (finished) return;
            dispose();
            emitEvent("result", payload);
        }

        private void emitEvent(String eventName, Map<String, Object> payload) {
            try {
                emit.invoke(context, eventName, payload);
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

    private static final class GmsStatus {
        final boolean installed;
        final boolean enabled;
        final String versionName;

        GmsStatus(boolean installed, boolean enabled, String versionName) {
            this.installed = installed;
            this.enabled = enabled;
            this.versionName = versionName;
        }
    }

    private static final class CertHashes {
        final String sha1;
        final String sha256;

        CertHashes(String sha1, String sha256) {
            this.sha1 = sha1;
            this.sha256 = sha256;
        }
    }

    private static GmsStatus inspectGms(Context ctx) {
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageInfo(GMS_PACKAGE, 0);
            ApplicationInfo appInfo = info.applicationInfo;
            boolean enabled = appInfo != null && appInfo.enabled;
            String ver = info.versionName != null ? info.versionName : "";
            return new GmsStatus(true, enabled, ver);
        } catch (PackageManager.NameNotFoundException notFound) {
            return new GmsStatus(false, false, "");
        } catch (RuntimeException err) {
            return new GmsStatus(false, false, "");
        }
    }

    private static boolean isNetworkOnline(Context ctx) {
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            if (caps == null) return false;
            return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (RuntimeException err) {
            // If permission isn't granted on an OEM ROM, don't falsely block login.
            return true;
        }
    }

    @SuppressWarnings("deprecation")
    private static CertHashes readSigningCerts(Context ctx) {
        try {
            PackageManager pm = ctx.getPackageManager();
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo != null) {
                    sigs = signingInfo.hasMultipleSigners()
                        ? signingInfo.getApkContentsSigners()
                        : signingInfo.getSigningCertificateHistory();
                }
            } else {
                PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
                sigs = info.signatures;
            }
            if (sigs == null || sigs.length == 0 || sigs[0] == null) {
                return new CertHashes("", "");
            }
            byte[] der = sigs[0].toByteArray();
            return new CertHashes(digestColonHex(der, "SHA-1"), digestColonHex(der, "SHA-256"));
        } catch (Throwable err) {
            return new CertHashes("", "");
        }
    }

    private static String digestColonHex(byte[] data, String algo) {
        try {
            MessageDigest md = MessageDigest.getInstance(algo);
            byte[] hash = md.digest(data);
            StringBuilder sb = new StringBuilder(hash.length * 3);
            for (int i = 0; i < hash.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format(Locale.US, "%02X", hash[i] & 0xFF));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException err) {
            return "";
        }
    }

    private static String sanitizeDetail(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replaceAll("eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+", "[redacted]")
            .replaceAll("\\s+", " ")
            .trim();
        return cleaned.length() > 160 ? cleaned.substring(0, 160) : cleaned;
    }

    private static String classifyException(GetCredentialException error) {
        String type = error.getType() != null ? error.getType() : "";
        String msg = error.getMessage() != null ? error.getMessage() : "";
        String lower = (type + " " + msg).toLowerCase(Locale.US);
        if (GetCredentialException.TYPE_USER_CANCELED.equals(type) || lower.contains("canceled") || lower.contains("cancelled")) {
            return "cancelled";
        }
        if (GetCredentialException.TYPE_INTERRUPTED.equals(type)) {
            return "interrupted";
        }
        if (lower.contains("28436") || lower.contains("developer_error") || lower.contains("caller is not authorized")
            || lower.contains("not authorized") || lower.contains("fingerprint") || lower.contains("sha1")
            || lower.contains("sha-1") || lower.contains("reauth failed") || lower.contains("10:")) {
            return "cert_mismatch";
        }
        if (lower.contains("network") || lower.contains("offline") || lower.contains("unable to resolve host") || lower.contains("7:")) {
            return "offline";
        }
        if (lower.contains("no provider") || lower.contains("no credential manager") || lower.contains("not supported")) {
            return "no_provider";
        }
        if (GetCredentialException.TYPE_NO_CREDENTIAL.equals(type)) {
            return "no_credential";
        }
        return type.isEmpty() ? "temporary_failure" : type;
    }

    private static final class Api34 {
        static boolean hasManager(Activity owner) {
            return owner.getSystemService(CredentialManager.class) != null;
        }

        static void clearState(Activity owner, Prompt prompt) {
            CredentialManager manager = owner.getSystemService(CredentialManager.class);
            if (manager == null) {
                Map<String, Object> ok = new HashMap<>();
                ok.put("cleared", true);
                prompt.finishResult(ok);
                return;
            }
            ClearCredentialStateRequest req = new ClearCredentialStateRequest(new Bundle());
            manager.clearCredentialState(req, prompt.cancel, owner.getMainExecutor(),
                new OutcomeReceiver<Void, ClearCredentialStateException>() {
                    @Override public void onResult(Void result) {
                        Map<String, Object> ok = new HashMap<>();
                        ok.put("cleared", true);
                        prompt.finishResult(ok);
                    }
                    @Override public void onError(ClearCredentialStateException error) {
                        Map<String, Object> ok = new HashMap<>();
                        ok.put("cleared", false);
                        ok.put("error", error.getType());
                        prompt.finishResult(ok);
                    }
                });
        }

        static void request(Activity owner, String clientId, Prompt prompt) {
            CredentialManager manager = owner.getSystemService(CredentialManager.class);
            if (manager == null) {
                prompt.finishError("no_provider", "CredentialManager system service unavailable");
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
                                prompt.finishError("service_unavailable", "Unexpected credential type: " + response.getCredential().getType());
                                return;
                            }
                            GoogleIdTokenCredential result = GoogleIdTokenCredential.createFrom(response.getCredential().getData());
                            Uri pic = result.getProfilePictureUri();
                            prompt.finishToken(
                                result.getIdToken(),
                                result.getDisplayName(),
                                result.getId(),
                                pic != null ? pic.toString() : null
                            );
                        } catch (RuntimeException error) {
                            prompt.finishError("service_unavailable", error.getClass().getSimpleName());
                        }
                    }
                    @Override public void onError(GetCredentialException error) {
                        prompt.finishError(classifyException(error), error.getMessage());
                    }
                });
        }
    }
}
