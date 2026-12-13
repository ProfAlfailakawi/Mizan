package kw.edu.mizan.app;

import android.app.NotificationManager;
import android.content.Context;
import kw.edu.livekit.LiveHideReceiver;

public final class MizanLiveHideReceiver extends LiveHideReceiver {
    @Override protected void onHidden(Context context, String kind, String key) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(MizanLiveNotifier.NOTIFICATION_ID);
    }
}
