import Foundation

// MARK: - The Apple Watch: the same reading the widgets and the Live Activity already have
//
// What crosses: a `WatchSnapshot` built from what the page published (counts, states, times and the committee's own name and
// hall; no name, no access code, no cookie, no token). The sending itself (the three paths, the sixty-item cap, the quarter-hour
// rule) is the shared kit's `WatchKitPhoneLink`; this file only decides what MIZAN says. See apple/watch/README.md.

@MainActor
final class MizanWatchLink: NSObject {
    static let shared = MizanWatchLink()

    private static let readingKey = "mizan.watch.reading"
    private static let trackerKey = "mizan.watch.tracker"
    /// Set only by `signedOut()`, cleared by the next reading.
    private static let forgottenKey = "mizan.watch.forgotten"

    private struct Stored: Codable {
        var reading: MizanWristReading
        var readAt: Date
    }

    private var stored: Stored?
    private var tracker: MizanWristTracker

    private override init() {
        let defaults = UserDefaults.standard
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .secondsSince1970
        stored = defaults.data(forKey: Self.readingKey).flatMap { try? dec.decode(Stored.self, from: $0) }
        tracker = defaults.data(forKey: Self.trackerKey).flatMap { try? dec.decode(MizanWristTracker.self, from: $0) } ?? MizanWristTracker()
        super.init()
        WatchKitPhoneLink.shared.source = { [unowned self] now in self.snapshot(at: now) }
    }

    /// At launch, before anything else: the app may have been started in the background only to answer the watch.
    func activate() {
        WatchKitPhoneLink.shared.activate()
    }

    /// The page published a new reading (`readAt` is when its answer arrived, so the wrist is never made to look fresher).
    func reading(_ data: MizanData, readAt: Date) {
        guard let r = MizanWristReading.make(from: data, now: readAt, tracker: &tracker) else { return }
        UserDefaults.standard.removeObject(forKey: Self.forgottenKey)
        stored = Stored(reading: r, readAt: readAt)
        save()
        WatchKitPhoneLink.shared.schedulePush()
    }

    /// Signed out, or another account: nothing of the last person stays on the watch either.
    func signedOut() {
        stored = nil
        tracker = MizanWristTracker()
        UserDefaults.standard.removeObject(forKey: Self.readingKey)
        UserDefaults.standard.removeObject(forKey: Self.trackerKey)
        UserDefaults.standard.set(true, forKey: Self.forgottenKey)
        WatchKitPhoneLink.shared.schedulePush()
    }

    private func save() {
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .secondsSince1970
        if let s = stored, let data = try? enc.encode(s) { UserDefaults.standard.set(data, forKey: Self.readingKey) }
        if let data = try? enc.encode(tracker) { UserDefaults.standard.set(data, forKey: Self.trackerKey) }
    }

    /// The snapshot for `now`, or nil when there is nothing to say (no reading yet and the account was not forgotten).
    func snapshot(at now: Date) -> WatchSnapshot? {
        let zone = MizanWristReading.kuwait
        let reading = stored.map { MizanWristWire.snapshot($0.reading, readAt: $0.readAt, sentAt: now, zone: zone) }
        return WatchSnapshot.outgoing(reading: reading, forgotten: UserDefaults.standard.bool(forKey: Self.forgottenKey), at: now, zone: zone)
    }
}
