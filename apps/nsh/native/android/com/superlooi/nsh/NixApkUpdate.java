package com.superlooi.nsh;

import android.app.Activity;
import android.app.Fragment;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import org.json.JSONException;
import org.json.JSONObject;

/** Stages only a replacement for the running package in Android's user-confirmed installer. */
public final class NixApkUpdate extends Fragment {
    private static final int PICK_APK = 1;
    private static final String APK_TYPE = "application/vnd.android.package-archive";
    private static final String DOWNLOAD_ACTION = "download:";
    private static final String RELEASE_PATH = "/ELRAPOZITO/NIX-Android-Releases/releases/download/";
    private static final java.util.regex.Pattern DUO_APK = java.util.regex.Pattern.compile(
        "/ELRAPOZITO/NIX[.]AI-um-companheiro-para-seu-desktop/releases/download/v([0-9]+[.][0-9]+[.][0-9]+)/NIX-Amber-\\1-arm64[.]apk");
    private static final long MAX_APK_BYTES = 2L * 1024 * 1024 * 1024 - 1;
    private static final long DOWNLOAD_TIMEOUT_MS = 30 * 60 * 1000L;
    private final Object context;
    private final Method emit;
    private final Activity owner;
    private volatile boolean closed;
    private boolean receiverRegistered;
    private boolean started;
    private int pendingSession = -1;
    private Intent confirmation;

    // This transient fragment is added without saved state or a back stack entry.
    public NixApkUpdate() { owner = null; context = null; emit = null; }

    private NixApkUpdate(Activity owner, Object context) throws NoSuchMethodException {
        this.owner = owner;
        this.context = context;
        emit = context.getClass().getMethod("emit", String.class, Object.class);
    }

    static void registerComponent(Activity owner) {
        FrameLayout root = owner.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!"com.longbridge.nsh.NshView".equals(host.getClass().getName())) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if (!"create".equals(method.getName())) return proxyMethod(proxy, method, args);
                NixApkUpdate update = new NixApkUpdate(owner, args[0]);
                View view = new View(owner);
                return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                    switch (m.getName()) {
                        case "view": return view;
                        case "setProp":
                            if ("action".equals(a[0]) && a[1] instanceof String) {
                                String action = (String) a[1];
                                view.post(() -> update.start(action));
                            }
                            if ("confirm".equals(a[0]) && Boolean.TRUE.equals(a[1])) view.post(update::confirm);
                            return null;
                        case "destroy": update.close(); return null;
                        default: return proxyMethod(p, m, a);
                    }
                });
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.ApkUpdate", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_apk_update_register", error);
        }
    }

    private static Object proxyMethod(Object proxy, Method method, Object[] args) {
        switch (method.getName()) {
            case "hashCode": return System.identityHashCode(proxy);
            case "equals": return proxy == args[0];
            case "toString": return "NixApkUpdate";
            default: return null;
        }
    }

    private void start(String action) {
        if (closed || owner.isFinishing() || started) return;
        started = true;
        try {
            if ("play".equals(action)) {
                String target = "com.nixdesk.app";
                try {
                    owner.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + target))
                        .setPackage("com.android.vending"));
                } catch (android.content.ActivityNotFoundException error) {
                    owner.startActivity(new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=" + target)));
                }
                send("opened", -1, null);
            } else if (!owner.getPackageManager().canRequestPackageInstalls()) {
                owner.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + owner.getPackageName())));
                send("permission", -1, null);
            } else {
                owner.getFragmentManager().beginTransaction().add(this, "nix-apk-update").commitNowAllowingStateLoss();
                if (action.startsWith(DOWNLOAD_ACTION)) {
                    send("downloading", -1, null);
                    new Thread(() -> download(action.substring(DOWNLOAD_ACTION.length())), "nix-apk-download").start();
                } else {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(APK_TYPE);
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(picker, PICK_APK);
                }
            }
        } catch (RuntimeException error) {
            send("error", -1, error.toString());
        }
    }

    @Override public void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (closed || owner == null || request != PICK_APK) return;
        Uri uri = data == null ? null : data.getData();
        if (result != Activity.RESULT_OK || uri == null) {
            send("cancelled", -1, null);
            return;
        }
        send("reading", -1, null);
        new Thread(() -> stage(uri), "nix-apk-update").start();
    }

    private void stage(Uri uri) {
        long total = -1;
        try (Cursor cursor = owner.getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) total = cursor.getLong(0);
        } catch (RuntimeException error) {
            send("error", -1, error.toString());
            return;
        }
        stage(total, () -> owner.getContentResolver().openInputStream(uri));
    }

    private static boolean githubDownload(URI uri, boolean first) {
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null ||
            uri.getPort() != -1 || uri.getFragment() != null) return false;
        switch (uri.getHost()) {
            case "github.com":
                return ((uri.getRawPath().startsWith(RELEASE_PATH) && uri.getRawPath().endsWith(".apk")) ||
                    DUO_APK.matcher(uri.getRawPath()).matches()) &&
                    uri.getRawQuery() == null;
            case "release-assets.githubusercontent.com":
            case "objects.githubusercontent.com":
            case "github-releases.githubusercontent.com":
                return !first;
            default:
                return false;
        }
    }

    private void download(String payload) {
        File file = null;
        HttpURLConnection connection = null;
        try {
            JSONObject update = new JSONObject(payload);
            URI url = URI.create(update.getString("apkUrl"));
            long size = update.getLong("size");
            long version = update.getLong("versionCode");
            String checksum = update.getString("sha256");
            if (!githubDownload(url, true) || size < 1 || size > MAX_APK_BYTES || !checksum.matches("[0-9a-f]{64}")) {
                throw new IOException("nix_update_metadata");
            }
            long deadline = android.os.SystemClock.elapsedRealtime() + DOWNLOAD_TIMEOUT_MS;
            for (int redirects = 0; redirects <= 5; redirects++) {
                if (closed) return;
                connection = (HttpURLConnection) url.toURL().openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setRequestProperty("Accept-Encoding", "identity");
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(15000);
                int code = connection.getResponseCode();
                if (code == HttpURLConnection.HTTP_OK) break;
                if (code < 300 || code > 399 || redirects == 5) throw new IOException("nix_update_http_" + code);
                String location = connection.getHeaderField("Location");
                connection.disconnect();
                connection = null;
                if (location == null || !githubDownload(url = url.resolve(location), false)) {
                    throw new IOException("nix_update_redirect");
                }
            }
            long contentLength = connection.getContentLengthLong();
            if (contentLength >= 0 && contentLength != size) throw new IOException("nix_update_size");
            file = File.createTempFile("nix-update-", ".apk", owner.getCacheDir());
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                byte[] buffer = new byte[128 * 1024];
                int previous = -1;
                long written = 0;
                int count;
                while (!closed && (count = in.read(buffer)) != -1) {
                    if (android.os.SystemClock.elapsedRealtime() > deadline) throw new IOException("nix_update_timeout");
                    written += count;
                    if (written > size) throw new IOException("nix_update_size");
                    out.write(buffer, 0, count);
                    digest.update(buffer, 0, count);
                    int percent = (int) (written * 100 / size);
                    if (percent != previous) {
                        send("downloading", percent, null);
                        previous = percent;
                    }
                }
                if (closed) return;
                if (written != size) throw new IOException("nix_update_size");
            }
            byte[] expected = new byte[32];
            for (int i = 0; i < expected.length; i++) {
                expected[i] = (byte) Integer.parseInt(checksum.substring(i * 2, i * 2 + 2), 16);
            }
            if (!MessageDigest.isEqual(expected, digest.digest())) throw new IOException("nix_update_checksum");
            PackageManager manager = owner.getPackageManager();
            PackageInfo candidate = manager.getPackageArchiveInfo(file.getAbsolutePath(), 0);
            PackageInfo current = manager.getPackageInfo(owner.getPackageName(), 0);
            if (candidate == null || !current.packageName.equals(candidate.packageName) ||
                versionCode(candidate) != version || version <= versionCode(current)) {
                throw new IOException("nix_update_package_or_version");
            }
            if (closed) return;
            send("reading", -1, null);
            File apk = file;
            stage(size, () -> new FileInputStream(apk));
        } catch (IOException | JSONException | NoSuchAlgorithmException | PackageManager.NameNotFoundException error) {
            send("error", -1, error instanceof IOException && error.getMessage() != null &&
                error.getMessage().startsWith("nix_update_") ? error.getMessage() : "nix_update_download");
        } catch (RuntimeException error) {
            send("error", -1, "nix_update_download");
        } finally {
            if (connection != null) connection.disconnect();
            if (file != null) file.delete();
        }
    }

    private static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private interface ApkSource {
        InputStream open() throws IOException;
    }

    private void stage(long total, ApkSource apk) {
        PackageInstaller installer = owner.getPackageManager().getPackageInstaller();
        int sessionId = -1;
        boolean handedOff = false;
        try {
            if (closed) return;
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(owner.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId);
                 InputStream source = apk.open()) {
                if (source == null) throw new IOException("openInputStream returned null");
                try (OutputStream target = session.openWrite("base.apk", 0, total > 0 ? total : -1)) {
                    byte[] buffer = new byte[128 * 1024];
                    long written = 0;
                    int previousPercent = -1;
                    int length;
                    while (!closed && (length = source.read(buffer)) != -1) {
                        target.write(buffer, 0, length);
                        written += length;
                        int percent = total > 0 ? (int) Math.min(100, written * 100.0 / total) : -1;
                        if (percent != previousPercent) {
                            session.setStagingProgress(percent / 100f);
                            send("reading", percent, null);
                            previousPercent = percent;
                        }
                    }
                    if (closed) return;
                    session.fsync(target);
                }
            }
            int id = sessionId;
            owner.runOnUiThread(() -> commit(installer, id));
            handedOff = true;
        } catch (IOException | RuntimeException error) {
            send("error", -1, error.toString());
        } finally {
            if (!handedOff && sessionId >= 0) installer.abandonSession(sessionId);
        }
    }

    private final BroadcastReceiver resultReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent result) {
            int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                confirmation = result.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmation == null) {
                    abandonPendingSession();
                    send("error", -1, "PackageInstaller: missing confirmation intent");
                } else {
                    send("ready", -1, null);
                }
            } else if (status == PackageInstaller.STATUS_SUCCESS) {
                pendingSession = -1;
                send("installed", -1, null);
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
                pendingSession = -1;
                send("cancelled", -1, null);
            } else {
                pendingSession = -1;
                send("error", -1, "PackageInstaller " + status + " · " + result.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            }
        }
    };

    private void confirm() {
        if (closed || confirmation == null) return;
        try {
            owner.startActivity(confirmation);
            pendingSession = -1;
            confirmation = null;
            send("confirm", -1, null);
        } catch (RuntimeException error) {
            abandonPendingSession();
            send("error", -1, error.toString());
        }
    }

    private void commit(PackageInstaller installer, int id) {
        if (closed || owner.isFinishing()) {
            installer.abandonSession(id);
            return;
        }
        try (PackageInstaller.Session session = installer.openSession(id)) {
            String action = owner.getPackageName() + ".APK_UPDATE." + java.util.UUID.randomUUID();
            IntentFilter filter = new IntentFilter(action);
            if (Build.VERSION.SDK_INT >= 33) owner.registerReceiver(resultReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            else owner.registerReceiver(resultReceiver, filter);
            receiverRegistered = true;
            Intent result = new Intent(action).setPackage(owner.getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            pendingSession = id;
            session.commit(PendingIntent.getBroadcast(owner, id, result, flags).getIntentSender());
            send("verifying", -1, null);
        } catch (IOException | RuntimeException error) {
            pendingSession = -1;
            installer.abandonSession(id);
            send("error", -1, error.toString());
        }
    }

    private void send(String phase, int percent, String error) {
        owner.runOnUiThread(() -> {
            if (closed) return;
            HashMap<String, Object> result = new HashMap<>();
            result.put("phase", phase);
            if (percent >= 0) result.put("percent", percent);
            if (error != null) result.put("error", error);
            try { emit.invoke(context, "status", result); }
            catch (ReflectiveOperationException failure) { throw new IllegalStateException("nix_apk_update_status", failure); }
        });
    }

    private void close() {
        if (closed || owner == null) return;
        closed = true;
        if (receiverRegistered) owner.unregisterReceiver(resultReceiver);
        receiverRegistered = false;
        abandonPendingSession();
        if (isAdded() && !owner.isDestroyed()) owner.getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
    }

    @Override public void onDestroy() {
        if (owner != null && receiverRegistered) owner.unregisterReceiver(resultReceiver);
        receiverRegistered = false;
        abandonPendingSession();
        closed = true;
        super.onDestroy();
    }

    private void abandonPendingSession() {
        if (pendingSession < 0) return;
        int id = pendingSession;
        pendingSession = -1;
        try { owner.getPackageManager().getPackageInstaller().abandonSession(id); }
        catch (IllegalArgumentException | SecurityException ignored) { }
    }
}
