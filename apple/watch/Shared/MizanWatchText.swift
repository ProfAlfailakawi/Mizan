import Foundation

// MARK: - The wrist's words (every string the watch app and its faces can show)
//
// Arabic first, with English. Short plain lines for a glance; clock times in Latin digits. Numbers and states only: no name,
// no access code, no question, no result, no ranking, no judge's mark. The wrist never says more than the Lock Screen card does.

struct MizanWatchText: Equatable {
    let arabic: Bool

    static var current: MizanWatchText { MizanWatchText(arabic: WatchKitWords.isArabic()) }

    var appName: String { arabic ? "ميزان" : "Mizan" }

    /// The kit's shared lines (the clock, «آخر تحديث», «بعد 3», «س من ص», «على الآيفون فقط»); the seven states are Mizan's own below.
    var kit: WatchKitWords {
        WatchKitWords(arabic: arabic, appName: appName, nothingToday: noTurn, nothingShort: noTurnShort, dayDone: tested, holiday: noTurn)
    }

    // MARK: States (the kit's seven, in Mizan's nouns)

    var waiting: String { arabic ? "افتح ميزان على الآيفون" : "Open Mizan on your iPhone" }
    var waitingDetail: String { arabic ? "تصل بياناتك إلى الساعة بعد أول فتح." : "Your data comes over after you open it once." }
    var signedOut: String { arabic ? "سجّل الدخول من تطبيق الآيفون" : "Sign in on the iPhone app" }
    var stale: String { arabic ? "لم تصل قراءة اليوم بعد" : "Today's reading hasn't arrived" }
    var staleDetail: String { arabic ? "افتح ميزان على الآيفون ليصل." : "Open Mizan on your iPhone to bring it over." }
    var openOnPhone: String { arabic ? "افتح ميزان على الآيفون" : "Open Mizan on your iPhone" }
    var openOnPhoneDetail: String { arabic ? "هذا الدور يُتابَع من الآيفون." : "This role is followed on the iPhone." }
    var openPhoneShort: String { kit.openPhoneShort }
    var openToRefresh: String { arabic ? "افتح ميزان على الآيفون للتحديث" : "Open Mizan on your iPhone to refresh" }
    var handoff: String { kit.openOnPhone }
    var openSession: String { arabic ? "افتح الجلسة" : "Open the session" }
    var openSessionOnPhone: String { arabic ? "افتح الجلسة على الآيفون" : "Open the session on iPhone" }

    func lastUpdate(_ when: String) -> String { kit.lastUpdate(when) }

    func lines(title: String, detail: String? = nil, footnote: String? = nil) -> WatchKitWords.Lines {
        WatchKitWords.Lines(title: title, detail: detail, footnote: footnote)
    }

    // MARK: Participant

    var noTurn: String { arabic ? "لا دور الآن" : "No turn yet" }
    var noTurnShort: String { arabic ? "لا دور" : "No turn" }
    var yourTurn: String { arabic ? "دورك" : "Your turn" }
    var youAreNext: String { arabic ? "أنت التالي" : "You are next" }
    var nextShort: String { arabic ? "التالي" : "Next" }
    var nowShort: String { arabic ? "الآن" : "Now" }
    var goInNow: String { arabic ? "تفضّل الآن" : "Please go in now" }
    var tested: String { arabic ? "تم اختبارك" : "You have been tested" }
    func ahead(_ n: Int) -> String { n <= 0 ? youAreNext : kit.ahead(n) }
    func expected(_ clock: String) -> String { arabic ? "المتوقع \(clock)" : "Expected \(clock)" }
    /// «موعدك غداً 09:00» / "Your slot: Tomorrow 09:00".
    func appointment(_ when: String) -> String { arabic ? "موعدك \(when)" : "Your slot: \(when)" }
    var appointmentShort: String { arabic ? "موعدك" : "Your slot" }

    // MARK: Judge

    /// «اختبرت 7 من 20» / "7 of 20 tested"; without a total: «اختبرت 7» / "7 tested".
    func tested(_ done: Int, of total: Int) -> String {
        if total > 0 { return arabic ? "اختبرت \(done) من \(total)" : "\(done) of \(total) tested" }
        return arabic ? "اختبرت \(done)" : "\(done) tested"
    }
    func waitingLine(_ n: Int) -> String { arabic ? "\(n) في الانتظار" : "\(n) waiting" }
    var sessionNow: String { arabic ? "الجلسة الجارية" : "Current session" }
    var between: String { arabic ? "بين جلستين" : "Between sessions" }
    var noSession: String { arabic ? "لا جلسة الآن" : "No session now" }
    var committeePaused: String { arabic ? "اللجنة متوقفة" : "Committee paused" }
    var longer: String { arabic ? "مضى وقت أطول من المعتاد" : "Longer than usual" }
    var shortBreak: String { arabic ? "استراحة قصيرة؟" : "A short break?" }
    var sessionShort: String { arabic ? "الجلسة" : "Session" }

    // MARK: Operations manager

    func testedOf(_ done: Int, _ total: Int) -> String { kit.group(done, of: total) }
    var committees: String { arabic ? "اللجان" : "Committees" }
    var allQuiet: String { arabic ? "لا شيء يحتاج انتباهك" : "Nothing needs you" }
    func openIncidents(_ n: Int) -> String { arabic ? (n == 1 ? "حادثة مفتوحة" : "حوادث مفتوحة: \(n)") : (n == 1 ? "1 open incident" : "\(n) open incidents") }
    var emergencyPause: String { arabic ? "تجميد طارئ" : "Emergency pause" }
    var noCommittees: String { arabic ? "لا لجان بعد" : "No committees yet" }
    var lateTag: String { arabic ? "متأخرة" : "Late" }

    /// «لا أحد ينتظر» · «واحد ينتظر» · «اثنان ينتظران» · «4 ينتظرون» · «12 ينتظر».
    func queueLine(_ n: Int) -> String {
        if arabic {
            switch n {
            case ...0: return "لا أحد ينتظر"
            case 1: return "واحد ينتظر"
            case 2: return "اثنان ينتظران"
            case 3...10: return "\(n) ينتظرون"
            default: return "\(n) ينتظر"
            }
        }
        return n <= 0 ? "Nobody waiting" : "\(n) waiting"
    }

    func committeeStatus(_ key: String) -> String {
        switch key {
        case "ready": return arabic ? "جاهزة" : "Ready"
        case "testing": return arabic ? "تختبر الآن" : "Testing"
        case "paused": return arabic ? "متوقفة" : "Paused"
        case "offline": return arabic ? "غير متصلة" : "Offline"
        default: return ""
        }
    }

    // MARK: Competition or organisation manager

    func day(_ n: Int, of total: Int) -> String { arabic ? "اليوم \(n) من \(total)" : "Day \(n) of \(total)" }
    func backlog(_ n: Int) -> String { arabic ? "بانتظار المراجعة: \(n)" : "\(n) to review" }
    var nothingToReview: String { arabic ? "لا شيء بانتظارك" : "Nothing waiting" }
    func waitingCount(_ n: Int) -> String { kit.waitingCount(n) }

    func competitionStatus(_ key: String) -> String {
        switch key {
        case "draft": return arabic ? "مسودة" : "Draft"
        case "configured": return arabic ? "مُعدّة" : "Set up"
        case "registration_open": return arabic ? "التسجيل مفتوح" : "Registration open"
        case "registration_closed": return arabic ? "التسجيل مغلق" : "Registration closed"
        case "live": return arabic ? "جارية الآن" : "Live now"
        case "paused": return arabic ? "متوقفة مؤقتًا" : "Paused"
        case "judging_complete": return arabic ? "اكتمل التحكيم" : "Judging complete"
        case "completed": return arabic ? "انتهت" : "Finished"
        case "archived": return arabic ? "مؤرشفة" : "Archived"
        default: return ""
        }
    }

    // MARK: Widget gallery

    var faceName: String { arabic ? "ميزان" : "Mizan" }
    var faceDescription: String { arabic ? "الرقم الواحد الذي يهمّك الآن: دورك أو ما ينتظرك." : "The one number that matters now: your turn, or what waits for you." }
    var stackName: String { arabic ? "اليوم" : "Today" }
    var stackDescription: String { arabic ? "بطاقة ترتفع في المجموعة الذكية يوم موعدك أو حين يحتاجك شيء." : "A card the Smart Stack raises on your day or when something needs you." }
    var actionTitle: String { arabic ? "افتح الجلسة" : "Open the session" }

    // MARK: Spoken labels (the faces and the app say the same short thing)

    func spoken(_ parts: [String]) -> String { parts.filter { !$0.isEmpty }.joined(separator: arabic ? "، " : ", ") }
}
