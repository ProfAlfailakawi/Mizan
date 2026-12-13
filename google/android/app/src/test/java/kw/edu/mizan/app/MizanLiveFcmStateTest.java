package kw.edu.mizan.app;

import static org.junit.Assert.*;

import java.util.HashMap;
import java.util.Map;
import org.junit.Test;

public final class MizanLiveFcmStateTest {
    private Map<String, String> payload(String action, String kind, long expiresAt) {
        Map<String, String> data = new HashMap<>();
        data.put("liveVersion", "1"); data.put("liveAction", action); data.put("liveKind", kind);
        data.put("liveKey", "opaque-event-key"); data.put("liveExpiresAt", String.valueOf(expiresAt));
        data.put("liveEnglish", "0"); data.put("liveCount", "401"); data.put("liveDone", "7");
        data.put("liveTotal", "20"); data.put("liveRest", "0");
        return data;
    }

    @Test public void parsesOnlyKnownLiveKindsAndBoundsNumbers() {
        MizanLiveFcmState state = MizanLiveFcmState.parse(payload("update", "queue", 2_000), 1_000);
        assertNotNull(state);
        assertEquals("queue", state.kind);
        assertEquals(400, state.count);
        assertEquals(7, state.done);
        assertEquals(20, state.total);
        assertNull(MizanLiveFcmState.parse(payload("update", "ranking", 2_000), 1_000));
        assertNull(MizanLiveFcmState.parse(payload("update", "queue", 1_000), 1_000));
    }

    @Test public void acceptsAUsefulShortLivedEndEvent() {
        MizanLiveFcmState state = MizanLiveFcmState.parse(payload("end", "session", 1_060), 1_000);
        assertNotNull(state);
        assertEquals("end", state.action);
    }
}
