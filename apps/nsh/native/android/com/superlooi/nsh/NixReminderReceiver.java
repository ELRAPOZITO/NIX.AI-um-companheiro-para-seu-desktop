package com.superlooi.nsh;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

/** Recebe alarmes de lembretes do NIX e publica notificação nativa no Android. */
public final class NixReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL_ID = "nix_reminders_silent";
    static final String EXTRA_ID = "nix_reminder_id";
    static final String EXTRA_TITLE = "nix_reminder_title";
    static final String EXTRA_APP_LABEL = "nix_reminder_app_label";
    private static final String POST_NOTIFICATIONS_PERMISSION = "android.permission.POST_NOTIFICATIONS";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        int id = intent.getIntExtra(EXTRA_ID, 0);
        String title = intent.getStringExtra(EXTRA_TITLE);
        if (id <= 0 || title == null || title.trim().isEmpty()) return;
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(POST_NOTIFICATIONS_PERMISSION) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        // Respeita quem já tinha bloqueado o canal antigo antes da atualização.
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel old = manager.getNotificationChannel("nix_reminders");
            if (old != null && old.getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        }
        ensureChannel(manager);

        String heading = intent.getStringExtra(EXTRA_APP_LABEL);
        if (heading == null || heading.trim().isEmpty()) heading = "NIX.AI";

        int icon = context.getResources().getIdentifier("nix_notification", "drawable", context.getPackageName());
        if (icon == 0) icon = android.R.drawable.ic_popup_reminder;

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent contentIntent = null;
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = Build.VERSION.SDK_INT >= 23
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            contentIntent = PendingIntent.getActivity(context, id, launch, flags);
        }

        String body = title.trim();
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);
        builder.setSmallIcon(icon)
                .setContentTitle(heading)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_REMINDER);
        if (contentIntent != null) {
            builder.setContentIntent(contentIntent);
        }
        if (Build.VERSION.SDK_INT < 26) {
            builder.setPriority(Notification.PRIORITY_HIGH);
            builder.setDefaults(Notification.DEFAULT_VIBRATE | Notification.DEFAULT_LIGHTS);
        }
        try {
            manager.notify(id, builder.build());
        } catch (SecurityException error) {
            Log.w("NixReminder", "nix_reminder_notify_denied", error);
        }
    }

    static void ensureChannel(NotificationManager manager) {
        if (Build.VERSION.SDK_INT < 26) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Lembretes do NIX",
                NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Notificações de lembretes agendados no NIX.AI");
        channel.setSound(null, null);
        manager.createNotificationChannel(channel);
    }
}
