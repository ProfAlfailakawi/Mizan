package kw.edu.mizan.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Locale;
import kw.edu.glancekit.GlanceApp;
import kw.edu.glancekit.GlanceLimits;
import kw.edu.glancekit.GlanceState;
import kw.edu.glancekit.GlanceWidgetProvider;
import org.json.JSONObject;

/** This app's half of GlanceKit: «دوري الآن» and «موعدي», in the iPhone widgets' mihrab. A tap only opens the app. */
public final class MizanGlanceApp implements GlanceApp {
    private static final int WIDE_DP = 220;

    @Override public String baseUrl() { return "https://" + MainActivity.APP_LINK_HOST; }
    @Override public String apiPath() { return "/api/widget"; }
    /**
     * For a running turn. The iPhone says old after 10 minutes, but Android only asks every 30 (a push comes sooner), so
     * the face would be dimmed most of the time; the time of the reading is printed instead.
     */
    @Override public GlanceLimits limits() { return new GlanceLimits(45, 90); }

    @Override
    public boolean isActive(JSONObject reading) {
        MizanGlance g = MizanGlance.parse(reading);
        return g != null && g.live();
    }

    @Override public long[] moments(JSONObject reading, long now) { return new long[0]; }

    @Override
    @SuppressWarnings("unchecked")
    public Class<? extends GlanceWidgetProvider>[] providers() {
        return new Class[] {MizanNowWidget.class, MizanNextWidget.class};
    }

    @Override
    public RemoteViews render(Context context, Class<? extends GlanceWidgetProvider> provider, int widthDp, int heightDp, GlanceState state) {
        boolean next = provider == MizanNextWidget.class;
        MizanGlance g = MizanGlance.parse(state.reading);
        boolean english = g != null ? g.english : !"ar".equals(Locale.getDefault().getLanguage());
        boolean wide = widthDp >= WIDE_DP;
        // What a launcher has not measured yet is drawn as the smallest placed size.
        int width = widthDp > 0 ? widthDp : 160, height = heightDp > 0 ? heightDp : 150;
        if (state.locked || g == null) return calm(context, next, wide, width, height, english, state);
        boolean old = state.kind == GlanceState.Kind.OLD;
        // A running turn always says when it was read; a quiet day only once old.
        String time = old || g.live() ? (english ? "Updated " : "آخر تحديث ") + MizanGlance.time(state.checkedAt, english) : "";
        RemoteViews views;
        if (next) {
            views = base(context, wide ? (old ? R.layout.widget_mizan_next_wide_old : R.layout.widget_mizan_next_wide)
                : (old ? R.layout.widget_mizan_next_old : R.layout.widget_mizan_next), english);
            views.setTextViewText(R.id.gw_title, english ? "Next for you" : "موعدي");
            views.setTextViewText(R.id.gw_when, g.when());
            text(views, R.id.gw_competition, g.competition);
            // The shortest widget keeps the date and the committee.
            text(views, R.id.gw_committee, g.committee.isEmpty() ? "" : (english ? "Committee: " : "اللجنة: ") + g.committee);
            text(views, R.id.gw_hall, g.hall.isEmpty() || (!wide && height < 140) ? "" : (english ? "Hall: " : "القاعة: ") + g.hall);
            views.setContentDescription(android.R.id.background, g.when() + " " + g.competition + " " + g.committee + " " + g.hall + " " + time);
        } else {
            views = base(context, wide ? (old ? R.layout.widget_mizan_now_wide_old : R.layout.widget_mizan_now_wide)
                : (old ? R.layout.widget_mizan_now_old : R.layout.widget_mizan_now), english);
            int artWidth = wide ? 118 : width - 16;
            int artHeight = wide ? height - 16 : height - (height < 140 ? 30 : 40);
            art(context, views, artWidth, artHeight, !old && g.live(), !old && "queue".equals(g.phase) ? g.ahead : -1);
            String hero = g.hero();
            boolean number = hero.matches("\\d+");
            views.setTextViewText(R.id.gw_kicker, g.kicker());
            views.setTextViewText(R.id.gw_hero, hero);
            views.setTextViewTextSize(R.id.gw_hero, android.util.TypedValue.COMPLEX_UNIT_SP,
                number ? (height < 140 ? 32 : wide ? 50 : 42) : (height < 140 ? 17 : 21));
            if (wide) {
                views.setTextViewText(R.id.gw_headline, g.headline());
                text(views, R.id.gw_support, g.support());
                text(views, R.id.gw_competition, g.headline().equals(g.competition) ? "" : g.competition);
            } else {
                text(views, R.id.gw_support, old || height < 140 ? "" : "queue".equals(g.phase) ? g.support() : g.competition);
            }
            views.setContentDescription(android.R.id.background, g.headline() + ". " + g.support() + " " + time);
        }
        text(views, R.id.gw_time, time);
        views.setOnClickPendingIntent(android.R.id.background, open(context));
        return views;
    }

    private static void text(RemoteViews views, int id, String value) {
        views.setTextViewText(id, value);
        views.setViewVisibility(id, value.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static void art(Context context, RemoteViews views, int width, int height, boolean lit, int ahead) {
        views.setImageViewBitmap(R.id.gw_niche, MizanArt.niche(context, width, height));
        views.setImageViewBitmap(R.id.gw_gold, MizanArt.gold(context, width, height, lit, ahead));
    }

    private static RemoteViews base(Context context, int layout, boolean english) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setInt(android.R.id.background, "setLayoutDirection", english ? View.LAYOUT_DIRECTION_LTR : View.LAYOUT_DIRECTION_RTL);
        return views;
    }

    /** Signed out, nothing yet, too old, or on a lock screen: the unlit lamp and a sentence, nothing about any turn. */
    private RemoteViews calm(Context context, boolean next, boolean wide, int width, int height, boolean english, GlanceState state) {
        RemoteViews views = base(context, R.layout.widget_mizan_calm, english);
        art(context, views, width - 16, height - 16, false, -1);
        String words;
        if (state.locked) words = english ? "Open Mizan" : "افتح ميزان";
        else if (state.kind == GlanceState.Kind.EXPIRED) words = english ? "Open Mizan for the latest" : "افتح ميزان لمعرفة الجديد";
        else if (next) words = english ? "Your next date shows here" : "موعدك القادم يظهر هنا";
        else words = english ? "Your place in the competition shows here" : "يظهر دورك في المسابقة هنا";
        views.setTextViewText(R.id.gw_words, words);
        if (width < 140) views.setTextViewTextSize(R.id.gw_words, android.util.TypedValue.COMPLEX_UNIT_SP, 11);
        views.setOnClickPendingIntent(android.R.id.background, open(context));
        return views;
    }

    /** Just the app. Nothing is changed by a tap. */
    private static PendingIntent open(Context context) {
        Intent intent = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN);
        return PendingIntent.getActivity(context, 40, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
