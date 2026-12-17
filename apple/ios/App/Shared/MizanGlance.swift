import Foundation

// MARK: - What the Home Screen widgets show
//
// The server's answer (server/widget-reading.ts) and the app's own reading have this one shape, in the Live Activity card's words.
// A competition, a turn, a committee, a hall and counts. Never a person's name, a queue number, a question, a score, a result or a
// rank. Foundation only, so the unit tests run it.

struct MizanGlance: Codable, Equatable, Sendable {
    var english: Bool
    var role: String
    /// «idle», «queue», «session», «done» (participant), «panel» (judge), «manager», «overview» (everyone else).
    var phase: String
    var competition: String
    /// A participant's status word while no turn is running («مقبول», «سجّلت حضورك»).
    var status: String? = nil
    var ahead: Int? = nil
    var expectedAt: Int? = nil
    var committee: String? = nil
    var hall: String? = nil
    var done: Int? = nil
    var total: Int? = nil
    var waiting: Int? = nil
    var panels: Int? = nil
    var paused: Int? = nil
    var day: Int? = nil
    var days: Int? = nil
    /// `yyyy-MM-dd`.
    var startDate: String? = nil
    var slot: String? = nil

    /// The reading the previous version's widgets saved, so they do not go blank between the update and the first launch.
    static func from(_ b: MizanBriefing) -> MizanGlance {
        let english = !b.headline.unicodeScalars.contains { (0x0600...0x06FF).contains($0.value) }
        var g = MizanGlance(english: english, role: b.role, phase: "idle", competition: b.detail)
        switch b.role == "participant" ? b.turn : nil {
        case "in_queue": g.phase = "queue"; g.ahead = b.primary
        case "in_session": g.phase = "session"
        default: g.status = b.headline
        }
        return g
    }

    /// While a turn or a committee is running; outside that the reading keeps for a day.
    var live: Bool { ["queue", "session", "panel", "manager"].contains(phase) }
    static let liveLimits = GlanceLimits(oldMinutes: 10, expiredMinutes: 30)
    static let quietLimits = GlanceLimits(oldMinutes: 24 * 60, expiredMinutes: 48 * 60)
    var limits: GlanceLimits { live ? Self.liveLimits : Self.quietLimits }
    func age(checkedAt: Date, now: Date) -> GlanceAge { limits.age(of: checkedAt, at: now) }

    /// The page each widget opens (always one the page publishes for that role).
    var destination: String {
        switch role {
        case "participant": return "journey"
        case "judge", "head_judge": return "n.panel"
        case "comp_admin": return "overview"
        default: return "n.competitions"
        }
    }

    /// For StandBy and the Smart Stack: only a real moment rises.
    var relevance: Float {
        switch phase {
        case "session": return 100
        case "queue": return (ahead ?? 9) <= 3 ? 80 : 50
        case "panel", "manager": return 30
        default: return 0
        }
    }
}

// MARK: - Words

enum MizanGlanceWords {
    static func ago(_ en: Bool) -> String { en ? "Updated " : "آخر تحديث " }
    static func openApp(_ en: Bool) -> String { en ? "Open Mizan for the latest" : "افتح ميزان لمعرفة الجديد" }
    static func empty(_ en: Bool) -> String { en ? "Your place in the competition shows here" : "يظهر دورك في المسابقة هنا" }

    /// The small word above the hero.
    static func kicker(_ g: MizanGlance) -> String {
        let en = g.english
        switch g.phase {
        case "queue": return (g.ahead ?? 0) == 0 ? (en ? "Your turn is near" : "اقترب دورك") : (en ? "Before you" : "قبلك")
        case "session": return en ? "Your turn" : "دورك الآن"
        case "panel": return en ? "Tested" : "اختبرت"
        case "manager": return en ? "Committees testing" : "لجان تعمل الآن"
        case "done": return en ? "Your session" : "اختبارك"
        default: return en ? "Competition" : "المسابقة"
        }
    }

    /// The hero: a number where there is one, else a short word.
    static func hero(_ g: MizanGlance) -> String {
        let en = g.english
        switch g.phase {
        case "queue": return (g.ahead ?? 0) == 0 ? (en ? "You are next" : "أنت التالي") : "\(g.ahead ?? 0)"
        case "session": return en ? "Go in" : "تفضّل"
        case "panel": return "\(g.done ?? 0)"
        case "manager": return "\(g.panels ?? 0)"
        case "done": return en ? "Completed" : "تم"
        default: return g.status ?? (en ? "Mizan" : "ميزان")
        }
    }

    /// The whole answer in one line, the same words as the Live Activity card.
    static func headline(_ g: MizanGlance) -> String {
        let en = g.english
        switch g.phase {
        case "queue": return (g.ahead ?? 0) == 0 ? (en ? "You are next" : "أنت التالي") : (en ? "\(g.ahead ?? 0) before you" : "دورك بعد \(g.ahead ?? 0)")
        case "session": return en ? "Please go in now" : "تفضّل الآن"
        case "panel":
            if let total = g.total, total > 0 { return en ? "\(g.done ?? 0) of \(total) tested" : "اختبرت \(g.done ?? 0) من \(total)" }
            return en ? "\(g.done ?? 0) tested" : "اختبرت \(g.done ?? 0)"
        case "manager": return en ? "Committees testing: \(g.panels ?? 0)" : "لجان تعمل الآن: \(g.panels ?? 0)"
        case "done": return en ? "You have been tested" : "تم اختبارك"
        default: return g.status ?? (g.competition.isEmpty ? (en ? "Mizan" : "ميزان") : g.competition)
        }
    }

    /// The quieter line under the hero. The hall and committee belong to «موعدي», not here.
    static func support(_ g: MizanGlance) -> String {
        let en = g.english
        switch g.phase {
        case "queue": return g.expectedAt.map { (en ? "Expected about " : "المتوقع قرابة ") + time($0, english: en) } ?? ""
        case "session": return en ? "The committee is ready for you" : "اللجنة بانتظارك"
        case "panel":
            let of = (g.total ?? 0) > 0 ? (en ? "of \(g.total!)" : "من \(g.total!)") : ""
            return [of, waiting(g)].filter { !$0.isEmpty }.joined(separator: " · ")
        case "manager":
            var parts = [en ? "\(g.waiting ?? 0) waiting" : "\(g.waiting ?? 0) في الانتظار"]
            if let p = g.paused, p > 0 { parts.append(en ? "\(p) paused" : "\(p) متوقفة") }
            return parts.joined(separator: " · ")
        case "done": return en ? "May God reward you" : "تقبّل الله منك"
        default: return dayLine(g)
        }
    }

    static func waiting(_ g: MizanGlance) -> String {
        let n = g.waiting ?? 0
        return n > 0 ? (g.english ? "\(n) waiting" : "\(n) في الانتظار") : ""
    }

    /// «اليوم 2 من 4», else the day it starts.
    static func dayLine(_ g: MizanGlance) -> String {
        let en = g.english
        if let day = g.day, let days = g.days, day > 0, days > 0, day <= days { return en ? "Day \(day) of \(days)" : "اليوم \(day) من \(days)" }
        if let text = g.startDate, let date = date(text, english: en) { return en ? "Starts \(date)" : "تبدأ \(date)" }
        return ""
    }

    /// «12 يناير» from `yyyy-MM-dd`; nothing for any other shape. No time-zone arithmetic: the competition's own calendar day.
    static func date(_ text: String, english: Bool) -> String? {
        let parts = text.prefix(10).split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, (1...12).contains(parts[1]), (1...31).contains(parts[2]) else { return nil }
        let ar = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
        let en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        return "\(parts[2]) \((english ? en : ar)[parts[1] - 1])"
    }

    /// A clock time in Kuwait, Latin digits as the card shows them.
    static func time(_ at: Int, english: Bool) -> String {
        let minutes = (((at + 3 * 3600) % 86_400) + 86_400) % 86_400 / 60
        let hour = minutes / 60, twelve = hour % 12 == 0 ? 12 : hour % 12
        let minute = minutes % 60 < 10 ? "0\(minutes % 60)" : "\(minutes % 60)"
        return "\(twelve):\(minute) " + (english ? (hour < 12 ? "AM" : "PM") : (hour < 12 ? "ص" : "م"))
    }
}

// MARK: - One competition of the signed-in manager (the selectable widget). Written by the app only.

struct MizanCompetitionCard: Codable, Equatable, Hashable, Sendable {
    var id: String
    var name: String
    var status: String
    var venue: String
    var startDate: String
    var day: Int
    var days: Int
    var current: Bool

    func words(english: Bool) -> String {
        switch status {
        case "live": return english ? "Running" : "جارية"
        case "completed", "archived": return english ? "Finished" : "انتهت"
        case "registration_open", "registration": return english ? "Registration open" : "التسجيل مفتوح"
        default: return english ? "In preparation" : "قيد الإعداد"
        }
    }

    /// The chosen one, else «تلقائي»: the running one, else the current one. `lost` when the choice is no longer theirs.
    static func pick(_ chosen: String?, from list: [MizanCompetitionCard]) -> (card: MizanCompetitionCard?, lost: Bool) {
        let auto = list.first { $0.current && $0.status == "live" } ?? list.first { $0.status == "live" } ?? list.first { $0.current } ?? list.first
        guard let chosen, !chosen.isEmpty else { return (auto, false) }
        if let found = list.first(where: { $0.id == chosen }) { return (found, false) }
        return (auto, true)
    }
}

/// The participant's own status where no turn is running. A refused or withdrawn application stays in the app.
enum MizanGlanceStatus {
    static func word(_ status: String, english: Bool) -> String? {
        switch status {
        case "submitted", "under_review": return english ? "Under review" : "طلبك قيد المراجعة"
        case "approved": return english ? "Accepted" : "مقبول"
        case "checked_in": return english ? "Checked in" : "سجّلت حضورك"
        default: return nil
        }
    }
}
