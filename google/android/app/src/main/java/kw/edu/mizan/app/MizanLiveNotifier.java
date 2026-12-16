package kw.edu.mizan.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import kw.edu.livekit.LiveCalmStore;
import kw.edu.livekit.LiveChannels;
import kw.edu.livekit.LivePrivacy;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** One quiet, private, app-specific notification. The lock-screen text is always generic. */
final class MizanLiveNotifier {
    static final int NOTIFICATION_ID = 0x4d495a;
    private static final String CHANNEL = "mizan_live";
    private static final String ALERT_CHANNEL = "mizan_live_attention";
    private static final String PREFS = "mizan.live.fcm";

    private MizanLiveNotifier() {}

    static boolean canPost(Context context) {
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED);
    }

    static void apply(Context context, MizanLiveFcmState state, long now) {
        if (state == null || state.expiresAt <= now || !canPost(context)) return;
        LiveCalmStore calm = new LiveCalmStore(context);
        if (calm.isHidden(state.key)) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        LiveChannels.ensure(context, CHANNEL, ALERT_CHANNEL, "Mizan live", "Mizan turn alerts");
        if ("end".equals(state.action) && !"done".equals(state.kind)) {
            manager.cancel(NOTIFICATION_ID);
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("kind", "").apply();
            return;
        }

        boolean english = state.english;
        String previous = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("kind", "");
        boolean decisive = "session".equals(state.kind) && !"session".equals(previous) && !"end".equals(state.action);
        String channel = decisive ? ALERT_CHANNEL : CHANNEL;
        String title = title(state, english);
        String detail = detail(state, english, now);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent content = open == null ? null : PendingIntent.getActivity(context, 41, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent hide = new Intent(context, MizanLiveHideReceiver.class).putExtra("liveKind", state.kind).putExtra("liveKey", state.key);
        PendingIntent hideAction = PendingIntent.getBroadcast(context, 42, hide, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification publicVersion = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_mizan)
                .setContentTitle(LivePrivacy.publicTitle("session", english))
                .setContentText(english ? "You have an update" : "لديك تحديث")
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).build();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_mizan).setContentTitle(title).setContentText(detail)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(detail)).setOngoing(!"end".equals(state.action))
                .setOnlyAlertOnce(true).setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(publicVersion)
                .setContentIntent(content).addAction(0, english ? "Hide" : "إخفاء", hideAction)
                .setTimeoutAfter(Math.max(1L, state.expiresAt - now));
        if (("panel".equals(state.kind) || "manager".equals(state.kind)) && state.total > 0) {
            int progress = Math.max(0, Math.min(100, (int) Math.floor((double) state.done * 100 / state.total)));
            builder.setStyle(new NotificationCompat.ProgressStyle().setProgress(progress));
        }
        if (Build.VERSION.SDK_INT >= 36 && manager.canPostPromotedNotifications()
                && !"panel".equals(state.kind) && !"manager".equals(state.kind) && !"done".equals(state.kind)) {
            builder.setRequestPromotedOngoing(true);
        }
        manager.notify(NOTIFICATION_ID, builder.build());
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("kind", state.kind).putString("key", state.key).apply();
    }

    static String title(MizanLiveFcmState state, boolean english) {
        if ("queue".equals(state.kind)) return english ? "Your turn is close" : "دورك يقترب";
        if ("session".equals(state.kind)) return english ? "Please go in now" : "تفضّل الآن";
        if ("manager".equals(state.kind)) return english ? "Competition progress" : "سير المسابقة";
        if ("done".equals(state.kind)) return english ? "You have been tested" : "تم اختبارك";
        return english ? "Committee session" : "جلسة اللجنة";
    }

    static String detail(MizanLiveFcmState state, boolean english, long now) {
        if ("queue".equals(state.kind)) {
            String ahead = state.count == 0 ? (english ? "You are next" : "أنت التالي")
                    : (english ? state.count + " ahead" : "قبلك " + state.count);
            if (state.expectedAt > now) return ahead + " · " + (english ? "Expected " : "المتوقع ") + time(state.expectedAt, english);
            return ahead;
        }
        if ("manager".equals(state.kind)) {
            return english ? state.done + "/" + state.total + " completed · " + state.activePanels + " active · " + state.pausedPanels + " paused"
                    : "انتهى " + state.done + "/" + state.total + " · " + state.activePanels + " تعمل · " + state.pausedPanels + " متوقفة";
        }
        if ("panel".equals(state.kind)) {
            if (state.rest) return english ? "A short break?" : "استراحة قصيرة؟";
            String progress = english ? "Tested " + state.done + " of " + state.total : "اختبرت " + state.done + " من " + state.total;
            String waiting = english ? state.count + " waiting" : "في الانتظار " + state.count;
            return progress + " · " + waiting;
        }
        if ("session".equals(state.kind)) return english ? "Your turn has come" : "حان دورك";
        return english ? "Your session is complete" : "انتهت جلستك";
    }

    private static String time(long at, boolean english) {
        return new SimpleDateFormat(english ? "h:mm a" : "h:mm", Locale.US).format(new Date(at));
    }
}
