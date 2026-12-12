import Foundation

// MARK: - What crosses to the wrist (the iPhone builds it, the watch reads it)
//
// The kit's `WatchSnapshot` is generic: a list of items with a title, a place, a state word, a count and two times. Mizan's
// reading is a handful of numbers per role, so each number rides in one item, found by its fixed id. Nothing here is a person:
// no name, no access code, no queue number, no question, no result, no ranking, no judge's mark. A committee's name and hall are
// the organiser's own words (the Live Activity shows them too). The iPhone side is `MizanWristReading.make` (Screens/Logic);
// the watch and its faces read it back with `MizanWristWire.reading(from:)`. Foundation only, so the unit tests run it.

/// The roles that have a wrist screen. Every other role of the app gets the plain «open on the iPhone» state.
enum MizanWristRole: String, Codable, Equatable {
    case participant, judge, operations, manager, phone

    /// The app's own role names (`Role` in src/types).
    static func of(_ appRole: String) -> MizanWristRole {
        switch appRole {
        case "participant": return .participant
        case "judge": return .judge
        case "ops_manager": return .operations
        case "comp_admin", "org_admin": return .manager
        default: return .phone
        }
    }
}

struct MizanWristReading: Codable, Equatable {
    // MARK: Participant

    struct Turn: Codable, Equatable {
        enum Phase: String, Codable { case queue, called, scheduled, done, idle }
        var phase: Phase = .idle
        /// In the queue: how many are before the person. Never the person's own queue number.
        var ahead = 0
        /// How many were before them when they joined (the arc fills as this shrinks).
        var startedWith = 0
        var expected: Date?
        var committee = ""
        var hall = ""
        /// The day-before and day-of screen: the arrival slot on its date.
        var appointment: Date?
        var appointmentEnd: Date?
    }

    // MARK: Judge (counts about the judge's own committee; never a participant)

    struct Session: Codable, Equatable {
        enum Phase: String, Codable { case testing, between, idle, paused }
        var phase: Phase = .idle
        var committee = ""
        var hall = ""
        var done = 0
        var waiting = 0
        /// Finished, running and waiting together; 0 when unknown.
        var total = 0
        /// When the session now running began (as the iPhone first saw it).
        var since: Date?
        /// When the running session passes the committee's usual time (the same rule as the Live Activity); nil without an average.
        /// When the judge's present run of work began, and when a short break is worth suggesting.
        var runSince: Date?
        var breakAt: Date?
    }

    // MARK: Operations manager

    struct Committee: Codable, Equatable {
        var name = ""
        /// ready · testing · paused · offline
        var status = ""
        var queue = 0
        /// People are waiting and nobody is testing: paused or offline with a queue.
        var late = false
    }

    struct Operations: Codable, Equatable {
        var done = 0
        var total = 0
        /// The competition itself is paused (an emergency freeze).
        var frozen = false
        /// Open incidents of any weight, and short hashes of the critical ones (never their titles).
        var incidents = 0
        var critical: [String] = []
        var committees: [Committee] = []
        /// How many committees did not fit on the wrist.
        var moreCommittees = 0
    }

    // MARK: Competition or organisation manager

    struct Manager: Codable, Equatable {
        var day = 0
        var days = 0
        /// The competition's status key as the page publishes it (live, registration_open, …).
        var status = ""
        /// Registrations waiting for a review (submitted and under review).
        var backlog = 0
    }

    var role: MizanWristRole = .phone
    /// A short hash of the account and the competition: only for the haptic ledger's event ids. Never shown.
    var event = ""
    var turn: Turn?
    var session: Session?
    var operations: Operations?
    var manager: Manager?
}

enum MizanWristWire {
    /// The kit keeps at most this many items; the wrist shows far fewer.
    static let limit = WatchSnapshot.limit

    // Item ids (the wire format: add, never rename).
    static let turn = "turn", joined = "joined", expected = "expected", appointment = "appointment"
    static let session = "session", total = "total", waiting = "waiting", since = "since", run = "run"
    static let progress = "progress", flags = "flags", frozen = "frozen", incident = "inc.", committee = "c."
    static let manager = "manager", backlog = "backlog"

    /// A 32-bit FNV hash for the haptic ledger's event ids and the account/competition tag. It is NOT secrecy: it only keeps ids short and
    /// stable, and nothing sensitive is ever hashed to hide it.
    static func hash(_ text: String) -> String {
        var h: UInt32 = 2_166_136_261
        for b in text.utf8 { h = (h ^ UInt32(b)) &* 16_777_619 }
        return String(h, radix: 16)
    }

    private static func clip(_ s: String, _ n: Int) -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.count > n ? String(t.prefix(n - 1)) + "…" : t
    }

    /// A fixed moment for facts that carry no time, so that the same reading is always the same bytes.
    private static func still(_ order: Int) -> (Date, Date) {
        (Date(timeIntervalSince1970: Double(order)), Date(timeIntervalSince1970: Double(order) + 1))
    }

    private static func fact(_ id: String, order: Int, title: String = "", code: String = "", place: String = "", state: String = "", count: Int = 0,
                             from: Date? = nil, to: Date? = nil) -> WatchItem {
        let s = still(order)
        let start = from ?? s.0
        var end = to ?? s.1
        if end <= start { end = start.addingTimeInterval(1) }
        return WatchItem(id: id, source: id, title: clip(title, 40), code: clip(code, 24), place: clip(place, 24), start: start, end: end,
                         symbol: "", state: clip(state, 24), count: max(count, 0))
    }

    // MARK: The iPhone's side

    static func snapshot(_ r: MizanWristReading, readAt: Date, sentAt: Date, zone: TimeZone) -> WatchSnapshot {
        var items: [WatchItem] = []
        switch r.role {
        case .participant:
            if let t = r.turn {
                items.append(fact(turn, order: 0, title: t.committee, place: t.hall, state: t.phase.rawValue, count: t.ahead))
                if t.phase == .queue {
                    items.append(fact(joined, order: 1, count: t.startedWith))
                    if let e = t.expected, e > readAt { items.append(fact(expected, order: 2, from: readAt, to: e)) }
                }
                if t.phase == .scheduled, let a = t.appointment {
                    items.append(fact(appointment, order: 3, from: a, to: t.appointmentEnd))
                }
            }
        case .judge:
            if let s = r.session {
                items.append(fact(session, order: 0, title: s.committee, place: s.hall, state: s.phase.rawValue, count: s.done))
                items.append(fact(total, order: 1, count: s.total))
                items.append(fact(waiting, order: 2, count: s.waiting))
                if let since = s.since { items.append(fact(Self.since, order: 3, from: since)) }
                if let run = s.runSince { items.append(fact(Self.run, order: 4, from: run, to: s.breakAt)) }
            }
        case .operations:
            if let o = r.operations {
                items.append(fact(progress, order: 0, code: "t\(o.total)", count: o.done))
                items.append(fact(flags, order: 1, state: o.frozen ? "frozen" : "", count: o.incidents))
                for (i, h) in o.critical.prefix(8).enumerated() { items.append(fact(incident + h, order: 10 + i, count: 1)) }
                for (i, c) in o.committees.enumerated() {
                    items.append(fact(committee + String(i), order: 100 + i, title: c.name, code: c.late ? "late" : "", state: c.status, count: c.queue))
                }
            }
        case .manager:
            if let m = r.manager {
                items.append(fact(manager, order: 0, code: "d\(m.days)", state: m.status, count: m.day))
                items.append(fact(backlog, order: 1, count: m.backlog))
            }
        case .phone:
            break
        }
        let kept = Array(items.prefix(limit))
        let extra = r.operations?.moreCommittees ?? 0
        return WatchSnapshot(status: .signedIn, readAt: readAt, sentAt: sentAt, zone: zone.identifier,
                             term: "\(r.role.rawValue).\(r.event)", weekend: false, items: kept, total: kept.count + extra, beyond: 0, badge: nil)
    }

    // MARK: The watch's side

    static func reading(from s: WatchSnapshot) -> MizanWristReading? {
        guard s.status == .signedIn else { return nil }
        let parts = s.term.split(separator: ".", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
        guard let first = parts.first, let role = MizanWristRole(rawValue: first) else { return nil }
        var r = MizanWristReading(role: role, event: parts.count > 1 ? parts[1] : "")
        let byID = Dictionary(s.items.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        switch role {
        case .participant:
            if let t = byID[turn] {
                var x = MizanWristReading.Turn()
                x.phase = MizanWristReading.Turn.Phase(rawValue: t.state) ?? .idle
                x.committee = t.title; x.hall = t.place; x.ahead = t.count
                x.startedWith = byID[joined]?.count ?? 0
                x.expected = byID[expected]?.end
                if let a = byID[appointment] { x.appointment = a.start; x.appointmentEnd = a.end }
                r.turn = x
            }
        case .judge:
            if let t = byID[session] {
                var x = MizanWristReading.Session()
                x.phase = MizanWristReading.Session.Phase(rawValue: t.state) ?? .idle
                x.committee = t.title; x.hall = t.place; x.done = t.count
                x.total = byID[total]?.count ?? 0
                x.waiting = byID[waiting]?.count ?? 0
                if let s0 = byID[since] { x.since = s0.start; }
                if let u = byID[run] { x.runSince = u.start; x.breakAt = u.end }
                r.session = x
            }
        case .operations:
            if let p = byID[progress] {
                var x = MizanWristReading.Operations()
                x.done = p.count
                x.total = Int(p.code.dropFirst()) ?? 0
                let f = byID[flags]
                x.frozen = f?.state == "frozen"
                x.incidents = f?.count ?? 0
                x.critical = s.items.filter { $0.id.hasPrefix(incident) }.map { String($0.id.dropFirst(incident.count)) }
                x.committees = s.items.filter { $0.id.hasPrefix(committee) }.sorted { $0.start < $1.start }.map {
                    MizanWristReading.Committee(name: $0.title, status: $0.state, queue: $0.count, late: $0.code == "late")
                }
                x.moreCommittees = s.phoneOnly
                r.operations = x
            }
        case .manager:
            if let m = byID[manager] {
                r.manager = MizanWristReading.Manager(day: m.count, days: Int(m.code.dropFirst()) ?? 0, status: m.state, backlog: byID[backlog]?.count ?? 0)
            }
        case .phone:
            break
        }
        return r
    }

    // MARK: Handoff routes (`WatchHandoff.route` allows letters, digits, - _ /: never a dot)

    /// What the watch offers for Handoff, and the page destination the iPhone opens for it (only if the app knows it for the role).
    static let routes: [String: String] = ["journey": "journey", "panel": "n.panel", "overview": "overview", "competitions": "n.competitions", "alerts": "n.alerts"]

    static func destination(forRoute route: String) -> String? { routes[route] }

    /// The route a role's «open on the iPhone» button names.
    static func route(for role: MizanWristRole) -> String {
        switch role {
        case .participant: return "journey"
        case .judge: return "panel"
        case .operations, .manager: return "overview"
        case .phone: return "alerts"
        }
    }
}

extension MizanWristWire {
    /// The `NSUserActivity` type of the watch's handoff and the key of its route: the kit's `WatchHandoff` rule
    /// (`<iPhone bundle id>.watch.open`, `route`), repeated here because the iPhone app does not build the kit's pattern file.
    /// A unit test holds the two together. The type is declared in the app's Info.plist (`NSUserActivityTypes`).
    static func handoffType(bundleID: String) -> String { "\(bundleID).watch.open" }
    static let routeKey = "route"
}

extension MizanWristReading {
    /// The competition's clock: every time on the wrist is read in it, wherever the watch is.
    static let kuwait = TimeZone(identifier: "Asia/Kuwait") ?? .current
}
