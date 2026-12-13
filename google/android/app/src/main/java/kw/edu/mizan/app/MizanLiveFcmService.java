package kw.edu.mizan.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Data-only FCM path: validate and render immediately, with no network request or arbitrary text. */
public final class MizanLiveFcmService extends FirebaseMessagingService {
    @Override public void onMessageReceived(RemoteMessage message) {
        if (message == null) return;
        MizanLiveFcmState state = MizanLiveFcmState.parse(message.getData(), System.currentTimeMillis());
        if (state != null) MizanLiveNotifier.apply(getApplicationContext(), state, System.currentTimeMillis());
    }
}
