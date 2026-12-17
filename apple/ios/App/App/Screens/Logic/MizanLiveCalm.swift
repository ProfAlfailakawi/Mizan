import Foundation

// MARK: - The calm charter, as Mizan uses it (the kit's rules, Mizan's own table)
//
// Mizan has one card per person by construction: a signed-in account is a participant or a judge, and the app drives exactly one
// `desired` key (`participant:<id>` or `judge`) through `LiveReconcile`. The priority table below is what the kit's
// `LivePriorityEngine` needs if a second moment is ever added (a person who is both would show the turn first, never twice).
// Counters stay on the device and hold only the four static kind labels. Foundation only, so tests run it.

enum MizanLiveCalm {
    /// The four kinds, as static labels (never an id or a name): what the counters and the hide memory are keyed by.
    static let kinds: Set<String> = ["participant.queue", "participant.session", "participant.done", "judge.panel", "manager.competition"]

    static func kind(of state: MizanLiveState) -> String {
        switch state.kind {
        case .queue: return "participant.queue"
        case .session: return "participant.session"
        case .done: return "participant.done"
        case .panel: return "judge.panel"
        case .manager: return "manager.competition"
        }
    }

    /// The written order inside a person's moments (charter 3.2): the turn that has come, then the line, then the judge's session,
    /// and «تم اختبارك» last (it only follows).
    static func candidate(for state: MizanLiveState, event: String) -> LiveCandidate {
        let priority: LivePriorityClass = state.kind == .session ? .needsYou : .followOnly
        let rank: Int = [.session: 0, .queue: 1, .panel: 2, .manager: 2, .done: 3][state.kind] ?? 9
        return LiveCandidate(key: state.kind == .manager ? "manager" : state.kind == .panel ? "judge" : "participant", kind: kind(of: state), priority: priority,
                             endsAt: state.kind == .queue ? state.expected : nil, rank: rank, tiebreak: event,
                             eventKey: MizanLiveDismissal.token(state.kind, event: event))
    }

    static func store(_ defaults: UserDefaults = .standard) -> LiveCalmStore { LiveCalmStore(prefix: "mizan.live", defaults: defaults) }

    /// The person's «شاشة القفل» switch (`LiveCalmSettings.allOff`). Off means no card starts and the server holds no start
    /// token for this phone. It belongs to the device, so signing out keeps it.
    static func isOn(_ defaults: UserDefaults = .standard) -> Bool {
        !store(defaults).load("settings", as: LiveCalmSettings.self, default: LiveCalmSettings()).allOff
    }

    static func setOn(_ on: Bool, defaults: UserDefaults = .standard) {
        let store = store(defaults)
        var settings = store.load("settings", as: LiveCalmSettings.self, default: LiveCalmSettings())
        settings.allOff = !on
        store.save(settings, "settings")
    }

    /// One counter on the device (shown or hidden). Taps on the card cannot be seen by the app (the system opens the link).
    static func record(_ event: LiveMetrics.Event, _ state: MizanLiveState, defaults: UserDefaults = .standard) {
        let store = store(defaults)
        var metrics = store.load("metrics", as: LiveMetrics.self, default: LiveMetrics())
        metrics.record(event, kind: kind(of: state), allowed: kinds)
        store.save(metrics, "metrics")
    }
}
