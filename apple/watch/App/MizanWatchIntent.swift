import AppIntents
import SwiftUI

// MARK: - The Action button (Apple Watch Ultra)
//
// For a judge the one clear action is «open the session»: the watch app opens on the judge's screen and offers the session to the
// iPhone (Handoff). Nothing is checked in, advanced or recorded from the wrist. Only the judge role has an effect: for any other role the
// screen simply opens on its own reading and no session is offered.

@MainActor
final class MizanWatchRouter: ObservableObject {
    static let shared = MizanWatchRouter()
    /// Set by the Action button; the judge's screen offers the session at once, then clears it.
    @Published var offerSession = false

    func requestSession() {
        offerSession = true
        Task { try? await Task.sleep(nanoseconds: 35_000_000_000); offerSession = false }
    }
}

struct OpenMizanSessionIntent: AppIntent {
    static let title: LocalizedStringResource = "افتح الجلسة"
    static let description = IntentDescription("Opens Mizan on the watch and offers the judge's session on the paired device.")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        MizanWatchRouter.shared.requestSession()
        return .result()
    }
}

struct MizanWatchShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenMizanSessionIntent(), phrases: ["افتح الجلسة في \(.applicationName)", "Open the session in \(.applicationName)"],
                    shortTitle: "افتح الجلسة", systemImageName: "scalemass")
    }
}
