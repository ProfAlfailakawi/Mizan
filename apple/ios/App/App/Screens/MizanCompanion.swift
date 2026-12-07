import UIKit
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit
#endif

/// Everything that lives outside the app's own screens: the widget's reading, Spotlight entries for what the
/// person has, and `mizan://open/<screen>` links. Home Screen quick actions and the destinations' Spotlight
/// entries stay with the shell (ShellModel). No audio, no speech: only what the person sees on screen.
@MainActor
final class MizanCompanion {
    static let shared = MizanCompanion()
    private var lastBriefing: MizanBriefing?
    private static let spotlightDomain = "mizan.data"

    // MARK: A new reading

    func update(_ data: MizanData, fresh: Bool = true, readAt: Date = Date()) {
        // `readAt` is when the page's answer arrived, so a card is never made to look fresher than the data behind it.
        if fresh { MizanLive.shared.sync(MizanLiveState.make(from: data, now: readAt), role: data.snapshot?.role ?? "") }
        guard let b = MizanBriefing.make(from: data) else { return }
        // A different person than the one the widget shows must never see it: replace it whole.
        var previous = lastBriefing
        previous?.updatedAt = b.updatedAt
        guard previous != b else { return }
        lastBriefing = b
        MizanShared.writeBriefing(b)
        WidgetCenter.shared.reloadAllTimelines()
        index(data)
    }

    /// Signed out (or another account): nothing of the last person remains outside the app.
    func forget() {
        lastBriefing = nil
        MizanLive.shared.end()
        MizanShared.clear()
        WidgetCenter.shared.reloadAllTimelines()
        KitSpotlight.clear(domain: Self.spotlightDomain)
    }

    // MARK: Spotlight (the competition and, for a participant, their own turn; nothing about anyone else)

    private func index(_ data: MizanData) {
        guard let s = data.snapshot else { return }
        // Privacy: no name and no access code anywhere in Spotlight (it is searchable from the lock screen).
        var entries: [KitSpotlight.Entry] = []
        if let c = s.competition, !c.name.isEmpty {
            entries.append(.init(id: s.role == "participant" ? "journey" : s.role == "comp_admin" ? "overview" : "home",
                                 title: "ميزان — " + c.name, detail: MizanText.competitionStatus(c.status), keywords: [c.name]))
        }
        if let me = s.participant { entries.append(.init(id: "journey", title: "ميزان — دورك", detail: MizanText.participantStatus(me.status))) }
        if let j = s.judge?.committee { entries.append(.init(id: "n.panel", title: "ميزان — لجنتي", detail: [j.name, j.hall].filter { !$0.isEmpty }.joined(separator: " · "))) }
        KitSpotlight.replace(domain: Self.spotlightDomain, appName: "ميزان", entries: entries)
    }

    // MARK: Links

    /// `mizan://open/<id>` (widgets): opens a destination once the person is signed in. Unknown ids are ignored.
    func handle(url: URL) -> Bool {
        guard url.scheme == MizanLink.scheme else { return false }
        if let id = MizanLink.destination(from: url) {
            let known = ShellModel.shared.destinations.map(\.id)
            if let allowed = MizanLink.allowed(id, among: known) { ShellModel.shared.open(allowed) }
            else { ShellModel.shared.whenSignedIn { if let ok = MizanLink.allowed(id, among: ShellModel.shared.destinations.map(\.id)) { ShellModel.shared.open(ok) } } }
        }
        return true
    }
}

// MARK: - Live Activity (Lock Screen and Dynamic Island)

/// Starts, updates and ends the one Live Activity of the person's own competition event, locally (no push, no server, no App Group).
/// It follows what the page publishes: it starts when the turn (or the judging session) starts, and ends the moment the data says it is over,
/// on sign-out, or when another account signs in.
@MainActor
final class MizanLive {
    static let shared = MizanLive()
    #if canImport(ActivityKit)
    func sync(_ state: MizanLiveState?, role: String) {
        guard #available(iOS 16.2, *) else { return }
        // A card left by a run that was killed is judged by the same rule as any other: kept only if the reading still shows the event.
        guard let state, ActivityAuthorizationInfo().areActivitiesEnabled else { end(); return }
        let content = ActivityContent(state: state, staleDate: state.staleDate)
        let kind = role == "judge" || role == "head_judge" ? "judge" : "participant"
        let running = Activity<MizanLiveAttributes>.activities
        // The same kind of card is updated in place; a card of the other kind (another account) is replaced.
        let same = running.first { $0.attributes.role == kind && $0.activityState == .active }
        for other in running where other.id != same?.id { Task { await other.end(nil, dismissalPolicy: .immediate) } }
        if let same { if same.content.state != state { Task { await same.update(content) } } }
        else { _ = try? Activity.request(attributes: MizanLiveAttributes(role: kind), content: content, pushType: nil) }
    }

    func end() {
        guard #available(iOS 16.2, *) else { return }
        for a in Activity<MizanLiveAttributes>.activities { Task { await a.end(nil, dismissalPolicy: .immediate) } }
    }
    #else
    func sync(_ state: MizanLiveState?, role: String) {}
    func end() {}
    #endif
}
