package kw.edu.mizan.app;

import android.Manifest;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.messaging.FirebaseMessaging;

/** Android token is exposed only to the signed-in page that owns the Firebase session. */
@CapacitorPlugin(name = "MizanLiveFcm", permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
})
public final class MizanLiveFcmPlugin extends Plugin {
    @PluginMethod public void getDeviceId(PluginCall call) {
        JSObject out = new JSObject(); out.put("deviceId", deviceId()); call.resolve(out);
    }

    @PluginMethod public void getToken(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        resolveToken(call);
    }

    @PermissionCallback private void afterPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            JSObject denied = new JSObject(); denied.put("canPost", false); call.resolve(denied); return;
        }
        resolveToken(call);
    }

    private void resolveToken(PluginCall call) {
        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            JSObject disabled = new JSObject(); disabled.put("canPost", false); call.resolve(disabled); return;
        }
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null) { call.reject("FCM token unavailable"); return; }
            JSObject out = new JSObject(); out.put("token", task.getResult()); out.put("deviceId", deviceId()); out.put("canPost", true);
            call.resolve(out);
        });
    }

    private String deviceId() {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("mizan.live.device", 0);
        String id = prefs.getString("id", "");
        if (id.isEmpty()) {
            id = java.util.UUID.randomUUID().toString().replace("-", "");
            prefs.edit().putString("id", id).apply();
        }
        return id;
    }
}
