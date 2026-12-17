package kw.edu.mizan.app;

import java.util.Locale;
import org.json.JSONObject;

/**
 * The server's reading (server/widget-reading.ts) and the words said about it, the same as apple/ios/App/Shared/MizanGlance.swift.
 * A competition, a turn, a committee, a hall and counts: never a person's name, a queue number, a question, a score or a rank.
 * The server gives a key to participants only. No Android types, so the unit tests run it.
 */
final class MizanGlance {
    boolean english;
    /** «idle», «queue», «session», «done». */
    String phase = "idle";
    String competition = "";
    String status = "";
    int ahead;
    /** Seconds; 0 when unknown. */
    long expectedAt;
    String committee = "";
    String hall = "";
    int day;
    int days;
    String startDate = "";
    String slot = "";

    static MizanGlance parse(JSONObject r) {
        if (r == null || !r.has("phase")) return null;
        MizanGlance g = new MizanGlance();
        g.english = r.optBoolean("english");
        g.phase = r.optString("phase");
        g.competition = r.optString("competition");
        g.status = r.optString("status");
        g.ahead = Math.max(0, r.optInt("ahead"));
        g.expectedAt = r.optLong("expectedAt");
        g.committee = r.optString("committee");
        g.hall = r.optString("hall");
        g.day = r.optInt("day");
        g.days = r.optInt("days");
        g.startDate = r.optString("startDate");
        g.slot = r.optString("slot");
        return g;
    }

    boolean live() {
        return "queue".equals(phase) || "session".equals(phase);
    }

    private String say(String en, String ar) {
        return english ? en : ar;
    }

    /** The small word above the hero. */
    String kicker() {
        switch (phase) {
            case "queue": return ahead == 0 ? say("Your turn is near", "اقترب دورك") : say("Before you", "قبلك");
            case "session": return say("Your turn", "دورك الآن");
            case "done": return say("Your session", "اختبارك");
            default: return say("Competition", "المسابقة");
        }
    }

    /** The hero: a number where there is one, else a short word. */
    String hero() {
        switch (phase) {
            case "queue": return ahead == 0 ? say("You are next", "أنت التالي") : String.valueOf(ahead);
            case "session": return say("Go in", "تفضّل");
            case "done": return say("Completed", "تم");
            default: return status.isEmpty() ? say("Mizan", "ميزان") : status;
        }
    }

    /** The whole answer in one line, the same words as the Live Activity card. */
    String headline() {
        switch (phase) {
            case "queue": return ahead == 0 ? say("You are next", "أنت التالي") : say(ahead + " before you", "دورك بعد " + ahead);
            case "session": return say("Please go in now", "تفضّل الآن");
            case "done": return say("You have been tested", "تم اختبارك");
            default: return !status.isEmpty() ? status : !competition.isEmpty() ? competition : say("Mizan", "ميزان");
        }
    }

    String support() {
        switch (phase) {
            case "queue": return expectedAt > 0 ? say("Expected about ", "المتوقع قرابة ") + time(expectedAt * 1000, english) : "";
            case "session": return say("The committee is ready for you", "اللجنة بانتظارك");
            case "done": return say("May God reward you", "تقبّل الله منك");
            default: return dayLine();
        }
    }

    /** «اليوم 2 من 4», else the day it starts. */
    String dayLine() {
        if (day > 0 && days > 0 && day <= days) return say("Day " + day + " of " + days, "اليوم " + day + " من " + days);
        String date = date(startDate, english);
        return date.isEmpty() ? "" : say("Starts " + date, "تبدأ " + date);
    }

    /** «ما موعدي القادم؟»: the slot, else the day, else the status. */
    String when() {
        if (!slot.isEmpty()) return slot;
        String line = dayLine();
        if (!line.isEmpty()) return line;
        return status.isEmpty() ? say("Date not set", "الموعد لم يُحدّد") : status;
    }

    /** «12 يناير» from yyyy-MM-dd; nothing for any other shape. The competition's own calendar day. */
    static String date(String text, boolean english) {
        if (!text.matches("\\d{4}-\\d{2}-\\d{2}.*")) return "";
        int month = Integer.parseInt(text.substring(5, 7)), day = Integer.parseInt(text.substring(8, 10));
        if (month < 1 || month > 12 || day < 1 || day > 31) return "";
        String[] months = english ? new String[] {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"}
            : new String[] {"يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"};
        return day + " " + months[month - 1];
    }

    /** A clock time in Kuwait, Latin digits as the card shows them. */
    static String time(long at, boolean english) {
        long minutes = Math.floorMod((at + 3 * 3600_000L) / 60_000, 1440L);
        long hour = minutes / 60;
        return String.format(Locale.ROOT, "%d:%02d ", hour % 12 == 0 ? 12 : hour % 12, minutes % 60)
            + (english ? (hour < 12 ? "AM" : "PM") : (hour < 12 ? "ص" : "م"));
    }
}
