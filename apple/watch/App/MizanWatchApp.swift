import SwiftUI

// MARK: - MIZAN on Apple Watch
//
// A companion of the iPhone app: the one number that matters for the person's own role (their turn, their committee's count, what
// waits for them), with faces and a Smart Stack card. It has no sign-in of its own and makes no network call: the iPhone hands it a
// ready reading (WatchLink.swift there, `MizanWatchInbox` here on the kit's `WatchVault`). See apple/watch/README.md.

@main
struct MizanWatchApp: App {
    init() {
        WatchKitConfig.relevanceKinds = [MizanWatchKinds.stack]
        MizanWatchInbox.shared.activate()
    }

    var body: some Scene {
        WindowGroup {
            MizanRootView()
        }
        // The system wakes the app in the background when the iPhone sends something (a complication transfer).
        .backgroundTask(.watchConnectivity) {
            await MizanWatchInbox.shared.drain()
        }
    }
}
