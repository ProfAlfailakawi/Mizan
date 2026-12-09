import UIKit
import WidgetKit
import WebKit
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
        if fresh {
            let event = MizanLiveDismissal.event(account: data.snapshot?.account ?? "", competition: data.snapshot?.competition?.id ?? "")
            MizanLive.shared.sync(MizanLiveState.make(from: data, now: readAt), role: data.snapshot?.role ?? "", participantID: data.snapshot?.participant?.id ?? "", event: event)
        }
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
        MizanLiveDismissal.clear()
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

/// Starts, updates and ends the one Live Activity of the person's own competition event. The app drives it from what the page
/// publishes, as before. A participant's queue card also asks ActivityKit for a push token and hands it to the page, which registers it
/// with the participant's own session (server/live-activity-push.ts): the server then moves the card while the app is closed. The
/// pushes are silent (no alert, no sound). A judge's card stays local only. No App Group.
@MainActor
final class MizanLive {
    static let shared = MizanLive()
    #if canImport(ActivityKit)
    /// Token updates being followed, per activity.
    private var watching: [String: Task<Void, Never>] = [:]
    /// Tokens not yet accepted by the page (it installs its bridge only once the participant's data is loaded).
    private var pending: [String: [String: String]] = [:]
    /// Activities whose token the page registered (unregistered when the card ends).
    private var registered = Set<String>()

    func sync(_ state: MizanLiveState?, role: String, participantID: String = "", event: String = "") {
        guard #available(iOS 16.2, *) else { return }
        // A card left by a run that was killed is judged by the same rule as any other: kept only if the reading still shows the event.
        // The person hid this event's card («إخفاء» on the card): not started again until the event changes or ends.
        UserDefaults.standard.set(event, forKey: MizanLiveDismissal.eventKey)
        let hidden = UserDefaults.standard.string(forKey: MizanLiveDismissal.key)
        let decision = MizanLiveDismissal.decide(state, event: event, hidden: hidden)
        if decision.hidden != hidden { UserDefaults.standard.set(decision.hidden, forKey: MizanLiveDismissal.key) }
        guard decision.show, let state, ActivityAuthorizationInfo().areActivitiesEnabled else { end(); return }
        let content = ActivityContent(state: state, staleDate: state.staleDate)
        let kind = role == "judge" || role == "head_judge" ? "judge" : "participant"
        let wantsPush = kind == "participant" && !participantID.isEmpty
        let running = Activity<MizanLiveAttributes>.activities
        // The same kind of card is updated in place; a card of the other kind (another account) is replaced.
        let same = running.first { $0.attributes.role == kind && $0.activityState == .active }
        for other in running where other.id != same?.id { forget(other.id); Task { await other.end(nil, dismissalPolicy: .immediate) } }
        if let same {
            if same.content.state != state { Task { await same.update(content) } }
            if wantsPush { follow(same, participantID: participantID, english: state.english) }
        } else {
            let attributes = MizanLiveAttributes(role: kind)
            // A push token needs the APNs entitlement; without it (or if refused) the card still starts, locally driven.
            let started = (wantsPush ? try? Activity.request(attributes: attributes, content: content, pushType: .token) : nil)
                ?? (try? Activity.request(attributes: attributes, content: content, pushType: nil))
            if let started, wantsPush { follow(started, participantID: participantID, english: state.english) }
        }
        flushPending()
    }

    func end() {
        guard #available(iOS 16.2, *) else { return }
        for a in Activity<MizanLiveAttributes>.activities { forget(a.id); Task { await a.end(nil, dismissalPolicy: .immediate) } }
    }

    @available(iOS 16.2, *)
    private func follow(_ activity: Activity<MizanLiveAttributes>, participantID: String, english: Bool) {
        guard watching[activity.id] == nil else { return }
        let id = activity.id
        watching[id] = Task { @MainActor [weak self] in
            for await token in activity.pushTokenUpdates {
                guard let payload = MizanLivePushToken.registration(activityID: id, token: token, participantID: participantID, english: english) else { continue }
                self?.pending[id] = payload
                self?.flushPending()
            }
            // The card ended (by the app, the person or a server push): the server stops following it.
            self?.forget(id)
        }
    }

    /// Hands waiting tokens to the page; what it does not accept yet is tried again on the next reading.
    private func flushPending() {
        for (id, payload) in pending {
            Task { @MainActor [weak self] in
                guard await Self.callPage("register", payload) else { return }
                if self?.pending[id] == payload { self?.pending[id] = nil }
                self?.registered.insert(id)
            }
        }
    }

    private func forget(_ id: String) {
        watching[id]?.cancel()
        watching[id] = nil
        pending[id] = nil
        guard registered.remove(id) != nil else { return }
        // Best effort: after sign-out the page has no session any more, and the server forgets the card when the turn ends.
        Task { _ = await Self.callPage("unregister", ["activityId": id]) }
    }

    /// The page's own bridge (src/native/nativeLiveActivity.ts): only `register` and `unregister`, with the page's session.
    private static func callPage(_ name: String, _ input: [String: String]) async -> Bool {
        guard let web = ShellModel.shared.bridge.webView else { return false }
        let result = try? await web.callAsyncJavaScript(
            "const b = window.__nativeLiveActivity; if (!b || typeof b[name] !== 'function') return false; return await b[name](input);",
            arguments: ["name": name, "input": input], in: nil, contentWorld: .page)
        return (result as? Bool) == true
    }
    #else
    func sync(_ state: MizanLiveState?, role: String, participantID: String = "", event: String = "") {}
    func end() {}
    #endif
}
