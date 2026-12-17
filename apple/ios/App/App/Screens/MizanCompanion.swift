import UIKit
import WidgetKit

/// Everything that lives outside the app's own screens: the widget's reading, Spotlight entries for what the
/// person has, and `mizan://open/<screen>` links. Home Screen quick actions and the destinations' Spotlight
/// entries stay with the shell (ShellModel). No audio, no speech: only what the person sees on screen.
@MainActor
final class MizanCompanion {
    static let shared = MizanCompanion()
    private var lastBriefing: MizanBriefing?
    private let widgets = MizanWidgetSync()
    private static let spotlightDomain = "mizan.data"

    // MARK: A new reading

    func update(_ data: MizanData, fresh: Bool = true, readAt: Date = Date()) {
        // `readAt` is when the page's answer arrived, so a card is never made to look fresher than the data behind it.
        if fresh {
            let event = MizanLiveDismissal.event(account: data.snapshot?.account ?? "", competition: data.snapshot?.competition?.id ?? "")
            let owner = MizanLivePushToken.Owner(role: data.snapshot?.role ?? "", participantID: data.snapshot?.participant?.id ?? "",
                                                 competitionID: data.snapshot?.competition?.id ?? "", english: !(data.snapshot?.ar ?? true))
            MizanLive.shared.sync(MizanLiveState.make(from: data, now: readAt), finished: MizanLiveState.finished(from: data, now: readAt), owner: owner, event: event)
        }
        // The Apple Watch gets its own reading of the same data (WatchLink.swift); it follows every new reading.
        MizanWatchLink.shared.reading(data, readAt: readAt)
        widgets.update(data, fresh: fresh, readAt: readAt)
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
        MizanLive.shared.signedOut()
        MizanWatchLink.shared.signedOut()
        MizanLiveDismissal.clear()
        MizanShared.clear()
        widgets.forget()
        WidgetCenter.shared.reloadAllTimelines()
        KitSpotlight.clear(domain: Self.spotlightDomain)
    }

    /// The server's silent refresh (iOS 17 to 25).
    func refreshWidgets() async -> Bool {
        guard case .reading? = await GlanceSource<MizanGlance>.mizan.refreshAndTidy() else { return false }
        WidgetCenter.shared.reloadAllTimelines()
        return true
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
