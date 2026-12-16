package kw.edu.mizan.app;

import java.util.Map;
import kw.edu.livekit.LiveFcm;

/** Closed allowlist for server-authored Mizan live state; no human-entered text is accepted. */
final class MizanLiveFcmState {
    final String action, kind, key;
    final boolean english, overrun, rest;
    final long expiresAt, expectedAt, startedAt;
    final int count, done, total, activePanels, pausedPanels;

    private MizanLiveFcmState(String action, String kind, String key, boolean english, boolean overrun, boolean rest,
            long expiresAt, long expectedAt, long startedAt, int count, int done, int total, int activePanels, int pausedPanels) {
        this.action = action; this.kind = kind; this.key = key; this.english = english;
        this.overrun = overrun; this.rest = rest; this.expiresAt = expiresAt;
        this.expectedAt = expectedAt; this.startedAt = startedAt; this.count = count; this.done = done; this.total = total; this.activePanels = activePanels; this.pausedPanels = pausedPanels;
    }

    static MizanLiveFcmState parse(Map<String, String> data, long now) {
        LiveFcm.Event event = LiveFcm.parse(data, now);
        if (event == null || !("queue".equals(event.kind) || "session".equals(event.kind)
                || "panel".equals(event.kind) || "manager".equals(event.kind) || "done".equals(event.kind))) return null;
        long expiry = number(data.get("liveExpiresAt"), 0, Long.MAX_VALUE);
        if (expiry <= now) return null;
        return new MizanLiveFcmState(event.action, event.kind, event.key,
                "1".equals(data.get("liveEnglish")), "1".equals(data.get("liveOverrun")),
                "1".equals(data.get("liveRest")), expiry,
                number(data.get("liveExpectedAt"), 0, Long.MAX_VALUE),
                number(data.get("liveStartedAt"), 0, Long.MAX_VALUE),
                (int) number(data.get("liveCount"), 0, 400), (int) number(data.get("liveDone"), 0, 10_000),
                (int) number(data.get("liveTotal"), 0, 10_000), (int) number(data.get("liveActivePanels"), 0, 10_000),
                (int) number(data.get("livePausedPanels"), 0, 10_000));
    }

    private static long number(String value, long min, long max) {
        try { long n = Long.parseLong(value); return Math.max(min, Math.min(max, n)); }
        catch (RuntimeException ignored) { return min; }
    }
}
