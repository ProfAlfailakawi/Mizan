package kw.edu.mizan.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/**
 * The competition hall's signature, as apple/ios/App/Shared/MizanGlanceArt.swift draws it: a mihrab arch in gold hairlines,
 * a hanging lamp lit only while a turn is running, and beads climbing the arch. No logo, no image file, no Quran text.
 * Masks only: the layout tints them, so day and night follow the launcher.
 */
final class MizanArt {
    private MizanArt() {}

    private static float density(Context context) {
        // Capped: a widget's pictures travel between processes.
        return Math.min(context.getResources().getDisplayMetrics().density, 2f);
    }

    private static Paint pen(float width, int alpha) {
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(0xFFFFFFFF);
        paint.setAlpha(alpha);
        paint.setStrokeWidth(width);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStyle(width > 0 ? Paint.Style.STROKE : Paint.Style.FILL);
        return paint;
    }

    /** A point of the pointed arch: 0…0.5 climbs the right side, 0.5…1 descends the left. */
    static float[] point(float t, RectF r) {
        boolean right = t <= 0.5f;
        float u = right ? t * 2 : (1 - t) * 2;
        float spring = r.top + r.height() * 0.52f, x, y;
        if (u < 0.35f) {
            x = r.right;
            y = r.bottom + (spring - r.bottom) * (u / 0.35f);
        } else {
            float s = (u - 0.35f) / 0.65f, v = 1 - s;
            x = v * v * v * r.right + 3 * v * v * s * r.right + 3 * v * s * s * (r.centerX() + r.width() * 0.2f) + s * s * s * r.centerX();
            y = v * v * v * spring + 3 * v * v * s * (r.top + r.height() * 0.24f) + 3 * v * s * s * (r.top + r.height() * 0.12f) + s * s * s * r.top;
        }
        return new float[] {right ? x : r.centerX() * 2 - x, y};
    }

    private static Path arch(RectF r) {
        Path path = new Path();
        for (int i = 0; i <= 64; i++) {
            float[] p = point(i / 64f, r);
            if (i == 0) path.moveTo(p[0], p[1]);
            else path.lineTo(p[0], p[1]);
        }
        return path;
    }

    /** Where your bead stands: nearer the apex as fewer are before you. */
    static float climb(int ahead) {
        return 0.40f - Math.min(Math.max(ahead, 0), 6) * 0.055f;
    }

    private static Bitmap canvas(Context context, int widthDp, int heightDp) {
        float d = density(context);
        return Bitmap.createBitmap(Math.max(1, (int) (widthDp * d)), Math.max(1, (int) (heightDp * d)), Bitmap.Config.ARGB_8888);
    }

    private static RectF outer(Bitmap b, float d) {
        return new RectF(5 * d, 3 * d, b.getWidth() - 5 * d, b.getHeight() - 3 * d);
    }

    /** The two hairlines of the arch. */
    static Bitmap niche(Context context, int widthDp, int heightDp) {
        float d = density(context);
        Bitmap out = canvas(context, widthDp, heightDp);
        Canvas canvas = new Canvas(out);
        RectF r = outer(out, d);
        canvas.drawPath(arch(r), pen(1 * d, 255));
        r.inset(5 * d, 5 * d);
        canvas.drawPath(arch(r), pen(0.7f * d, 128));
        return out;
    }

    /**
     * The gold parts: the lamp (filled while {@code lit}) and, in a queue ({@code ahead} 0 or more), your bead with those
     * before you, hollow, between it and the door.
     */
    static Bitmap gold(Context context, int widthDp, int heightDp, boolean lit, int ahead) {
        float d = density(context);
        Bitmap out = canvas(context, widthDp, heightDp);
        Canvas canvas = new Canvas(out);
        RectF r = outer(out, d);
        if (ahead >= 0) {
            float mine = climb(ahead);
            int shown = Math.min(ahead, 6);
            for (int i = 0; i < shown; i++) {
                float[] p = point(mine + (0.47f - mine) * (i + 1) / (shown + 1), r);
                canvas.drawCircle(p[0], p[1], 3 * d, pen(1.2f * d, 255));
            }
            float[] p = point(mine, r);
            canvas.drawCircle(p[0], p[1], 5.5f * d, pen(0, 255));
            canvas.drawCircle(p[0], p[1], 8 * d, pen(3 * d, 100));
        }
        float height = Math.min(26, heightDp * 0.18f), u = height * d / 30;
        canvas.translate(out.getWidth() / 2f - 10 * u, r.top + d);
        canvas.scale(u, u);
        canvas.drawLine(10, 0, 5, 12, pen(0.8f, 150));
        canvas.drawLine(10, 0, 15, 12, pen(0.8f, 150));
        Path glass = new Path();
        glass.moveTo(4, 12);
        glass.lineTo(16, 12);
        glass.quadTo(18, 20, 12, 24);
        glass.lineTo(8, 24);
        glass.quadTo(2, 20, 4, 12);
        if (lit) {
            canvas.drawOval(new RectF(-1, 7, 21, 29), pen(0, 46));
            canvas.drawPath(glass, pen(0, 255));
        }
        canvas.drawPath(glass, pen(1.2f, 255));
        canvas.drawRect(8.5f, 25, 11.5f, 28, pen(0, 255));
        return out;
    }
}
