import Foundation

// MARK: - What the page publishes for the native screens (src/native/nativeSnapshot.ts)
//
// Read-only. Foundation only, so the unit tests (apple/NativeTests) run these very files.
// Every field is optional on the wire: a page that is a version behind or ahead never breaks a screen.

extension KeyedDecodingContainer {
    func v<T: Decodable>(_ key: Key, _ fallback: T) -> T { (try? decodeIfPresent(T.self, forKey: key)) ?? fallback }
}

struct MizanCompetition: Codable, Equatable, Identifiable {
    var id = "", name = "", edition = "", status = "", start = "", end = "", venue = ""
    var registered = 0, approved = 0, attended = 0, day = 0, days = 0
    var current = false
    enum CodingKeys: String, CodingKey { case id, name, edition, status, start, end, venue, registered, approved, attended, day, days, current }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = c.v(.id, ""); name = c.v(.name, ""); edition = c.v(.edition, ""); status = c.v(.status, "")
        start = c.v(.start, ""); end = c.v(.end, ""); venue = c.v(.venue, "")
        registered = c.v(.registered, 0); approved = c.v(.approved, 0); attended = c.v(.attended, 0)
        day = c.v(.day, 0); days = c.v(.days, 0); current = c.v(.current, false)
    }
}

struct MizanCommitteeRef: Codable, Equatable {
    var code = "", name = "", hall = "", status = ""
    enum CodingKeys: String, CodingKey { case code, name, hall, status }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        code = c.v(.code, ""); name = c.v(.name, ""); hall = c.v(.hall, ""); status = c.v(.status, "")
    }
}

struct MizanParticipant: Codable, Equatable {
    struct Queue: Codable, Equatable {
        var number = 0, ahead = 0, waitMinutes = 0, expectedAt = ""
        enum CodingKeys: String, CodingKey { case number, ahead, waitMinutes, expectedAt }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            number = c.v(.number, 0); ahead = c.v(.ahead, 0); waitMinutes = c.v(.waitMinutes, 0); expectedAt = c.v(.expectedAt, "")
        }
    }
    struct Result: Codable, Equatable {
        var score = 0.0, status = "", category = ""
        enum CodingKeys: String, CodingKey { case score, status, category }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            score = c.v(.score, 0.0); status = c.v(.status, ""); category = c.v(.category, "")
        }
    }
    struct Certificate: Codable, Equatable {
        var number = "", issuedAt = ""
        enum CodingKeys: String, CodingKey { case number, issuedAt }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            number = c.v(.number, ""); issuedAt = c.v(.issuedAt, "")
        }
    }
    var id = "", code = "", name = "", status = "", category = "", riwaya = "", country = "", arrivalSlot = "", checkedInAt = ""
    var stage = 1
    var committee: MizanCommitteeRef?
    var queue: Queue?
    var resultHeld = false
    var result: Result?
    var certificate: Certificate?
    enum CodingKeys: String, CodingKey { case id, code, name, status, category, riwaya, country, arrivalSlot, checkedInAt, stage, committee, queue, resultHeld, result, certificate }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = c.v(.id, ""); code = c.v(.code, ""); name = c.v(.name, ""); status = c.v(.status, ""); category = c.v(.category, "")
        riwaya = c.v(.riwaya, ""); country = c.v(.country, ""); arrivalSlot = c.v(.arrivalSlot, ""); checkedInAt = c.v(.checkedInAt, "")
        stage = c.v(.stage, 1); committee = try? c.decodeIfPresent(MizanCommitteeRef.self, forKey: .committee)
        queue = try? c.decodeIfPresent(Queue.self, forKey: .queue); resultHeld = c.v(.resultHeld, false)
        result = try? c.decodeIfPresent(Result.self, forKey: .result); certificate = try? c.decodeIfPresent(Certificate.self, forKey: .certificate)
    }
}

struct MizanJudgeBoard: Codable, Equatable {
    struct Committee: Codable, Equatable {
        var code = "", name = "", hall = "", status = "", completed = 0, averageMinutes = 0, categories: [String] = []
        enum CodingKeys: String, CodingKey { case code, name, hall, status, completed, averageMinutes, categories }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            code = c.v(.code, ""); name = c.v(.name, ""); hall = c.v(.hall, ""); status = c.v(.status, "")
            completed = c.v(.completed, 0); averageMinutes = c.v(.averageMinutes, 0); categories = c.v(.categories, [])
        }
    }
    struct Entry: Codable, Equatable, Identifiable {
        var code = "", category = "", queueNumber = 0, status = ""
        var id: String { code + "#" + String(queueNumber) }
        enum CodingKeys: String, CodingKey { case code, category, queueNumber, status }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            code = c.v(.code, ""); category = c.v(.category, ""); queueNumber = c.v(.queueNumber, 0); status = c.v(.status, "")
        }
    }
    var committee: Committee?
    var queue: [Entry] = []
    var waiting = 0
    var inSession = false
    enum CodingKeys: String, CodingKey { case committee, queue, waiting, inSession }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        committee = try? c.decodeIfPresent(Committee.self, forKey: .committee)
        queue = c.v(.queue, []); waiting = c.v(.waiting, 0); inSession = c.v(.inSession, false)
    }
}

struct MizanAdminBoard: Codable, Equatable {
    struct Panel: Codable, Equatable, Identifiable {
        var id = "", code = "", name = "", hall = "", status = "", queue = 0, done = 0, judges = 0
        enum CodingKeys: String, CodingKey { case id, code, name, hall, status, queue, done, judges }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            id = c.v(.id, ""); code = c.v(.code, ""); name = c.v(.name, ""); hall = c.v(.hall, ""); status = c.v(.status, "")
            queue = c.v(.queue, 0); done = c.v(.done, 0); judges = c.v(.judges, 0)
        }
    }
    struct Results: Codable, Equatable {
        var total = 0, sealed = 0, published = 0, pending = 0
        enum CodingKeys: String, CodingKey { case total, sealed, published, pending }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            total = c.v(.total, 0); sealed = c.v(.sealed, 0); published = c.v(.published, 0); pending = c.v(.pending, 0)
        }
    }
    struct Person: Codable, Equatable, Identifiable {
        var id = "", code = "", name = "", status = "", category = "", committee = ""
        enum CodingKeys: String, CodingKey { case id, code, name, status, category, committee }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            id = c.v(.id, ""); code = c.v(.code, ""); name = c.v(.name, ""); status = c.v(.status, "")
            category = c.v(.category, ""); committee = c.v(.committee, "")
        }
    }
    struct Published: Codable, Equatable, Identifiable {
        var code = "", name = "", score = 0.0, category = ""
        var id: String { code + "|" + category }
        enum CodingKeys: String, CodingKey { case code, name, score, category }
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            code = c.v(.code, ""); name = c.v(.name, ""); score = c.v(.score, 0.0); category = c.v(.category, "")
        }
    }
    var total = 0
    var counts: [String: Int] = [:]
    var committees: [Panel] = []
    var results = Results()
    var participants: [Person] = []
    var published: [Published] = []
    enum CodingKeys: String, CodingKey { case total, counts, committees, results, participants, published }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        total = c.v(.total, 0); counts = c.v(.counts, [:]); committees = c.v(.committees, [])
        results = c.v(.results, Results()); participants = c.v(.participants, []); published = c.v(.published, [])
    }
}

struct MizanSnapshot: Codable, Equatable {
    var role = "", account = "", name = ""
    var ar = true
    var competition: MizanCompetition?
    var competitions: [MizanCompetition] = []
    var participant: MizanParticipant?
    var judge: MizanJudgeBoard?
    var admin: MizanAdminBoard?
    enum CodingKeys: String, CodingKey { case role, account, name, ar, competition, competitions, participant, judge, admin }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        role = c.v(.role, ""); account = c.v(.account, ""); name = c.v(.name, ""); ar = c.v(.ar, true)
        competition = try? c.decodeIfPresent(MizanCompetition.self, forKey: .competition)
        competitions = c.v(.competitions, [])
        participant = try? c.decodeIfPresent(MizanParticipant.self, forKey: .participant)
        judge = try? c.decodeIfPresent(MizanJudgeBoard.self, forKey: .judge)
        admin = try? c.decodeIfPresent(MizanAdminBoard.self, forKey: .admin)
    }
}

struct MizanNotification: Codable, Equatable, Identifiable {
    var id = "", title = "", body = "", category = "", priority = "normal", createdAt = "", sender = "", context = ""
    var read = false
    enum CodingKeys: String, CodingKey { case id, title, body, category, priority, createdAt, sender, read, context }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = c.v(.id, ""); title = c.v(.title, ""); body = c.v(.body, ""); category = c.v(.category, "")
        priority = c.v(.priority, "normal"); createdAt = c.v(.createdAt, ""); sender = c.v(.sender, "")
        context = c.v(.context, ""); read = c.v(.read, false)
    }
}

struct MizanNotifications: Codable, Equatable {
    var unread = 0
    var rows: [MizanNotification] = []
    enum CodingKeys: String, CodingKey { case unread, rows }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        unread = c.v(.unread, 0); rows = c.v(.rows, [])
    }
}

/// The whole of `window.__nativeData`.
struct MizanData: Codable, Equatable {
    var snapshot: MizanSnapshot?
    var notifications: MizanNotifications?
    enum CodingKeys: String, CodingKey { case snapshot, notifications }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        snapshot = try? c.decodeIfPresent(MizanSnapshot.self, forKey: .snapshot)
        notifications = try? c.decodeIfPresent(MizanNotifications.self, forKey: .notifications)
    }

    /// Never throws: an unreadable or empty answer is simply «nothing yet».
    static func decode(_ json: String) -> MizanData? {
        guard let data = json.data(using: .utf8), let d = try? JSONDecoder().decode(MizanData.self, from: data) else { return nil }
        return d
    }
}

// MARK: - Wording (the page's own Arabic labels)

enum MizanText {
    static func participantStatus(_ s: String) -> String {
        switch s {
        case "draft": return "مسودة"
        case "submitted": return "قيد الاستلام"
        case "under_review": return "قيد المراجعة"
        case "approved": return "مقبول"
        case "rejected": return "غير مقبول"
        case "checked_in": return "تم الحضور"
        case "in_queue": return "بالانتظار"
        case "in_session": return "داخل اللجنة"
        case "tested": return "انتهى اختباره"
        case "appealed": return "قيد الاعتراض"
        case "certified": return "حصل على الشهادة"
        default: return s.isEmpty ? "—" : s
        }
    }
    static func competitionStatus(_ s: String) -> String {
        switch s {
        case "draft": return "مسودة"
        case "configured": return "مُعدّة"
        case "registration_open": return "التسجيل مفتوح"
        case "registration_closed": return "التسجيل مغلق"
        case "live": return "جارية الآن"
        case "paused": return "متوقفة مؤقتًا"
        case "judging_complete": return "اكتمل التحكيم"
        case "results_sealed": return "النتائج مختومة"
        case "results_published": return "النتائج منشورة"
        case "completed": return "انتهت"
        case "archived": return "مؤرشفة"
        default: return s.isEmpty ? "—" : s
        }
    }
    static func committeeStatus(_ s: String) -> String {
        switch s {
        case "ready": return "جاهزة"
        case "testing": return "تختبر الآن"
        case "paused": return "متوقفة"
        case "offline": return "غير متصلة"
        default: return s.isEmpty ? "—" : s
        }
    }
    static func resultStatus(_ s: String) -> String {
        switch s {
        case "calculated": return "محسوبة"
        case "quality_checked": return "رُوجعت"
        case "approved": return "معتمدة"
        case "sealed": return "مختومة"
        case "published": return "منشورة"
        default: return s.isEmpty ? "—" : s
        }
    }
    static let journeySteps = ["التسجيل", "القبول", "الحضور", "الاختبار", "الشهادة"]

    /// `2027-03-04` or a full ISO-8601 time → a short Arabic date; the original text when it can't be read.
    static func shortDate(_ iso: String) -> String {
        guard let d = parse(iso) else { return iso.isEmpty ? "—" : iso }
        let f = DateFormatter(); f.locale = Locale(identifier: "ar"); f.dateStyle = .medium; f.timeStyle = .none
        return f.string(from: d)
    }
    static func shortTime(_ iso: String) -> String {
        guard let d = parse(iso) else { return "—" }
        let f = DateFormatter(); f.locale = Locale(identifier: "ar"); f.dateStyle = .none; f.timeStyle = .short
        return f.string(from: d)
    }
    static func parse(_ iso: String) -> Date? {
        guard !iso.isEmpty else { return nil }
        let a = ISO8601DateFormatter(); a.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = a.date(from: iso) { return d }
        let b = ISO8601DateFormatter(); b.formatOptions = [.withInternetDateTime]
        if let d = b.date(from: iso) { return d }
        let c = DateFormatter(); c.locale = Locale(identifier: "en_US_POSIX"); c.dateFormat = "yyyy-MM-dd"; c.timeZone = TimeZone(secondsFromGMT: 0)
        return c.date(from: String(iso.prefix(10)))
    }
    /// 97.4 → «97.4»; 100 → «100» (no needless zeros).
    static func score(_ v: Double) -> String {
        let r = (v * 100).rounded() / 100
        return r == r.rounded() ? String(Int(r)) : String(format: "%.2f", r).replacingOccurrences(of: #"0+$"#, with: "", options: .regularExpression)
    }
}

// MARK: - Which native screen replaces which web destination

enum MizanScreen: String, CaseIterable, Identifiable {
    case participantJourney, participantRecord
    case judgePanel
    case adminOverview, adminParticipants, adminResults
    /// The same three read-only sections for the roles that do not have the manager's own page sections
    /// (organization admin, operations manager, platform and operator owners): the shell adds them (`n.*`).
    case orgOverview, orgParticipants, orgResults
    case competitions, alerts, search

    var id: String { rawValue }

    /// Destination ids the page announces, or that the shell adds itself (`n.*`).
    var destination: String {
        switch self {
        case .participantJourney: return "journey"
        case .participantRecord: return "record"
        case .judgePanel: return "n.panel"
        case .adminOverview: return "overview"
        case .adminParticipants: return "participants"
        case .adminResults: return "results"
        case .orgOverview: return "n.overview"
        case .orgParticipants: return "n.participants"
        case .orgResults: return "n.results"
        case .competitions: return "n.competitions"
        case .alerts: return "n.alerts"
        case .search: return "n.search"
        }
    }

    var title: String {
        switch self {
        case .participantJourney: return "دورك"
        case .participantRecord: return "سجلّك"
        case .judgePanel: return "لجنتي"
        case .adminOverview: return "نظرة عامة"
        case .adminParticipants: return "المشاركون"
        case .adminResults: return "النتائج"
        case .orgOverview: return "نظرة المسابقة"
        case .orgParticipants: return "المشاركون"
        case .orgResults: return "النتائج"
        case .competitions: return "المسابقات"
        case .alerts: return "التنبيهات"
        case .search: return "بحث"
        }
    }

    var symbol: String {
        switch self {
        case .participantJourney: return "mappin.and.ellipse"
        case .participantRecord: return "rosette"
        case .judgePanel: return "person.3.sequence"
        case .adminOverview: return "square.grid.2x2"
        case .adminParticipants: return "person.3"
        case .adminResults: return "rosette"
        case .orgOverview: return "square.grid.2x2"
        case .orgParticipants: return "person.3"
        case .orgResults: return "rosette"
        case .competitions: return "trophy"
        case .alerts: return "bell"
        case .search: return "magnifyingglass"
        }
    }

    static let judgeRoles: Set<String> = ["judge", "head_judge"]
    static let adminRoles: Set<String> = ["comp_admin", "org_admin", "ops_manager", "super_admin", "operator_owner", "operator_admin"]
    static let rosterRoles: Set<String> = ["comp_admin", "org_admin", "ops_manager"]

    /// Where a search hit for the current competition opens: the manager's own page sections, or the shell's for the other roles.
    static func overview(for role: String) -> MizanScreen { role == "comp_admin" ? .adminOverview : .orgOverview }
    static func participants(for role: String) -> MizanScreen { role == "comp_admin" ? .adminParticipants : .orgParticipants }

    /// The native screen for a destination, only for a role that owns it. Anything else stays web.
    static func screen(for id: String?, role: String?) -> MizanScreen? {
        guard let id, let role, !role.isEmpty else { return nil }
        switch id {
        case "journey": return role == "participant" ? .participantJourney : nil
        case "record": return role == "participant" ? .participantRecord : nil
        case "n.panel": return judgeRoles.contains(role) ? .judgePanel : nil
        // The competition manager's own sections (CompetitionOverview). Seal, publish and ties stay in the page.
        case "overview": return role == "comp_admin" ? .adminOverview : nil
        case "participants": return role == "comp_admin" ? .adminParticipants : nil
        case "results": return role == "comp_admin" ? .adminResults : nil
        // The overview of the current competition for every administrative role; the name list and the sealed results only where the web shows them.
        case "n.overview": return adminRoles.contains(role) && role != "comp_admin" ? .orgOverview : nil
        case "n.participants": return rosterRoles.contains(role) && role != "comp_admin" ? .orgParticipants : nil
        case "n.results": return rosterRoles.contains(role) && role != "comp_admin" ? .orgResults : nil
        case "n.competitions": return adminRoles.contains(role) ? .competitions : nil
        case "n.alerts": return .alerts
        case "n.search": return .search
        default: return nil
        }
    }

    /// Destinations the shell adds beside the page's own, per role (read-only screens).
    static func extras(for role: String?) -> [MizanScreen] {
        guard let role, !role.isEmpty else { return [] }
        var out: [MizanScreen] = []
        if judgeRoles.contains(role) { out.append(.judgePanel) }
        if adminRoles.contains(role), role != "comp_admin" { out.append(.orgOverview) }
        if rosterRoles.contains(role), role != "comp_admin" { out.append(contentsOf: [.orgParticipants, .orgResults]) }
        if adminRoles.contains(role) { out.append(.competitions) }
        out.append(.alerts)
        out.append(.search)
        return out
    }
}

// MARK: - Search over what the person already has on screen

struct MizanHit: Equatable, Identifiable {
    var id: String
    var title: String
    var subtitle: String
    var symbol: String
    var screen: MizanScreen
}

enum MizanSearch {
    /// Arabic-friendly folding: no diacritics, alef/yaa/taa-marbuta variants merged, case-insensitive.
    static func fold(_ s: String) -> String {
        var t = s.applyingTransform(.stripDiacritics, reverse: false) ?? s
        t = t.replacingOccurrences(of: "\u{0640}", with: "")
        for (a, b) in [("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")] { t = t.replacingOccurrences(of: a, with: b) }
        return t.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func hits(_ query: String, data: MizanData, limit: Int = 40) -> [MizanHit] {
        let q = fold(query)
        guard !q.isEmpty, let snap = data.snapshot else { return [] }
        func match(_ parts: String...) -> Bool { parts.contains { fold($0).contains(q) } }
        var out: [MizanHit] = []
        if let admin = snap.admin, MizanScreen.rosterRoles.contains(snap.role) {
            for p in admin.participants where match(p.name, p.code, p.category) {
                out.append(MizanHit(id: "p:" + p.id, title: p.name.isEmpty ? p.code : p.name,
                                    subtitle: [p.code, MizanText.participantStatus(p.status), p.category].filter { !$0.isEmpty }.joined(separator: " · "),
                                    symbol: "person", screen: MizanScreen.participants(for: snap.role)))
            }
            for c in admin.committees where match(c.name, c.code, c.hall) {
                out.append(MizanHit(id: "c:" + c.id, title: c.name, subtitle: [c.code, c.hall, MizanText.committeeStatus(c.status)].filter { !$0.isEmpty }.joined(separator: " · "),
                                    symbol: "person.3.sequence", screen: MizanScreen.overview(for: snap.role)))
            }
        }
        for c in snap.competitions where match(c.name, c.edition, c.venue) {
            out.append(MizanHit(id: "k:" + c.id, title: c.name, subtitle: MizanText.competitionStatus(c.status), symbol: "trophy", screen: .competitions))
        }
        if let j = snap.judge {
            for e in j.queue where match(e.code, e.category) {
                out.append(MizanHit(id: "q:" + e.id, title: e.code, subtitle: e.category, symbol: "list.number", screen: .judgePanel))
            }
        }
        for n in data.notifications?.rows ?? [] where match(n.title, n.body, n.sender) {
            out.append(MizanHit(id: "n:" + n.id, title: n.title, subtitle: n.sender.isEmpty ? MizanText.shortDate(n.createdAt) : n.sender, symbol: "bell", screen: .alerts))
        }
        return Array(out.prefix(limit))
    }
}

// MARK: - The closed list of actions a native screen may ask the page for

/// Mirrors `NATIVE_DATA_ACTIONS` in src/native/nativeData.ts: reading a notification. No scoring, no result, no draw.
enum MizanNativeActions {
    static let allowed: Set<String> = ["markNotificationRead", "markAllNotificationsRead"]
}
