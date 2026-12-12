import XCTest
@testable import MizanLogic

/// Phase 10 (Mizan): the one celebration («تم اختبارك», charter 4.4), the Ramadan touch and the switches, on the code that ships.
/// Fairness (apple/LIVE_ACTIVITY.md): nothing here may show or imply a score, ruling, draw, rank or winner.
final class MizanLivePhase10Tests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let utc = TimeZone(identifier: "UTC")!

    private func state(_ kind: MizanLiveState.Kind, asOf: Date? = nil) -> MizanLiveState {
        MizanLiveState(kind: kind, english: false, place: "قاعة 1", count: kind == .queue ? 2 : 0, done: kind == .panel ? 7 : 0, expected: nil, asOf: asOf ?? now,
                       committee: "اللجنة الأولى", total: kind == .panel ? 10 : nil)
    }
    private func store() -> LiveCalmStore {
        let name = "mizan.phase10.\(UUID().uuidString)"
        return LiveCalmStore(prefix: "t", defaults: UserDefaults(suiteName: name)!)
    }

    // MARK: Which states may celebrate

    func testOnlyTheTestedCardCelebrates() {
        for kind in [MizanLiveState.Kind.queue, .session, .panel] {
            XCTAssertNil(MizanLiveBeauty.ending(for: state(kind)), "\(kind)")
            XCTAssertNil(MizanLiveBeauty.celebrationRequest(for: state(kind), stale: false, now: now, enabled: true), "\(kind)")
        }
        XCTAssertEqual(MizanLiveBeauty.ending(for: state(.done)), .tested)
        XCTAssertEqual(LiveCelebrationEnding.tested.word(english: false), MizanLiveFace.summary(for: state(.done), now: now, stale: false).hero)
    }

    func testTheRequestUsesTheFinalStatesOwnTime() throws {
        let r = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: false, now: now, enabled: true, timeZone: utc))
        XCTAssertEqual(r.finalAt, now)
        XCTAssertEqual(r.slot, "lock")
        XCTAssertFalse(r.isOld)
        XCTAssertEqual(r.eventKey, "mizan.tested.2027-01-15")
        let island = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: false, now: now, slot: "expanded", enabled: true, timeZone: utc))
        XCTAssertEqual(island.slot, "expanded")
        XCTAssertEqual(island.eventKey, r.eventKey)
    }

    func testTheKeyHasNoNameCodeCommitteeOrScore() throws {
        var s = state(.done); s.committee = "اللجنة الأولى"; s.place = "قاعة 1"
        let key = MizanLiveBeauty.eventKey(for: s, timeZone: utc)
        XCTAssertEqual(key, MizanLiveBeauty.eventKey(for: state(.done), timeZone: utc))
        XCTAssertNil(key.range(of: "[^a-z0-9.\\-]", options: .regularExpression), key)
    }

    // MARK: Once, never old, slots, switch

    func testOncePerEventAndSlotAndNeverOnOldData() throws {
        let st = store()
        let lock = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: false, now: now, enabled: true, timeZone: utc))
        let island = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: false, now: now, slot: "expanded", enabled: true, timeZone: utc))
        XCTAssertTrue(LiveCelebrationGate.shouldPlay(lock, now: now.addingTimeInterval(2), store: st))
        XCTAssertFalse(LiveCelebrationGate.shouldPlay(lock, now: now.addingTimeInterval(3), store: st), "once per event")
        XCTAssertTrue(LiveCelebrationGate.shouldPlay(island, now: now.addingTimeInterval(4), store: st), "the island is its own slot")
        XCTAssertFalse(LiveCelebrationGate.shouldPlay(island, now: now.addingTimeInterval(5), store: st))

        // A relaunch or a late render (more than 90 seconds after the final state) never celebrates and does not spend the key.
        let late = store()
        XCTAssertFalse(LiveCelebrationGate.shouldPlay(lock, now: now.addingTimeInterval(200), store: late))
        XCTAssertTrue(LiveCelebrationGate.shouldPlay(lock, now: now.addingTimeInterval(10), store: late))
    }

    func testStaleDataNeverCelebrates() throws {
        let stale = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: true, now: now, enabled: true))
        XCTAssertTrue(stale.isOld)
        XCTAssertFalse(LiveCelebrationGate.shouldPlay(stale, now: now.addingTimeInterval(1), store: store()))
        // Far past its stale date (the kit hides the number): also old.
        let past = state(.done, asOf: now.addingTimeInterval(-3 * 3600))
        let r = try XCTUnwrap(MizanLiveBeauty.celebrationRequest(for: past, stale: false, now: now, enabled: true))
        XCTAssertFalse(LiveCelebrationGate.shouldPlay(r, now: now, store: store()))
    }

    func testSwitchOffMeansNothing() {
        XCTAssertNil(MizanLiveBeauty.celebrationRequest(for: state(.done), stale: false, now: now, enabled: false))
        let d = UserDefaults(suiteName: "mizan.phase10.sw.\(UUID().uuidString)")!
        XCTAssertTrue(MizanLiveBeauty.celebrationEnabled(d), "default ON")
        XCTAssertTrue(MizanLiveBeauty.seasonsEnabled(d), "default ON")
        d.set(false, forKey: MizanLiveBeauty.celebrationKey)
        d.set(false, forKey: MizanLiveBeauty.seasonsKey)
        XCTAssertFalse(MizanLiveBeauty.celebrationEnabled(d))
        XCTAssertFalse(MizanLiveBeauty.seasonsEnabled(d))
        XCTAssertFalse(MizanLiveBeauty.killCelebration, "ships ON; flip the constant to roll back")
        XCTAssertFalse(MizanLiveBeauty.killSeasons)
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
