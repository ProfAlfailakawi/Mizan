import XCTest
@testable import MizanLogic

/// Phase 10 (Mizan): the Ramadan touch and the guard that Mizan has no celebration, on the code that ships.
/// Fairness (apple/LIVE_ACTIVITY.md): nothing here may show or imply a score, ruling, draw, rank or winner.
final class MizanLivePhase10Tests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let utc = TimeZone(identifier: "UTC")!

    private func state(_ kind: MizanLiveState.Kind, asOf: Date? = nil) -> MizanLiveState {
        MizanLiveState(kind: kind, english: false, place: "قاعة 1", count: kind == .queue ? 2 : 0, done: kind == .panel ? 7 : 0, expected: nil, asOf: asOf ?? now,
                       committee: "اللجنة الأولى", total: kind == .panel ? 10 : nil)
    }
    // MARK: No celebration, by design (fairness)

    private func data(status: String) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"participant","account":"u1","name":"x","ar":true,
          "competition":{"id":"c1","name":"c","status":"live"},
          "participant":{"id":"p1","code":"A-101","name":"x","status":"\(status)","committee":{"code":"C1","name":"c","hall":"h"},
            "queue":{"number":7,"ahead":0,"waitMinutes":0,"expectedAt":"2027-03-01T09:30:00Z"},"result":{"score":97.5,"status":"published"}}}}
        """)!
    }

    /// The `done` card is built for tested, certified AND appealed participants alike and carries no status, so no moment of joy may
    /// exist on it: it could read as a favourable outcome before the official release.
    func testTheDoneCardIsIdenticalForTestedCertifiedAndAppealed() throws {
        let states = try ["tested", "certified", "appealed"].map { try XCTUnwrap(MizanLiveState.finished(from: data(status: $0), now: now)) }
        XCTAssertEqual(states[0], states[1])
        XCTAssertEqual(states[1], states[2])
        for st in states {
            XCTAssertEqual(st.kind, .done)
            let keys = Set((try JSONSerialization.jsonObject(with: JSONEncoder().encode(st)) as! [String: Any]).keys)
            XCTAssertFalse(keys.contains("status"))
            let summary = MizanLiveFace.summary(for: st, now: now, stale: false)
            XCTAssertEqual(summary.hero, "تم اختبارك")
            XCTAssertNil(summary.title); XCTAssertNil(summary.footnote)
        }
    }

    /// Mizan has no celebration wiring: the kit's celebration API must not appear in any source this app ships.
    func testNoCelebrationAPIInShippedSources() throws {
        let app = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("../ios/App").standardized
        let roots = [app.appendingPathComponent("Shared"), app.appendingPathComponent("MizanWidgets"), app.appendingPathComponent("App")]
        var scanned = 0
        for root in roots {
            let files = FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil)?.compactMap { $0 as? URL }.filter { $0.pathExtension == "swift" } ?? []
            for file in files {
                let text = try String(contentsOf: file, encoding: .utf8)
                scanned += 1
                for banned in [".liveCelebration(", "LiveCelebrationRequest", "LiveCelebrationGate", "LiveCelebrationEnding", "LiveCelebrationDriver", "celebrationEnabled", "killCelebration"] {
                    XCTAssertFalse(text.contains(banned), "\(banned) in \(file.lastPathComponent)")
                }
            }
        }
        XCTAssertGreaterThan(scanned, 10)
    }

    func testSeasonSwitch() {
        let d = UserDefaults(suiteName: "mizan.phase10.sw.\(UUID().uuidString)")!
        XCTAssertTrue(MizanLiveBeauty.seasonsEnabled(d), "default ON")
        d.set(false, forKey: MizanLiveBeauty.seasonsKey)
        XCTAssertFalse(MizanLiveBeauty.seasonsEnabled(d))
        XCTAssertFalse(MizanLiveBeauty.killSeasons, "ships ON; flip the constant to roll back")
    }

    // MARK: Seasons: Ramadan only, no competition tint

    func testRamadanTouchOnlyInRamadanAndOnlyWhenOn() {
        let ramadan = DateComponents(calendar: Calendar(identifier: .gregorian), timeZone: utc, year: 2027, month: 2, day: 20, hour: 12).date!
        let ordinary = DateComponents(calendar: Calendar(identifier: .gregorian), timeZone: utc, year: 2027, month: 6, day: 20, hour: 12).date!
        for kind in [MizanLiveState.Kind.queue, .session, .panel, .done] {
            let s = state(kind)
            XCTAssertEqual(MizanLiveBeauty.theme(for: s, now: ramadan, enabled: true, timeZone: utc).season?.symbol, "moon.stars.fill", "\(kind)")
            XCTAssertNil(MizanLiveBeauty.theme(for: s, now: ordinary, enabled: true, timeZone: utc).season, "\(kind)")
            XCTAssertNil(MizanLiveBeauty.theme(for: s, now: ramadan, enabled: false, timeZone: utc).season, "\(kind)")
            // The app's own accent, symbol and shape are untouched by a season.
            let base = MizanLiveFace.theme(for: s), seasoned = MizanLiveBeauty.theme(for: s, now: ramadan, enabled: true, timeZone: utc)
            XCTAssertEqual(base.symbol, seasoned.symbol)
            XCTAssertEqual(base.progress, seasoned.progress)
        }
    }

    func testNoCompetitionOrExamSeasonIsEverInjected() {
        // Mizan's live state has no competition dates, so a competition tint must never appear, whatever the day.
        for offset in stride(from: 0, to: 366 * 86_400, by: 7 * 86_400) {
            let t = now.addingTimeInterval(TimeInterval(offset))
            let season = LiveSeasonCalendar.current(now: t, windows: LiveSeasonWindows(), timeZone: utc)
            XCTAssertTrue(season == .none || season == .ramadan)
        }
    }

    // MARK: The card words did not change

    func testWiringAddsNoNewWords() {
        let s = state(.done)
        let a = MizanLiveFace.summary(for: s, now: now, stale: false)
        XCTAssertEqual(a.hero, "تم اختبارك")
        XCTAssertNil(a.title); XCTAssertNil(a.footnote)
        XCTAssertEqual(a.tone, .done)
    }

    func testNoAudioOrSpeechInTheWiring() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("../ios/App/Shared/MizanLiveFaces.swift").standardized
        let text = try String(contentsOf: url, encoding: .utf8)
        for banned in ["AVSpeech", "AVAudio", "AudioToolbox", "AudioServices", "UIFeedbackGenerator", "NSSound"] {
            XCTAssertFalse(text.contains(banned), banned)
        }
    }
}
