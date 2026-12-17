import UIKit
import WidgetKit

/// The app's half of the widgets: its own reading now, a read-only key so they can renew it while the app is closed, and
/// nothing of the last person once they sign out or another signs in.
@MainActor
final class MizanWidgetSync {
    private static let ownerKey = "mizan.widget.owner"
    private static let deviceKey = "mizan.widget.device"
    /// The roles the server gives a key to (server/widget-reading.ts); others are renewed by the app only.
    static let followers: Set<String> = ["participant"]

    private let enrollment: GlanceEnrollment<MizanGlance>
    private var work: Task<Void, Never>?
    private var generation = 0
    private var triedAt: (owner: String, at: Date)?

    init() {
        var source = GlanceSource<MizanGlance>.mizan
        let direct = source.send
        // Enrolling needs the person's session, and only the page holds it. Reading and revoking go straight to the server.
        source.send = { request in
            guard request.url?.lastPathComponent == "enroll" else { return await direct(request) }
            guard let data = request.httpBody, let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: String] else { return nil }
            return await Self.askPage(body) ? (200, Data()) : nil
        }
        enrollment = GlanceEnrollment(source: source, prefix: "mizan")
    }

    private static func askPage(_ body: [String: String]) async -> Bool {
        guard let web = ShellModel.shared.bridge.webView else { return false }
        let result = try? await web.callAsyncJavaScript(
            "const b = window.__nativeWidget; if (!b) return false; return await b.enroll(input);",
            arguments: ["input": body], in: nil, contentWorld: .page)
        return (result as? Bool) == true
    }

    private var deviceID: String {
        if let id = UserDefaults.standard.string(forKey: Self.deviceKey) { return id }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: Self.deviceKey)
        return id
    }

    func update(_ data: MizanData, fresh: Bool, readAt: Date) {
        guard let s = data.snapshot, !s.account.isEmpty else { return }
        let owner = [s.account, s.role, s.competition?.id ?? "", s.participant?.id ?? ""].joined(separator: "|")
        let previous = UserDefaults.standard.string(forKey: Self.ownerKey)
        let changed = previous != nil && previous != owner
        if changed {
            // Another person, role or competition: the last one's widgets are emptied before anything else.
            generation += 1
            GlanceSource<MizanGlance>.mizan.vault.set(.reading, nil)
            MizanCompetitionStore.save([], english: false)
            WidgetCenter.shared.reloadAllTimelines()
        }
        UserDefaults.standard.set(owner, forKey: Self.ownerKey)
        MizanWidgetWritten.mark()
        let glance = MizanGlance.make(from: data, now: readAt)
        var draw = false
        if fresh { draw = MizanCompetitionStore.save(MizanCompetitionCard.list(from: data), english: !s.ar, now: readAt) }

        var proof = ["account": s.account, "deviceId": deviceID, "language": s.ar ? "ar" : "en",
                     "competitionId": s.competition?.id ?? "", "participantId": s.participant?.id ?? ""]
        if let device = GlanceSilent.deviceToken { proof["device"] = device }
        // A server that said no, or a page not ready yet, is asked again in five minutes, not on every publication.
        let ask = fresh && Self.followers.contains(s.role) && s.competition != nil
            && !(triedAt?.owner == owner && Date().timeIntervalSince(triedAt!.at) < 300)
        let mine = generation
        let before = work
        work = Task { [weak self] in
            await before?.value
            guard let self else { return }
            if changed { await self.enrollment.withdraw() }
            guard mine == self.generation else { return }
            // Stored after the old key is withdrawn, so the withdrawal never takes the new reading with it.
            if let glance { draw = GlanceSource<MizanGlance>.mizan.store(glance, fresh: fresh, now: readAt) || draw }
            if draw { WidgetCenter.shared.reloadAllTimelines() }
            guard ask else { return }
            if await self.enrollment.enroll(owner: owner, proof: proof) { WidgetCenter.shared.reloadAllTimelines() }
            else if GlanceSource<MizanGlance>.mizan.vault.text(.key) == nil { self.triedAt = (owner, Date()) }
        }
    }

    /// Signed out: the reading goes at once, then the server is told until it answers.
    func forget() {
        generation += 1
        triedAt = nil
        MizanWidgetWritten.mark()
        UserDefaults.standard.removeObject(forKey: Self.ownerKey)
        GlanceSource<MizanGlance>.mizan.vault.set(.reading, nil)
        MizanCompetitionStore.save([], english: false)
        WidgetCenter.shared.reloadAllTimelines()
        let before = work
        // The withdrawal does not wait for an enrollment on its way: that one is cancelled by it.
        work = Task { [weak self] in
            await self?.enrollment.withdraw()
            await before?.value
            guard let self else { return }
            // A store that was already running cannot leave the reading behind.
            if UserDefaults.standard.string(forKey: Self.ownerKey) == nil { GlanceSource<MizanGlance>.mizan.vault.set(.reading, nil) }
            WidgetCenter.shared.reloadAllTimelines()
        }
    }
}
