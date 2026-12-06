import UIKit
import WidgetKit
@preconcurrency import CoreSpotlight

/// Everything that lives outside the app's own screens: the widget's reading, Spotlight entries for what the
/// person has, and `mizan://open/<screen>` links. Home Screen quick actions and the destinations' Spotlight
/// entries stay with the shell (ShellModel). No audio, no speech: only what the person sees on screen.
@MainActor
final class MizanCompanion {
    static let shared = MizanCompanion()
    private var lastBriefing: MizanBriefing?
    private static let spotlightDomain = "mizan.data"

    // MARK: A new reading

    func update(_ data: MizanData) {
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
        MizanShared.clear()
        WidgetCenter.shared.reloadAllTimelines()
        CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [Self.spotlightDomain]) { _ in }
    }

    // MARK: Spotlight (the competition and, for a participant, their own turn; nothing about anyone else)

    private func index(_ data: MizanData) {
        guard let s = data.snapshot else { return }
        var items: [CSSearchableItem] = []
        func add(_ id: String, _ title: String, _ detail: String) {
            let a = CSSearchableItemAttributeSet(contentType: .content)
            a.title = title; a.contentDescription = detail
            let it = CSSearchableItem(uniqueIdentifier: "shell:" + id, domainIdentifier: Self.spotlightDomain, attributeSet: a)
            it.expirationDate = Date().addingTimeInterval(14 * 24 * 3600)
            items.append(it)
        }
        if let c = s.competition, !c.name.isEmpty {
            add(s.role == "participant" ? "journey" : s.role == "comp_admin" ? "overview" : "home", "ميزان — " + c.name, MizanText.competitionStatus(c.status))
        }
        if let me = s.participant { add("journey", "ميزان — دورك", [me.code, MizanText.participantStatus(me.status)].filter { !$0.isEmpty }.joined(separator: " · ")) }
        if let j = s.judge?.committee { add("n.panel", "ميزان — لجنتي", [j.name, j.hall].filter { !$0.isEmpty }.joined(separator: " · ")) }
        // Only what the current person has: the previous list goes first.
        CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [Self.spotlightDomain]) { _ in
            CSSearchableIndex.default().indexSearchableItems(items) { _ in }
        }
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
