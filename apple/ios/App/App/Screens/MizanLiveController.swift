import Foundation
import WebKit
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Live Activity (Lock Screen and Dynamic Island)

/// Starts, updates and ends the one card of the person's own competition event, on top of the shared kit
/// (apple/LiveActivityKit). The app drives it from what the page publishes; the server moves it while the app is closed and
/// starts a participant's card when their turn is near (server/live-activity-push.ts). No App Group.
///
/// Registering needs the person's Firebase session, which only the page holds, so «register» and «start-token» go through the
/// page's bridge (src/native/nativeLiveActivity.ts). Everything that must work with no page (ending the pushes, registering a
/// card the server started) is sent by the app itself.
@MainActor
final class MizanLive {
    static let shared = MizanLive()
    #if canImport(ActivityKit)
    private static let ownerKey = "mizan.live.owner"
    private static let deviceKey = "mizan.live.device"
    private static let releasePath = "/api/live-activity/release"
    private static let releaseStartPath = "/api/live-activity/start-token/release"
    private var kitBox: AnyObject?
    /// The last reading, so switching the card on again brings it back at once.
    private var lastReading: (state: MizanLiveState?, finished: MizanLiveState?, owner: MizanLivePushToken.Owner, event: String)?

    @available(iOS 16.2, *)
    private var kit: LiveCoordinator<MizanLive> {
        if let existing = kitBox as? LiveCoordinator<MizanLive> { return existing }
        let made = LiveCoordinator(
            host: self,
            paths: LivePaths(register: "/api/live-activity/register", unregister: Self.releasePath,
                             registerStart: "/api/live-activity/start-token", removeStart: Self.releaseStartPath, prefix: "mizan.live"),
            transport: LiveTransport(baseURL: MizanConfig.baseURL, send: { await MizanLive.deliver($0) }))
        kitBox = made
        return made
    }

    /// Called from `didFinishLaunching`: a push-to-start or a token update launches the app in the background.
    func start() {
        guard #available(iOS 16.2, *) else { return }
        MizanLiveHideRouter.handler = { await MizanLive.shared.hide() }
        kit.start()
        // Switched off stays off after a relaunch, and a card the server had already sent on its way ends on arrival.
        if !MizanLiveCalm.isOn() { stopEverywhere() }
        Task {
            for await card in Activity<MizanLiveAttributes>.activityUpdates where !MizanLiveCalm.isOn() { kit.end(card) }
        }
    }

    /// The «شاشة القفل» switch.
    func setOn(_ on: Bool) {
        guard #available(iOS 16.2, *) else { return }
        MizanLiveCalm.setOn(on)
        guard on else { stopEverywhere(); return }
        kit.refreshStartRegistration()
        if let last = lastReading { sync(last.state, finished: last.finished, owner: last.owner, event: last.event) }
    }

    /// Whether a card is up right now.
    var hasCard: Bool {
        guard #available(iOS 16.2, *) else { return false }
        return kit.activities.contains { $0.activityState == .active || $0.activityState == .stale }
    }

    /// «إخفاء بطاقة اليوم فقط»: the same as the card's own «إخفاء» (kept hidden until the event changes).
    func hideCurrent() async {
        guard #available(iOS 16.2, *) else { return }
        if let kind = kit.activities.first?.content.state.kind {
            let event = UserDefaults.standard.string(forKey: MizanLiveDismissal.eventKey) ?? ""
            UserDefaults.standard.set(MizanLiveDismissal.token(kind, event: event), forKey: MizanLiveDismissal.key)
        }
        await hide()
    }

    /// Ends every card and takes back the token the server would start the next one with.
    @available(iOS 16.2, *)
    private func stopEverywhere() {
        kit.endAll()
        kit.removeStartRegistration(extra: ["deviceId": deviceID])
    }

    private var owner: MizanLivePushToken.Owner? {
        get { UserDefaults.standard.data(forKey: Self.ownerKey).flatMap { try? JSONDecoder().decode(MizanLivePushToken.Owner.self, from: $0) } }
        set {
            guard let newValue, let data = try? JSONEncoder().encode(newValue) else { UserDefaults.standard.removeObject(forKey: Self.ownerKey); return }
            UserDefaults.standard.set(data, forKey: Self.ownerKey)
        }
    }

    /// A random id for this installation: one remote start per device and day, and one start token per device.
    private var deviceID: String {
        if let id = UserDefaults.standard.string(forKey: Self.deviceKey) { return id }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: Self.deviceKey)
        return id
    }

    func sync(_ state: MizanLiveState?, finished: MizanLiveState?, owner reading: MizanLivePushToken.Owner, event: String) {
        guard #available(iOS 16.2, *) else { return }
        var next = reading
        next.deviceID = deviceID
        next.kind = state?.kind.rawValue ?? ""
        if owner?.role == "participant", next.role != "participant" { kit.removeStartRegistration(extra: ["deviceId": deviceID]) }
        owner = next
        lastReading = (state, finished, reading, event)
        // Switched off: the person is still noted (so switching on works at once), but no card and no token.
        guard MizanLiveCalm.isOn() else { kit.endAll(); return }
        kit.refreshStartRegistration()
        // The person hid this event's card («إخفاء», or a swipe): not started again until the event changes or ends.
        UserDefaults.standard.set(event, forKey: MizanLiveDismissal.eventKey)
        let hidden = UserDefaults.standard.string(forKey: MizanLiveDismissal.key)
        let decision = MizanLiveDismissal.decide(state, event: event, hidden: hidden)
        if decision.hidden != hidden { UserDefaults.standard.set(decision.hidden, forKey: MizanLiveDismissal.key) }

        let desired = next.role == "comp_admin" ? "manager" : next.isJudge ? "judge" : "participant:" + next.participantID
        let plan = LiveReconcile.plan(kit.cards(), desired: decision.show && kit.enabled ? desired : nil)
        // The turn is over: the card that followed it says so and stays a quarter of an hour.
        if state == nil, let finished {
            for a in kit.activities where [.queue, .session].contains(a.content.state.kind) { kit.end(a, final: finished, linger: 15 * 60) }
        }
        for id in plan.end where !(state == nil && finished != nil) { kit.end(kit.activity(id)) }
        guard decision.show, var state, kit.enabled else { return }
        if let same = kit.activity(plan.keep) {
            // A reading older than what the card already shows (the server pushed meanwhile) never replaces it.
            if state.isOlder(than: same.content.state) { return }
            state = state.keeping(same.content.state)
            kit.update(same, content: content(state))
        } else {
            kit.request(MizanLiveAttributes(role: next.role == "comp_admin" ? "manager" : next.isJudge ? "judge" : "participant", key: desired), content: content(state))
            // One counter on the device: a card was shown (kinds are four static labels; nothing leaves the phone).
            MizanLiveCalm.record(.shown, state)
        }
    }

    @available(iOS 16.2, *)
    private func content(_ state: MizanLiveState) -> ActivityContent<MizanLiveState> {
        ActivityContent(state: state, staleDate: state.staleDate, relevanceScore: state.relevance)
    }

    /// «إخفاء»: every card goes, and the server has been told before the background run ends.
    func hide() async {
        guard #available(iOS 16.2, *) else { return }
        for a in kit.activities { MizanLiveCalm.record(.hidden, a.content.state) }
        let sent = kit.activities.map { kit.end($0) }
        for task in sent { await task?.value }
    }

    /// Signed out or another account: no card, and the server starts none on this device.
    func signedOut() {
        guard #available(iOS 16.2, *) else { return }
        kit.removeStartRegistration(extra: ["deviceId": deviceID])
        owner = nil
        lastReading = nil
        kit.endAll()
    }

    /// The kit's transport. «register» and «start-token» need the page's session unless the card carries a claim.
    private nonisolated static func deliver(_ request: URLRequest) async -> Int? {
        var request = request
        guard let url = request.url, let data = request.httpBody,
              let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: String] else { return 400 }
        var bridge: String?
        switch url.path {
        case "/api/live-activity/register":
            if body["claim"] != nil { request.url = URL(string: "/api/live-activity/register-started", relativeTo: url)?.absoluteURL }
            else { bridge = "register" }
        case "/api/live-activity/start-token": bridge = "startToken"
        default: break
        }
        if let bridge { return await callPage(bridge, body) ? 200 : nil }
        guard let (_, response) = try? await URLSession.shared.data(for: request) else { return nil }
        return (response as? HTTPURLResponse)?.statusCode
    }

    /// The page's own bridge: only these calls, with the page's session. False while the page has not installed it.
    private static func callPage(_ name: String, _ input: [String: String]) async -> Bool {
        guard let web = ShellModel.shared.bridge.webView else { return false }
        let result = try? await web.callAsyncJavaScript(
            "const b = window.__nativeLiveActivity; if (!b || typeof b[name] !== 'function') return false; return await b[name](input);",
            arguments: ["name": name, "input": input], in: nil, contentWorld: .page)
        return (result as? Bool) == true
    }
    #else
    func start() {}
    func sync(_ state: MizanLiveState?, finished: MizanLiveState?, owner: MizanLivePushToken.Owner, event: String) {}
    func signedOut() {}
    func setOn(_ on: Bool) {}
    var hasCard: Bool { false }
    func hideCurrent() async {}
    #endif
}

#if canImport(ActivityKit)
@available(iOS 16.2, *)
extension MizanLive: LiveHost {
    func liveKey(_ attributes: MizanLiveAttributes) -> String { attributes.key ?? attributes.role }

    func registration(_ activity: Activity<MizanLiveAttributes>, token: String) -> [String: String]? {
        guard MizanLiveCalm.isOn() else { return nil }
        let mine = owner
        // A card of the other kind (another account's) is never registered as this person's.
        if activity.attributes.claim == nil {
            guard let mine else { return nil }
            let expectedRole = mine.role == "comp_admin" ? "manager" : mine.isJudge ? "judge" : "participant"
            if activity.attributes.role != expectedRole { return nil }
        }
        return MizanLivePushToken.registration(activityID: activity.id, token: token, claim: activity.attributes.claim,
                                               owner: mine, english: activity.content.state.english)
    }

    func startRegistration(token: String) -> [String: String]? {
        MizanLiveCalm.isOn() ? MizanLivePushToken.startRegistration(token: token, owner: owner, os: ProcessInfo.processInfo.operatingSystemVersion.majorVersion) : nil
    }

    func dismissedByPerson(key: String) {
        let kind = key == "manager" ? MizanLiveState.Kind.manager : key == "judge" ? MizanLiveState.Kind.panel : MizanLiveState.Kind(rawValue: owner?.kind ?? "")
        guard let kind else { return }
        let event = UserDefaults.standard.string(forKey: MizanLiveDismissal.eventKey) ?? ""
        UserDefaults.standard.set(MizanLiveDismissal.token(kind, event: event), forKey: MizanLiveDismissal.key)
    }
}
#endif
