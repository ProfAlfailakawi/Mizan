import Foundation

// MARK: - What the widgets show (a reading of what the person's own screens already show)
//
// Written by the app, read by the widget extension. It holds no token, cookie or password, and no score:
// not even a published one (a Lock Screen is a poor place for a result), and no name and no access code. Foundation only, so tests run it.

struct MizanBriefing: Codable, Equatable {
    var account: String
    var role: String
    var updatedAt: Date
    /// The one line that matters now, and the quieter line under it.
    var headline: String
    var detail: String
    /// Up to two numbers with their labels («2 قبلك»، «3 تنبيهات»).
    var primary: Int
    var primaryLabel: String
    var secondary: Int
    var secondaryLabel: String
    /// Destination the widget opens (`mizan://open/<id>`).
    var destination: String
    /// Participant only: their own turn status as the page publishes it (`in_queue`, `in_session`, …). Optional, so a
    /// reading saved by an older build still decodes.
    var turn: String? = nil
}

// MARK: - «دوري الآن؟» (App Intent): a silent card built from the same reading the widget shows

/// What the «دوري الآن؟» card says. Built only from the widget's reading (no score, no name, no access code, nothing of
/// anyone else), and only for a participant: any other role gets a neutral line and none of its own data, so a judge's
/// committee or a manager's counts never appear here.
struct MizanTurnSummary: Equatable {
    enum State: Equatable { case queue, session, other, notParticipant, unknown }
    var state: State
    var headline: String
    var detail: String
    /// Waiting: how many are before them.
    var ahead: Int?
    /// When the app last read the page (the card is honest about its age).
    var asOf: Date?
    var destination: String

    static func make(from briefing: MizanBriefing?) -> MizanTurnSummary {
        guard let b = briefing, !b.account.isEmpty else {
            return MizanTurnSummary(state: .unknown, headline: "افتح ميزان مرة واحدة", detail: "بعدها تظهر حالة دورك هنا.", ahead: nil, asOf: nil, destination: "journey")
        }
        guard b.role == "participant" else {
            return MizanTurnSummary(state: .notParticipant, headline: "هذا للمتسابقين", detail: "افتح ميزان لمتابعة عملك.", ahead: nil, asOf: nil, destination: b.destination)
        }
        switch b.turn ?? "" {
        case "in_queue":
            return MizanTurnSummary(state: .queue, headline: b.headline, detail: b.detail, ahead: max(0, b.secondary), asOf: b.updatedAt, destination: "journey")
        case "in_session":
            return MizanTurnSummary(state: .session, headline: "دورك الآن", detail: b.detail.isEmpty ? "داخل اللجنة" : "داخل اللجنة · " + b.detail, ahead: nil, asOf: b.updatedAt, destination: "journey")
        default:
            return MizanTurnSummary(state: .other, headline: b.headline, detail: b.detail, ahead: nil, asOf: b.updatedAt, destination: "journey")
        }
    }
}

// MARK: - Destinations offered to Shortcuts and Siri (App Intents entities)

/// The destinations the page published for the signed-in account (labels and SF Symbols only), kept so Shortcuts can list them
/// while the app is closed. Written by the shell, emptied on sign-out.
struct MizanDestination: Codable, Equatable, Hashable {
    var id: String
    var label: String
    var symbol: String
}

enum MizanDestinationStore {
    static let key = "mizan.intents.destinations"
    static func save(_ list: [MizanDestination], in defaults: UserDefaults = .standard) {
        if list.isEmpty { defaults.removeObject(forKey: key); return }
        defaults.set(try? JSONEncoder().encode(list), forKey: key)
    }
    static func load(from defaults: UserDefaults = .standard) -> [MizanDestination] {
        guard let data = defaults.data(forKey: key) else { return [] }
        return (try? JSONDecoder().decode([MizanDestination].self, from: data)) ?? []
    }
    /// Shortcuts' search box: the label contains the text, ignoring case and Arabic/Latin diacritics.
    static func matching(_ text: String, in list: [MizanDestination]) -> [MizanDestination] {
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return list }
        return list.filter { $0.label.range(of: q, options: [.caseInsensitive, .diacriticInsensitive]) != nil }
    }
}

// MARK: - Live Activity push token (server updates while the app is closed)

enum MizanLivePushToken {
    /// ActivityKit's push token as the server stores it: lowercase hex.
    static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

    /// The only fields handed to the page for registration (src/native/nativeLiveActivity.ts accepts exactly these).
    static func registration(activityID: String, token: Data, participantID: String, english: Bool) -> [String: String]? {
        let id = participantID.trimmingCharacters(in: .whitespaces)
        guard !id.isEmpty, !token.isEmpty, !activityID.isEmpty else { return nil }
        return ["activityId": activityID, "token": hex(token), "participantId": id, "language": english ? "en" : "ar"]
    }
}

enum MizanLink {
    static let scheme = "mizan"
    static func url(_ destination: String) -> URL { URL(string: "\(scheme)://open/\(destination)")! }
    /// `mizan://open/<id>` → `<id>`; nothing for any other shape.
    static func destination(from url: URL) -> String? {
        guard url.scheme == scheme, url.host == "open" else { return nil }
        let id = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return id.isEmpty ? nil : id
    }
    /// Only destinations this app knows; a link can never name anything else.
    static func allowed(_ id: String, among known: [String]) -> String? { known.contains(id) ? id : nil }
}

// MARK: - Live Activity: a turn in the queue, a turn inside the committee, a judging session in progress

/// What the Lock Screen and the Dynamic Island show while the person's own competition event is running. It holds the hall or
/// committee name, a count and a time, and nothing else: no name, no access code, no queue number, no score (not even a published
/// one). The app starts, updates and ends it from the reading it already has. A participant's queue card is also moved by the
/// server over APNs while the app is closed (server/live-activity-push.ts, silent pushes with the same fields); a judge's card is
/// driven by the app only. Foundation only, so tests run it.
struct MizanLiveState: Codable, Hashable {
    enum Kind: String, Codable {
        /// A participant waiting for their turn.
        case queue
        /// A participant whose turn is under way inside the committee.
        case session
        /// A judge whose committee is testing now.
        case panel
    }
    var kind: Kind
    var english: Bool
    /// The hall (participant) or the committee's name (judge); may be empty.
    var place: String
    /// Participant: how many are before them. Judge: how many are waiting.
    var count: Int
    /// Judge only: how many the committee has finished.
    var done: Int
    /// Participant: the expected turn. Judge: a rough estimate of when the waiting line is cleared. Nil when the page gives none.
    var expected: Date?
    /// When the app read this.
    var asOf: Date

    /// The system dims the card after this; the card then says it needs the app to refresh (no fresh reading reached it, from the app or the server).
    var staleDate: Date {
        switch kind {
        case .session: return asOf.addingTimeInterval(30 * 60)
        case .queue, .panel: return asOf.addingTimeInterval(20 * 60)
        }
    }

    /// A card whose estimate is already in the past is still a real event, but the timer has nothing left to count.
    func timerEnd(at now: Date = Date()) -> Date? {
        guard let e = expected, e > now else { return nil }
        return e
    }
}

/// The widget's own link for the card.
extension MizanLiveState {
    var destination: String { kind == .panel ? "n.panel" : "journey" }
}

// MARK: - «افتح الآن»: the one place that matters for this account (interactive widget, Control Center, Siri, Mac menu bar)

/// The button that opens where the person's own competition stands now: the participant's turn, the judge's committee, the
/// manager's overview or the competitions list. Built only from the widget's reading; signed out, it opens the app's alerts screen
/// (the shell then asks for sign-in). Foundation only, so tests run it.
enum MizanQuickOpen {
    /// The destination id to open (always one the page publishes for that role).
    static func destination(_ briefing: MizanBriefing?) -> String {
        guard let b = briefing, !b.account.isEmpty, !b.destination.isEmpty else { return "n.alerts" }
        return b.destination
    }

    /// The button's words, Arabic first; English when the page is in English.
    static func label(_ briefing: MizanBriefing?, english: Bool = false) -> String {
        guard let b = briefing, !b.account.isEmpty else { return english ? "Open Mizan" : "افتح ميزان" }
        switch destination(b) {
        case "journey": return english ? "My turn" : "دوري"
        case "n.panel": return english ? "My committee" : "لجنتي"
        case "overview": return english ? "Overview" : "نظرة عامة"
        case "n.competitions": return english ? "Competitions" : "المسابقات"
        default: return english ? "Open Mizan" : "افتح ميزان"
        }
    }

    static func symbol(_ briefing: MizanBriefing?) -> String {
        switch destination(briefing) {
        case "journey": return "person.3.sequence.fill"
        case "n.panel": return "scalemass.fill"
        case "overview": return "chart.bar.xaxis"
        case "n.competitions": return "trophy"
        default: return "scalemass"
        }
    }

    /// The menu bar's short count: how many are before a waiting participant, how many wait for a judge's or manager's
    /// committee, else the unread alerts. Nil when there is nothing to count.
    static func badge(_ briefing: MizanBriefing?) -> Int? {
        guard let b = briefing, !b.account.isEmpty else { return nil }
        if !b.secondaryLabel.isEmpty, b.secondary > 0 { return b.secondary }
        return b.primary > 0 ? b.primary : nil
    }
}

// MARK: - «إخفاء» on the Live Activity: the person hides the card of the current event

/// The card's «إخفاء» button ends it; the app must not start it again for the same event. The hidden token is the card's kind
/// plus the event it belongs to (account and competition), so another competition's or another account's card always shows,
/// and a new kind (the queue becomes the session) shows again. Signing out clears it. Foundation only, so tests run it.
enum MizanLiveDismissal {
    static let key = "mizan.live.hiddenKind"
    /// The event of the card the app last drove (written by the app, read by the hide intent in the app's process).
    static let eventKey = "mizan.live.currentEvent"

    static func event(account: String, competition: String) -> String { account + "|" + competition }
    static func token(_ kind: MizanLiveState.Kind, event: String) -> String { kind.rawValue + "|" + event }

    /// Whether to show a card for `state` in `event`, and what to remember as hidden afterwards.
    static func decide(_ state: MizanLiveState?, event: String, hidden: String?) -> (show: Bool, hidden: String?) {
        guard let state else { return (false, nil) }
        if let hidden, hidden == token(state.kind, event: event) { return (false, hidden) }
        return (true, nil)
    }

    static func clear(_ defaults: UserDefaults = .standard) {
        defaults.removeObject(forKey: key)
        defaults.removeObject(forKey: eventKey)
    }
}
