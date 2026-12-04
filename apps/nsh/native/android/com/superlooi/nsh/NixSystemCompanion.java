package com.superlooi.nsh;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.Fragment;
import android.app.FragmentManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.CalendarContract;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Componente nativo Android do NIX para:
 * - agendar e cancelar lembretes com notificação nativa (AlarmManager + NotificationManager);
 * - consultar/solicitar permissão POST_NOTIFICATIONS (Android 13+);
 * - abrir acesso opt-in a notificações do sistema e encaminhá-las quando habilitado;
 * - sincronizar eventos da agenda do NIX com o Google Agenda via CalendarContract;
 * - falar anúncios curtos via TextToSpeech local offline quando solicitado.
 */
final class NixSystemCompanion {
    private static final String POST_NOTIFICATIONS_PERMISSION = "android.permission.POST_NOTIFICATIONS";
    private static final String PREFS_NAME = "nix-notification-permission";
    private static final int PERMISSION_REQUEST_CODE = 7408;
    private static final int CALENDAR_PERMISSION_REQUEST_CODE = 7409;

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
                    CompanionView view = new CompanionView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "setProp":
                                String prop = a[0] instanceof String ? (String) a[0] : "";
                                String raw = a[1] instanceof String ? (String) a[1] : "";
                                if ("config".equals(prop)) view.applyConfig(raw);
                                else if ("command".equals(prop)) view.handleCommand(raw);
                                return null;
                            case "destroy": view.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            default: return "NixSystemCompanion";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixSystemCompanionFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory).invoke(host, "nix.SystemCompanion", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_system_companion_register", error);
        }
    }

    /** Fragmento sem UI para solicitar POST_NOTIFICATIONS no Android 13+ sem vazamentos ou corridas. */
    public static final class NotificationPermissionFragment extends Fragment {
        private static final String TAG = "nix-notification-permission";
        private static final String STATE_REQUESTED = "nix_perm_requested";
        private static final List<Runnable> pendingCallbacks = new ArrayList<>();
        private boolean requested;

        static void launch(Activity owner, Runnable callback) {
            boolean shouldAttach;
            synchronized (NotificationPermissionFragment.class) {
                if (callback != null) pendingCallbacks.add(callback);
                FragmentManager fm = owner.getFragmentManager();
                shouldAttach = fm != null && fm.findFragmentByTag(TAG) == null;
            }
            if (!shouldAttach) return;
            try {
                owner.getFragmentManager()
                        .beginTransaction()
                        .add(new NotificationPermissionFragment(), TAG)
                        .commitAllowingStateLoss();
            } catch (RuntimeException error) {
                Log.w("NixCompanion", "nix_notification_permission_launch", error);
                flushCallbacks();
            }
        }

        private static void flushCallbacks() {
            List<Runnable> copy;
            synchronized (NotificationPermissionFragment.class) {
                if (pendingCallbacks.isEmpty()) return;
                copy = new ArrayList<>(pendingCallbacks);
                pendingCallbacks.clear();
            }
            for (Runnable item : copy) {
                try {
                    item.run();
                } catch (RuntimeException ignored) {
                }
            }
        }

        @Override
        public void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            if (savedInstanceState != null) {
                requested = savedInstanceState.getBoolean(STATE_REQUESTED, false);
            }
        }

        @Override
        public void onSaveInstanceState(Bundle outState) {
            super.onSaveInstanceState(outState);
            outState.putBoolean(STATE_REQUESTED, requested);
        }

        @Override
        public void onResume() {
            super.onResume();
            if (!requested && Build.VERSION.SDK_INT >= 33) {
                requested = true;
                requestPermissions(new String[]{POST_NOTIFICATIONS_PERMISSION}, PERMISSION_REQUEST_CODE);
            }
        }

        @Override
        public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
            if (code == PERMISSION_REQUEST_CODE) {
                Activity owner = getActivity();
                if (owner != null && results.length > 0) {
                    owner.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                            .edit().putBoolean("asked", true).apply();
                }
                flushCallbacks();
                if (getFragmentManager() != null) {
                    getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
                }
            }
        }

        @Override
        public void onDestroy() {
            Activity owner = getActivity();
            if (owner == null || !owner.isChangingConfigurations()) {
                flushCallbacks();
            }
            super.onDestroy();
        }
    }

    /** Fragmento sem UI para solicitar READ_CALENDAR e WRITE_CALENDAR sem vazamentos ou corridas. */
    public static final class CalendarPermissionFragment extends Fragment {
        private static final String TAG = "nix-calendar-permission";
        private static final String STATE_REQUESTED = "nix_cal_perm_requested";
        private static final List<Runnable> pendingCallbacks = new ArrayList<>();
        private boolean requested;

        static void launch(Activity owner, Runnable callback) {
            boolean shouldAttach;
            synchronized (CalendarPermissionFragment.class) {
                if (callback != null) pendingCallbacks.add(callback);
                FragmentManager fm = owner.getFragmentManager();
                shouldAttach = fm != null && fm.findFragmentByTag(TAG) == null;
            }
            if (!shouldAttach) return;
            try {
                owner.getFragmentManager()
                        .beginTransaction()
                        .add(new CalendarPermissionFragment(), TAG)
                        .commitAllowingStateLoss();
            } catch (RuntimeException error) {
                Log.w("NixCompanion", "nix_calendar_permission_launch", error);
                flushCallbacks();
            }
        }

        private static void flushCallbacks() {
            List<Runnable> copy;
            synchronized (CalendarPermissionFragment.class) {
                if (pendingCallbacks.isEmpty()) return;
                copy = new ArrayList<>(pendingCallbacks);
                pendingCallbacks.clear();
            }
            for (Runnable item : copy) {
                try {
                    item.run();
                } catch (RuntimeException ignored) {
                }
            }
        }

        @Override
        public void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            if (savedInstanceState != null) {
                requested = savedInstanceState.getBoolean(STATE_REQUESTED, false);
            }
        }

        @Override
        public void onSaveInstanceState(Bundle outState) {
            super.onSaveInstanceState(outState);
            outState.putBoolean(STATE_REQUESTED, requested);
        }

        @Override
        public void onResume() {
            super.onResume();
            if (!requested && Build.VERSION.SDK_INT >= 23) {
                requested = true;
                requestPermissions(
                        new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR},
                        CALENDAR_PERMISSION_REQUEST_CODE);
            }
        }

        @Override
        public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
            if (code == CALENDAR_PERMISSION_REQUEST_CODE) {
                Activity owner = getActivity();
                if (owner != null && results.length > 0) {
                    owner.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                            .edit().putBoolean("calendar_asked", true).apply();
                }
                flushCallbacks();
                if (getFragmentManager() != null) {
                    getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
                }
            }
        }

        @Override
        public void onDestroy() {
            Activity owner = getActivity();
            if (owner == null || !owner.isChangingConfigurations()) {
                flushCallbacks();
            }
            super.onDestroy();
        }
    }

    private static final class CompanionView extends View {
        private final Activity activity;
        private final Context appContext;
        private final Object context;
        private final Method emit;
        private final NixNotificationListener.Callback notificationCallback;
        private final Handler mainHandler = new Handler(Looper.getMainLooper());
        private final ExecutorService calendarExecutor = Executors.newSingleThreadExecutor();
        private String lastCommand = "";
        private boolean readNotifications;
        private TextToSpeech tts;
        private boolean ttsReady;
        private String pendingSpeech = "";
        private Locale pendingLocale = Locale.forLanguageTag("pt-BR");
        private Locale appliedLocale;
        private long utteranceSeq;
        private volatile boolean disposed;

        CompanionView(Activity activity, Object context) throws NoSuchMethodException {
            super(activity);
            this.activity = activity;
            this.appContext = activity.getApplicationContext();
            this.context = context;
            this.emit = context.getClass().getMethod("emit", String.class, Object.class);
            this.notificationCallback = (key, packageName, appName, title, text, postedAt, secret) -> {
                if (disposed || !readNotifications) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("key", key);
                payload.put("packageName", packageName);
                payload.put("appName", appName);
                payload.put("title", title);
                payload.put("text", text);
                payload.put("postedAt", (double) postedAt);
                payload.put("secret", secret);
                emitSafe("notification", payload);
            };
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            NixNotificationListener.bindCallback(notificationCallback, readNotifications);
            post(() -> {
                if (disposed || !isAttachedToWindow()) return;
                emitStatus();
                if (!pendingSpeech.isEmpty()) startOrFlushSpeech();
            });
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(visibility);
            if (visibility == View.VISIBLE && !disposed) {
                post(this::emitStatus);
            }
        }

        @Override
        public void onWindowFocusChanged(boolean hasWindowFocus) {
            super.onWindowFocusChanged(hasWindowFocus);
            if (hasWindowFocus && !disposed) {
                post(this::emitStatus);
            }
        }

        @Override
        protected void onDetachedFromWindow() {
            NixNotificationListener.clearCallback(notificationCallback);
            if (tts != null) tts.stop();
            super.onDetachedFromWindow();
        }

        void applyConfig(String raw) {
            if (disposed) return;
            boolean nextRead = false;
            if (!raw.isEmpty()) {
                try {
                    JSONObject obj = new JSONObject(raw);
                    nextRead = obj.optBoolean("readNotifications", false);
                } catch (JSONException ignored) {
                }
            }
            readNotifications = nextRead;
            if (isAttachedToWindow()) {
                NixNotificationListener.bindCallback(notificationCallback, readNotifications);
            } else {
                NixNotificationListener.setReadingEnabled(notificationCallback, readNotifications);
            }
            post(this::emitStatus);
        }

        void handleCommand(String raw) {
            if (disposed || raw.isEmpty() || raw.equals(lastCommand)) return;
            lastCommand = raw;
            JSONObject obj;
            try {
                obj = new JSONObject(raw);
            } catch (JSONException error) {
                return;
            }
            String reqId = obj.optString("reqId", "");
            String action = obj.optString("action", "");
            switch (action) {
                case "scheduleReminder":
                    scheduleReminder(reqId, obj.optInt("id", 0), obj.optString("title", ""), obj.optLong("dueAt", 0L), obj.optString("appLabel", "NIX.AI"));
                    break;
                case "cancelReminder":
                    cancelReminder(reqId, obj.optInt("id", 0));
                    break;
                case "requestNotificationPermission":
                    requestPostPermission(reqId);
                    break;
                case "openNotificationAccess":
                    openNotificationAccess(reqId);
                    break;
                case "requestCalendarPermission":
                    requestCalendarPermission(reqId);
                    break;
                case "listCalendars":
                    listCalendars(reqId);
                    break;
                case "upsertCalendarEvent":
                    upsertCalendarEvent(
                            reqId,
                            obj.optString("calendarId", ""),
                            obj.optString("title", ""),
                            obj.optLong("startUtcMs", 0L),
                            obj.optLong("endUtcMs", 0L),
                            obj.optString("description", ""),
                            obj.optString("existingEventId", ""));
                    break;
                case "deleteCalendarEvent":
                    deleteCalendarEvent(reqId, obj.optString("eventId", ""));
                    break;
                case "openCalendarApp":
                    openCalendarApp(reqId);
                    break;
                case "speakLocal":
                    speakLocal(obj.optString("text", ""), obj.optString("locale", "pt-BR"));
                    break;
                case "refreshStatus":
                    post(this::emitStatus);
                    break;
                default:
                    break;
            }
        }

        private void scheduleReminder(String reqId, int id, String title, long dueAt, String appLabel) {
            if (id <= 0 || title.trim().isEmpty() || dueAt <= 0L) {
                postCommandResult(reqId, false, "invalid", "Lembrete Android [stage=android.reminder code=ERR_INVALID_ARGS]: dados inválidos.", "");
                return;
            }
            String perm = postPermissionState();
            if ("undetermined".equals(perm) && Build.VERSION.SDK_INT >= 33 && !activity.isFinishing()) {
                NotificationPermissionFragment.launch(activity, () -> post(this::emitStatus));
            }
            try {
                NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) NixReminderReceiver.ensureChannel(nm);

                AlarmManager alarm = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
                if (alarm == null) {
                    postCommandResult(reqId, false, "unavailable", "Lembrete Android [stage=android.alarm code=ERR_NO_ALARM_MANAGER]: AlarmManager indisponível.", "");
                    return;
                }
                Intent intent = new Intent(appContext, NixReminderReceiver.class);
                intent.putExtra(NixReminderReceiver.EXTRA_ID, id);
                intent.putExtra(NixReminderReceiver.EXTRA_TITLE, title.trim());
                intent.putExtra(NixReminderReceiver.EXTRA_APP_LABEL, appLabel);
                int flags = Build.VERSION.SDK_INT >= 23
                        ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getBroadcast(appContext, id, intent, flags);
                long triggerAt = Math.max(System.currentTimeMillis() + 500L, dueAt);
                if (Build.VERSION.SDK_INT >= 23) {
                    alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                } else {
                    alarm.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
                postCommandResult(reqId, true, postPermissionState(), "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error", "Lembrete Android [stage=android.alarm code=ERR_SCHEDULE]: " + error.getMessage(), "");
            }
        }

        private void cancelReminder(String reqId, int id) {
            if (id <= 0) {
                postCommandResult(reqId, false, "invalid", "Lembrete Android [stage=android.alarm code=ERR_INVALID_ID]: identificador inválido.", "");
                return;
            }
            try {
                AlarmManager alarm = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
                Intent intent = new Intent(appContext, NixReminderReceiver.class);
                int flags = Build.VERSION.SDK_INT >= 23
                        ? PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_NO_CREATE;
                PendingIntent existing = PendingIntent.getBroadcast(appContext, id, intent, flags);
                if (alarm != null && existing != null) {
                    alarm.cancel(existing);
                    existing.cancel();
                }
                NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(id);
                postCommandResult(reqId, true, "cancelled", "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error", "Lembrete Android [stage=android.alarm code=ERR_CANCEL]: " + error.getMessage(), "");
            }
        }

        private void requestPostPermission(String reqId) {
            String state = postPermissionState();
            if (Build.VERSION.SDK_INT < 33 || "granted".equals(state)) {
                post(() -> {
                    emitStatus();
                    emitCommandResult(reqId, true, "granted", "", "");
                });
                return;
            }
            if ("denied".equals(state)) {
                openAppNotificationSettings(reqId);
                return;
            }
            if (activity.isFinishing()) {
                postCommandResult(reqId, false, "unavailable", "Permissão Android [stage=android.permission code=ERR_NO_ACTIVITY]: janela inativa.", "");
                return;
            }
            NotificationPermissionFragment.launch(activity, () -> post(this::emitStatus));
            postCommandResult(reqId, true, "prompted", "", "");
        }

        private void requestCalendarPermission(String reqId) {
            String state = calendarPermissionState();
            if (Build.VERSION.SDK_INT < 23 || "granted".equals(state)) {
                post(() -> {
                    emitStatus();
                    emitCommandResult(reqId, true, "granted", "", "");
                });
                return;
            }
            if ("denied".equals(state)) {
                openAppDetailsSettings(reqId, "Google Agenda [stage=android.calendar.settings code=ERR_OPEN_SETTINGS]");
                return;
            }
            if (activity.isFinishing() || activity.isDestroyed()) {
                postCommandResult(reqId, false, "unavailable", "Google Agenda [stage=android.calendar.permission code=ERR_NO_ACTIVITY]: janela inativa.", "");
                return;
            }
            CalendarPermissionFragment.launch(activity, () -> post(this::emitStatus));
            postCommandResult(reqId, true, "prompted", "", "");
        }

        private void listCalendars(String reqId) {
            if (!hasCalendarPermissions()) {
                postCommandResult(reqId, false, calendarPermissionState(),
                        "Google Agenda [stage=android.calendar.permission code=ERR_PERMISSION_DENIED]: permita acesso à agenda do Android.", "");
                return;
            }
            runCalendarTask(reqId, "android.calendar.query", () -> {
                if (disposed) return;
                String[] projection = new String[]{
                        CalendarContract.Calendars._ID,
                        CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
                        CalendarContract.Calendars.ACCOUNT_NAME,
                        CalendarContract.Calendars.ACCOUNT_TYPE,
                        CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL,
                        CalendarContract.Calendars.IS_PRIMARY,
                        CalendarContract.Calendars.OWNER_ACCOUNT
                };
                String selection = CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + " >= ?";
                String[] selectionArgs = new String[]{String.valueOf(CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR)};
                JSONArray array = new JSONArray();
                try (Cursor cursor = appContext.getContentResolver().query(
                        CalendarContract.Calendars.CONTENT_URI,
                        projection,
                        selection,
                        selectionArgs,
                        null)) {
                    if (cursor != null) {
                        while (cursor.moveToNext()) {
                            long id = cursor.getLong(0);
                            if (id <= 0L) continue;
                            String displayName = cursor.isNull(1) ? "" : cursor.getString(1);
                            String accountName = cursor.isNull(2) ? "" : cursor.getString(2);
                            String accountType = cursor.isNull(3) ? "" : cursor.getString(3);
                            boolean isPrimaryFlag = !cursor.isNull(5) && cursor.getInt(5) == 1;
                            String ownerAccount = cursor.isNull(6) ? "" : cursor.getString(6);
                            boolean isGoogle = "com.google".equals(accountType);
                            boolean isPrimary = isPrimaryFlag || (!accountName.isEmpty() && accountName.equalsIgnoreCase(ownerAccount));
                            JSONObject item = new JSONObject();
                            item.put("id", String.valueOf(id));
                            item.put("name", displayName);
                            item.put("accountName", accountName);
                            item.put("accountType", accountType);
                            item.put("isGoogle", isGoogle);
                            item.put("isPrimary", isPrimary);
                            array.put(item);
                        }
                    }
                    postCommandResult(reqId, true, "ok", "", array.toString());
                } catch (SecurityException error) {
                    postCommandResult(reqId, false, "denied",
                            "Google Agenda [stage=android.calendar.query code=ERR_SECURITY]: permissão negada pelo Android.", "");
                } catch (RuntimeException | JSONException error) {
                    postCommandResult(reqId, false, "error",
                            "Google Agenda [stage=android.calendar.query code=ERR_QUERY]: " + error.getMessage(), "");
                }
            });
        }

        private void upsertCalendarEvent(
                String reqId,
                String calendarIdRaw,
                String titleRaw,
                long startUtcMs,
                long endUtcMs,
                String description,
                String existingEventIdRaw) {
            if (!hasCalendarPermissions()) {
                postCommandResult(reqId, false, calendarPermissionState(),
                        "Google Agenda [stage=android.calendar.permission code=ERR_PERMISSION_DENIED]: permita acesso à agenda do Android.", "");
                return;
            }
            long calendarId;
            try {
                calendarId = Long.parseLong(calendarIdRaw.trim());
            } catch (NumberFormatException error) {
                postCommandResult(reqId, false, "invalid",
                        "Google Agenda [stage=android.calendar.write code=ERR_INVALID_CALENDAR]: calendário inválido.", "");
                return;
            }
            String title = titleRaw == null ? "" : titleRaw.trim();
            if (calendarId <= 0L || title.isEmpty() || startUtcMs <= 0L || endUtcMs <= startUtcMs) {
                postCommandResult(reqId, false, "invalid",
                        "Google Agenda [stage=android.calendar.write code=ERR_INVALID_ARGS]: dados do evento inválidos.", "");
                return;
            }
            runCalendarTask(reqId, "android.calendar.write", () -> {
                if (disposed) return;
                try {
                    ContentValues values = new ContentValues();
                    values.put(CalendarContract.Events.CALENDAR_ID, calendarId);
                    values.put(CalendarContract.Events.TITLE, title);
                    values.put(CalendarContract.Events.DESCRIPTION, description == null ? "" : description.trim());
                    values.put(CalendarContract.Events.DTSTART, startUtcMs);
                    values.put(CalendarContract.Events.DTEND, endUtcMs);
                    values.put(CalendarContract.Events.ALL_DAY, 1);
                    values.put(CalendarContract.Events.EVENT_TIMEZONE, "UTC");

                    if (existingEventIdRaw != null && !existingEventIdRaw.trim().isEmpty()) {
                        try {
                            long existingId = Long.parseLong(existingEventIdRaw.trim());
                            if (existingId > 0L) {
                                Uri existingUri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, existingId);
                                int updated = appContext.getContentResolver().update(
                                        existingUri,
                                        values,
                                        CalendarContract.Events.CALENDAR_ID + " = ? AND " + CalendarContract.Events.DELETED + " = 0",
                                        new String[]{String.valueOf(calendarId)});
                                if (updated > 0) {
                                    postCommandResult(reqId, true, "updated", "", String.valueOf(existingId));
                                    return;
                                }
                            }
                        } catch (NumberFormatException ignored) {
                        }
                    }

                    Uri inserted = appContext.getContentResolver().insert(CalendarContract.Events.CONTENT_URI, values);
                    long createdId = inserted != null ? ContentUris.parseId(inserted) : -1L;
                    if (createdId <= 0L) {
                        postCommandResult(reqId, false, "unconfirmed",
                                "Google Agenda [stage=android.calendar.write code=ERR_INSERT_EMPTY]: o provedor não retornou o identificador do evento.", "");
                        return;
                    }
                    postCommandResult(reqId, true, "synced", "", String.valueOf(createdId));
                } catch (SecurityException error) {
                    postCommandResult(reqId, false, "denied",
                            "Google Agenda [stage=android.calendar.write code=ERR_SECURITY]: permissão de agenda revogada.", "");
                } catch (RuntimeException error) {
                    postCommandResult(reqId, false, "error",
                            "Google Agenda [stage=android.calendar.write code=ERR_WRITE]: " + error.getMessage(), "");
                }
            });
        }

        private void deleteCalendarEvent(String reqId, String eventIdRaw) {
            if (!hasCalendarPermissions()) {
                postCommandResult(reqId, false, calendarPermissionState(),
                        "Google Agenda [stage=android.calendar.delete code=ERR_PERMISSION_DENIED]: permissão de agenda não concedida.", "");
                return;
            }
            long eventId;
            try {
                eventId = Long.parseLong(eventIdRaw.trim());
            } catch (NumberFormatException error) {
                postCommandResult(reqId, false, "invalid",
                        "Google Agenda [stage=android.calendar.delete code=ERR_INVALID_ID]: identificador inválido.", "");
                return;
            }
            if (eventId <= 0L) {
                postCommandResult(reqId, false, "invalid",
                        "Google Agenda [stage=android.calendar.delete code=ERR_INVALID_ID]: identificador inválido.", "");
                return;
            }
            runCalendarTask(reqId, "android.calendar.delete", () -> {
                if (disposed) return;
                try {
                    Uri uri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, eventId);
                    int deleted = appContext.getContentResolver().delete(uri, null, null);
                    postCommandResult(reqId, true, deleted > 0 ? "deleted" : "not_found", "", String.valueOf(deleted));
                } catch (SecurityException error) {
                    postCommandResult(reqId, false, "denied",
                            "Google Agenda [stage=android.calendar.delete code=ERR_SECURITY]: permissão de agenda revogada.", "");
                } catch (RuntimeException error) {
                    postCommandResult(reqId, false, "error",
                            "Google Agenda [stage=android.calendar.delete code=ERR_DELETE]: " + error.getMessage(), "");
                }
            });
        }

        private void openCalendarApp(String reqId) {
            try {
                Uri.Builder builder = CalendarContract.CONTENT_URI.buildUpon();
                builder.appendPath("time");
                ContentUris.appendId(builder, System.currentTimeMillis());
                Intent intent = new Intent(Intent.ACTION_VIEW).setData(builder.build());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                appContext.startActivity(intent);
                postCommandResult(reqId, true, "opened", "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error",
                        "Google Agenda [stage=android.calendar.open code=ERR_OPEN_CALENDAR]: " + error.getMessage(), "");
            }
        }

        private void openAppNotificationSettings(String reqId) {
            try {
                Intent intent;
                if (Build.VERSION.SDK_INT >= 26) {
                    intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, appContext.getPackageName());
                } else {
                    intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", appContext.getPackageName(), null));
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                appContext.startActivity(intent);
                postCommandResult(reqId, true, "opened_settings", "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error", "Notificações Android [stage=android.settings code=ERR_OPEN_SETTINGS]: " + error.getMessage(), "");
            }
        }

        private void openAppDetailsSettings(String reqId, String errorPrefix) {
            try {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", appContext.getPackageName(), null));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                appContext.startActivity(intent);
                postCommandResult(reqId, true, "opened_settings", "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error", errorPrefix + ": " + error.getMessage(), "");
            }
        }

        private void openNotificationAccess(String reqId) {
            try {
                Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                appContext.startActivity(intent);
                postCommandResult(reqId, true, "opened", "", "");
            } catch (RuntimeException error) {
                postCommandResult(reqId, false, "error", "Acesso a notificações [stage=android.settings code=ERR_OPEN_SETTINGS]: " + error.getMessage(), "");
            }
        }

        private void speakLocal(String text, String localeTag) {
            if (disposed) return;
            String trimmed = text.trim();
            if (trimmed.isEmpty()) {
                pendingSpeech = "";
                if (tts != null) tts.stop();
                return;
            }
            pendingSpeech = trimmed;
            pendingLocale = Locale.forLanguageTag(localeTag.isEmpty() ? "pt-BR" : localeTag);
            if (isAttachedToWindow()) {
                startOrFlushSpeech();
            }
        }

        private void startOrFlushSpeech() {
            if (disposed || !isAttachedToWindow() || pendingSpeech.isEmpty()) return;
            if (tts == null) {
                tts = new TextToSpeech(appContext, status -> post(() -> {
                    if (disposed) return;
                    if (status != TextToSpeech.SUCCESS) {
                        if (tts != null) {
                            try { tts.shutdown(); } catch (RuntimeException ignored) {}
                            tts = null;
                        }
                        ttsReady = false;
                        return;
                    }
                    ttsReady = true;
                    flushSpeech();
                }));
            } else if (ttsReady) {
                flushSpeech();
            }
        }

        private void flushSpeech() {
            if (disposed || !ttsReady || tts == null || pendingSpeech.isEmpty()) return;
            if (!pendingLocale.equals(appliedLocale)) {
                Voice selected = null;
                try {
                    Set<Voice> voices = tts.getVoices();
                    if (voices != null) {
                        for (Voice voice : voices) {
                            Locale voiceLocale = voice.getLocale();
                            if (voiceLocale == null || voice.isNetworkConnectionRequired()
                                    || !pendingLocale.getLanguage().equals(voiceLocale.getLanguage())) {
                                continue;
                            }
                            if (selected == null) selected = voice;
                            if (pendingLocale.equals(voiceLocale)) { selected = voice; break; }
                        }
                    }
                } catch (RuntimeException ignored) {
                }
                try {
                    if (selected != null && tts.setVoice(selected) == TextToSpeech.SUCCESS) {
                        appliedLocale = pendingLocale;
                    } else {
                        pendingSpeech = "";
                        return;
                    }
                } catch (RuntimeException ignored) {
                    pendingSpeech = "";
                    return;
                }
            }
            String phrase = pendingSpeech;
            pendingSpeech = "";
            try {
                tts.speak(phrase, TextToSpeech.QUEUE_FLUSH, null, "nix-companion-" + (++utteranceSeq));
            } catch (RuntimeException ignored) {
            }
        }

        private boolean hasCalendarPermissions() {
            if (Build.VERSION.SDK_INT < 23) return true;
            return appContext.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
                    && appContext.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED;
        }

        private String calendarPermissionState() {
            if (hasCalendarPermissions()) return "granted";
            boolean asked = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean("calendar_asked", false);
            if (!asked) return "undetermined";
            if (Build.VERSION.SDK_INT >= 23 && !activity.isFinishing() && !activity.isDestroyed()) {
                boolean canPrompt = activity.shouldShowRequestPermissionRationale(Manifest.permission.READ_CALENDAR)
                        || activity.shouldShowRequestPermissionRationale(Manifest.permission.WRITE_CALENDAR);
                if (canPrompt) return "undetermined";
            }
            return "denied";
        }

        private String postPermissionState() {
            if (Build.VERSION.SDK_INT < 33) return "granted";
            if (appContext.checkSelfPermission(POST_NOTIFICATIONS_PERMISSION) == PackageManager.PERMISSION_GRANTED) {
                return "granted";
            }
            boolean asked = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean("asked", false);
            return asked ? "denied" : "undetermined";
        }

        private boolean listenerAccessGranted() {
            ComponentName component = new ComponentName(appContext, NixNotificationListener.class);
            if (Build.VERSION.SDK_INT >= 27) {
                NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    try {
                        return nm.isNotificationListenerAccessGranted(component);
                    } catch (RuntimeException ignored) {
                    }
                }
            }
            String enabled = Settings.Secure.getString(appContext.getContentResolver(), "enabled_notification_listeners");
            if (enabled == null || enabled.isEmpty()) return false;
            return enabled.contains(component.flattenToString()) || enabled.contains(component.flattenToShortString());
        }

        private void emitStatus() {
            if (disposed) return;
            Map<String, Object> payload = new HashMap<>();
            payload.put("postPermission", postPermissionState());
            payload.put("listenerGranted", listenerAccessGranted());
            payload.put("calendarPermission", calendarPermissionState());
            emitSafe("status", payload);
        }

        private void postCommandResult(String reqId, boolean ok, String status, String error, String data) {
            if (disposed || reqId == null || reqId.isEmpty()) return;
            // Handler principal: View.post pode descartar a tarefa se a View estiver desanexada.
            mainHandler.post(() -> emitCommandResult(reqId, ok, status, error, data));
        }

        private void runCalendarTask(String reqId, String stage, Runnable task) {
            try {
                calendarExecutor.execute(task);
            } catch (RejectedExecutionException error) {
                postCommandResult(reqId, false, "disposed",
                        "Google Agenda [stage=" + stage + " code=ERR_DISPOSED]: componente encerrado.", "");
            }
        }

        private void emitCommandResult(String reqId, boolean ok, String status, String error, String data) {
            if (disposed || reqId == null || reqId.isEmpty()) return;
            Map<String, Object> payload = new HashMap<>();
            payload.put("reqId", reqId);
            payload.put("ok", ok);
            payload.put("status", status);
            payload.put("error", error == null ? "" : error);
            payload.put("data", data == null ? "" : data);
            emitSafe("commandResult", payload);
        }

        private void emitSafe(String event, Map<String, Object> payload) {
            try {
                emit.invoke(context, event, payload);
            } catch (ReflectiveOperationException error) {
                Log.e("NixCompanion", "nix_companion_emit_" + event, error);
            }
        }

        void dispose() {
            disposed = true;
            calendarExecutor.shutdownNow();
            NixNotificationListener.clearCallback(notificationCallback);
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (RuntimeException ignored) {
                }
                tts = null;
                ttsReady = false;
            }
        }
    }
}
