import AppIntents
import Foundation

// MARK: - Intents that open the app, shared by the app and the widget extension
//
// The interactive widget's buttons (iOS 17) and the Control Center controls (iOS 18) name these intents, so they are compiled
// into both targets. They declare a foreground mode, so the system runs them in the app, where the shell has installed
// `MizanIntentRouter.handler` (AppDelegate). The destination goes through the same validated link as the widget's tap
// (`MizanCompanion.handle(url:)`: only destinations the page published for the signed-in account). Nothing is written and
// nothing is sent; no dialog, nothing spoken. In the extension process the router has no handler and does nothing.

@MainActor
enum MizanIntentRouter {
    /// Installed by the app at launch. A destination asked for before that waits for it.
    static var handler: ((String) -> Void)? {
        didSet { if let h = handler, let id = pending { pending = nil; h(id) } }
    }
    private static var pending: String?

    static func open(_ id: String) {
        if let h = handler { h(id) } else { pending = id }
    }
}

/// «افتح الآن»: where the person's own competition stands now (their turn, their committee, the overview or the competitions).
@available(iOS 16.0, *)
struct OpenMizanNowIntent: AppIntent {
    static let title: LocalizedStringResource = "افتح ميزان الآن"
    static let description = IntentDescription("يفتح ميزان على ما يهمّك الآن: دورك، أو لجنتك، أو مسابقاتك.")
    static var openAppWhenRun: Bool { true }
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        let id = MizanQuickOpen.destination(MizanShared.readBriefing())
        await MainActor.run { MizanIntentRouter.open(id) }
        return .result()
    }
}

/// Opens the participant's own journey (their turn, committee and hall).
@available(iOS 16.0, *)
struct OpenMyTurnIntent: AppIntent {
    static let title: LocalizedStringResource = "افتح دوري"
    static let description = IntentDescription("يفتح صفحة رحلتك في المسابقة: دورك ولجنتك وقاعتك.")
    static var openAppWhenRun: Bool { true }
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        await MainActor.run { MizanIntentRouter.open("journey") }
        return .result()
    }
}

/// Opens the notifications screen.
@available(iOS 16.0, *)
struct OpenMizanAlertsIntent: AppIntent {
    static let title: LocalizedStringResource = "تنبيهات ميزان"
    static let description = IntentDescription("يفتح تنبيهاتك في ميزان.")
    static var openAppWhenRun: Bool { true }
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        await MainActor.run { MizanIntentRouter.open("n.alerts") }
        return .result()
    }
}

#if canImport(ActivityKit) && os(iOS)
import ActivityKit

/// Installed by the app: ends the cards and waits until the server has been told (the intent runs in the background, with no
/// page loaded). In the widget extension it has no handler.
@MainActor
enum MizanLiveHideRouter {
    static var handler: (() async -> Void)?
}

/// «إخفاء» inside the Live Activity: ends the card now and keeps it hidden for this event (MizanLiveDismissal). Runs in the
/// app's process (LiveActivityIntent), in the background: the app does not open. The app also tells the server to stop
/// following it, directly (no WebView).
@available(iOS 17.0, *)
struct HideMizanLiveCardIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "إخفاء بطاقة ميزان"
    static let description = IntentDescription("يخفي بطاقة دورك أو لجنتك من شاشة القفل حتى يتغيّر الحدث.")
    static var isDiscoverable: Bool { false }
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .background }

    func perform() async throws -> some IntentResult {
        let running = Activity<MizanLiveAttributes>.activities
        if let kind = running.first?.content.state.kind {
            let event = UserDefaults.standard.string(forKey: MizanLiveDismissal.eventKey) ?? ""
            UserDefaults.standard.set(MizanLiveDismissal.token(kind, event: event), forKey: MizanLiveDismissal.key)
        }
        if let handler = await MizanLiveHideRouter.handler { await handler() }
        else { for activity in running { await activity.end(nil, dismissalPolicy: .immediate) } }
        return .result()
    }
}
#endif
