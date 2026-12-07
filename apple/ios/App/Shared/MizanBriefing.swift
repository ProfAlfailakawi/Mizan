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
/// one). The app starts, updates and ends it locally from the reading it already has; nothing is pushed from a server.
/// Foundation only, so tests run it.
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

    /// The system dims the card after this; the card then says it needs the app to refresh (the app is the only thing that updates it).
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
