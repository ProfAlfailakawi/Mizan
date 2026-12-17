package kw.edu.mizan.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import kw.edu.glancekit.GlanceKit;

/** Data-only FCM path: validate and render immediately, with no network request or arbitrary text. */
public final class MizanLiveFcmService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        GlanceKit.onNewToken(this);
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        if (message == null) return;
        if (GlanceKit.onMessage(this, message.getData())) return;
        MizanLiveFcmState state = MizanLiveFcmState.parse(message.getData(), System.currentTimeMillis());
        if (state != null) MizanLiveNotifier.apply(getApplicationContext(), state, System.currentTimeMillis());
    }
}
