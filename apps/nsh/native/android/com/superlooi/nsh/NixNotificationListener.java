package com.superlooi.nsh;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Serviço opt-in de leitura de notificações do Android.
 * Permanece completamente inativo enquanto o usuário não ativar a opção no NIX
 * e conceder acesso explícito nas configurações do sistema.
 */
public final class NixNotificationListener extends NotificationListenerService {
    interface Callback {
        void onNotification(
                String key,
                String packageName,
                String appName,
                String title,
                String text,
                long postedAt,
                boolean secret);
    }

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static volatile boolean readingEnabled;
    private static volatile Callback activeCallback;

    static synchronized void bindCallback(Callback callback, boolean enabled) {
        activeCallback = callback;
        readingEnabled = enabled;
    }

    static synchronized void setReadingEnabled(Callback owner, boolean enabled) {
        if (activeCallback == owner) {
            readingEnabled = enabled;
        }
    }

    static synchronized void clearCallback(Callback callback) {
        if (activeCallback == callback) {
            activeCallback = null;
            readingEnabled = false;
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (!readingEnabled || sbn == null) return;
        Callback callback = activeCallback;
        if (callback == null) return;

        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.isEmpty() || pkg.equals(getPackageName())) return;
        if (sbn.isOngoing()) return;

        Notification notification = sbn.getNotification();
        if (notification == null) return;
        int flags = notification.flags;
        if ((flags & Notification.FLAG_GROUP_SUMMARY) != 0
                || (flags & Notification.FLAG_FOREGROUND_SERVICE) != 0) {
            return;
        }
        String category = notification.category;
        if (Notification.CATEGORY_PROGRESS.equals(category)
                || Notification.CATEGORY_TRANSPORT.equals(category)
                || Notification.CATEGORY_SERVICE.equals(category)
                || Notification.CATEGORY_CALL.equals(category)
                || Notification.CATEGORY_ALARM.equals(category)) {
            return;
        }

        boolean secret = notification.visibility == Notification.VISIBILITY_SECRET;
        Bundle extras = notification.extras;
        String title = readExtra(extras, Notification.EXTRA_TITLE, 120);
        String bigText = readExtra(extras, Notification.EXTRA_BIG_TEXT, 360);
        String text = bigText.isEmpty() ? readExtra(extras, Notification.EXTRA_TEXT, 360) : bigText;
        if (!secret && title.isEmpty() && text.isEmpty()) return;

        String appName = resolveAppName(pkg);
        String key = sbn.getKey() != null ? sbn.getKey() : (pkg + ":" + sbn.getPostTime());
        long postedAt = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();

        MAIN.post(() -> {
            if (!readingEnabled) return;
            Callback target = activeCallback;
            if (target != null) {
                target.onNotification(key, pkg, appName, title, text, postedAt, secret);
            }
        });
    }

    private String resolveAppName(String packageName) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            if (label != null) {
                String value = label.toString().trim();
                if (!value.isEmpty()) return value.length() > 48 ? value.substring(0, 48) : value;
            }
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        return packageName;
    }

    private static String readExtra(Bundle extras, String key, int maxLen) {
        if (extras == null) return "";
        CharSequence raw = extras.getCharSequence(key);
        if (raw == null) return "";
        String value = raw.toString().replace('\n', ' ').trim();
        return value.length() > maxLen ? value.substring(0, maxLen) : value;
    }
}
