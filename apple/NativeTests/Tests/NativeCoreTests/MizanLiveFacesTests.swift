import XCTest
@testable import MizanLogic

/// Phase 9 (Mizan): the faces, the calm rules and the mandatory scenarios (charter section 10), run on the code that ships.
final class MizanLiveFacesTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    private func queue(_ count: Int, english: Bool = false, asOf: Date? = nil, expected: Date? = nil) -> MizanLiveState {
        MizanLiveState(kind: .queue, english: english, place: "قاعة 1", count: count, done: 0, expected: expected, asOf: asOf ?? now, committee: "اللجنة الأولى")
    }
    private func panel(done: Int = 7, total: Int = 10, waiting: Int = 2, english: Bool = false, started: Date? = nil, overrun: Bool? = nil, rest: Bool? = nil) -> MizanLiveState {
        MizanLiveState(kind: .panel, english: english, place: "اللجنة الأولى", count: waiting, done: done, expected: nil, asOf: now, total: total, startedAt: started, overrun: overrun, rest: rest)
    }
    private func words(_ s: LivePatternSummary) -> String { [s.hero, s.title ?? "", s.footnote ?? "", s.compactValue, s.chip ?? "", s.stateWord ?? ""].joined(separator: " | ") }

    // MARK: Every string the cards put on a lock screen

    /// The complete list of lock-screen words, from the code. A name, a code, a queue number, a score, a rank or «qualified» never
    /// appears; the hall and committee name come from the committee itself.
    func testEveryLockScreenStringIsAWordAHallOrACount() {
        let states: [MizanLiveState] = [queue(5), queue(1), queue(0), MizanLiveState(kind: .session, english: false, place: "قاعة 1", count: 0, done: 0, asOf: now, committee: "اللجنة الأولى"),
                                        MizanLiveState(kind: .done, english: false, place: "", count: 0, done: 0, asOf: now),
                                        panel(), panel(overrun: true), panel(done: 10, total: 13, waiting: 3, rest: true)]
        var seen = Set<String>()
        for base in states {
            for english in [false, true] {
                var s = base; s.english = english
                for stale in [false, true] {
                    let summary = MizanLiveFace.summary(for: s, now: now, stale: stale)
                    let text = words(summary) + " " + summary.spoken(english: english)
                    seen.insert(text)
                    XCTAssertNil(text.range(of: "(^|[^0-9])0:00", options: .regularExpression), text)
                    for banned in ["@", "A-1", "score", "درجة", "الدرجة", "rank", "الترتيب", "تأهل", "qualified", "winner", "فاز", "الطابور رقم", "queue number", "نتيجة", "result", "اسم", "name", "رمز", "code", "تجاوز", "Over ", "late", "تأخر"] {
                        XCTAssertFalse(text.contains(banned), "\(banned) in \(text)")
                    }
                }
            }
        }
        XCTAssertGreaterThan(seen.count, 20)
    }

    func testTheFixedPhrases() {
        XCTAssertEqual(MizanLiveFace.summary(for: queue(3), now: now, stale: false).title, "قبلك")
        XCTAssertEqual(MizanLiveFace.summary(for: queue(3), now: now, stale: false).hero, "3")
        XCTAssertEqual(MizanLiveFace.summary(for: queue(0), now: now, stale: false).hero, "أنت التالي")
        XCTAssertEqual(MizanLiveFace.summary(for: queue(0, english: true), now: now, stale: false).hero, "You are next")
        XCTAssertEqual(MizanLiveFace.summary(for: panel(), now: now, stale: false).title, "اختبرت من 10")
        XCTAssertEqual(MizanLiveFace.summary(for: panel(english: true), now: now, stale: false).title, "tested of 10")
        XCTAssertEqual(MizanLiveFace.summary(for: panel(overrun: true), now: now, stale: false).footnote, "مضى وقت أطول من المعتاد")
        XCTAssertEqual(MizanLiveFace.summary(for: panel(rest: true), now: now, stale: false).footnote, "استراحة قصيرة؟")
        let late = MizanLiveFace.summary(for: panel(overrun: true), now: now, stale: false)
        XCTAssertEqual(late.tone, .calm, "an advisory word, never an alarm a bystander could read")
        XCTAssertNil(late.stateWord)
        XCTAssertEqual(MizanLiveFace.summary(for: MizanLiveState(kind: .done, english: false, place: "", count: 0, done: 0, asOf: now), now: now, stale: false).hero, "تم اختبارك")
        XCTAssertEqual(MizanLiveFace.summary(for: MizanLiveState(kind: .session, english: false, place: "", count: 0, done: 0, asOf: now), now: now, stale: false).hero, "تفضّل الآن")
    }

    func testManagerProgressNamesTheTestedAttendancePool() {
        var state = MizanLiveState(kind: .manager, english: false, place: "", count: 3, done: 17,
                                   asOf: now, total: 28, activePanels: 4, pausedPanels: 1)
        let arabic = MizanLiveFace.summary(for: state, now: now, stale: false)
        XCTAssertEqual(arabic.hero, "17")
        XCTAssertEqual(arabic.title, "اختُبر من أصل 28 حاضرًا")
        XCTAssertEqual(arabic.footnote, "4 لجان تعمل · 1 متوقفة · 3 في الانتظار")
        state.english = true
        let english = MizanLiveFace.summary(for: state, now: now, stale: false)
        XCTAssertEqual(english.title, "tested of 28 checked in")
        XCTAssertEqual(english.footnote, "4 active panels · 1 paused · 3 waiting")
    }

    func testQueueDoesNotClaimACompletionPercentage() {
        // "You are next" is a confirmed stage; positive counts have no known total.
        for count in [1, 3, 10, 100] {
            let state = queue(count)
            XCTAssertNotEqual(MizanLiveFace.theme(for: state).progress, .giantRing)
            XCTAssertNil(MizanLiveFace.summary(for: state, now: now, stale: false).progress.resolvedFraction)
        }
        XCTAssertEqual(MizanLiveFace.theme(for: panel()).progress, .giantRing)
        XCTAssertEqual(MizanLiveFace.summary(for: panel(), now: now, stale: false).progress.resolvedFraction, 0.7)
    }

    // MARK: Section 10: the mandatory scenarios

    /// A static state for two hours: never a number shown as current, never a frozen clock.
    func testStaticForTwoHoursTheNumberIsOldThenGone() {
        let s = queue(3, expected: now.addingTimeInterval(1500))
        let fresh = MizanLiveFace.summary(for: s, now: now.addingTimeInterval(60), stale: false)
        XCTAssertFalse(fresh.isOld); XCTAssertEqual(fresh.hero, "3")
        let old = MizanLiveFace.summary(for: s, now: now.addingTimeInterval(21 * 60), stale: false)
        XCTAssertTrue(old.isOld, "past the stale date (20 minutes) the number is drawn old")
        XCTAssertEqual(old.footnote, "افتح التطبيق للتحديث")
        let twoHours = MizanLiveFace.summary(for: s, now: now.addingTimeInterval(2 * 3600), stale: false)
        XCTAssertTrue(twoHours.isOld)
        XCTAssertEqual(twoHours.hero, "ميزان", "two hours on, no number at all")
        XCTAssertEqual(twoHours.compactValue, "")
        XCTAssertNil(twoHours.progress.fraction)
        // The clock row prints no countdown either: a participant's expected turn is a time of day, so it cannot freeze at 0:00.
        XCTAssertNil(s.timerEnd(at: now.addingTimeInterval(2 * 3600)))
    }

    /// Offline: the system marks the card stale, whatever the clock says.
    func testOfflineStaleNeverPassesForCurrent() {
        for s in [queue(2), panel(), MizanLiveState(kind: .session, english: false, place: "", count: 0, done: 0, asOf: now)] {
            let summary = MizanLiveFace.summary(for: s, now: now, stale: true)
            XCTAssertTrue(summary.isOld); XCTAssertEqual(summary.footnote, "افتح التطبيق للتحديث"); XCTAssertEqual(summary.compactGlyph, "arrow.triangle.2.circlepath")
        }
    }

    /// Relaunch: what was hidden and counted is read back from disk, not from memory.
    func testRelaunchRemembersTheHideAndTheCounters() throws {
        let suite = "mizan.test.\(UUID().uuidString)"
        let a = try XCTUnwrap(UserDefaults(suiteName: suite)); defer { a.removePersistentDomain(forName: suite) }
        let s = queue(2)
        let event = MizanLiveDismissal.event(account: "u1", competition: "c1")
        a.set(MizanLiveDismissal.token(.queue, event: event), forKey: MizanLiveDismissal.key)
        MizanLiveCalm.record(.shown, s, defaults: a); MizanLiveCalm.record(.hidden, s, defaults: a)
        // A new process: a new UserDefaults object over the same store.
        let b = try XCTUnwrap(UserDefaults(suiteName: suite))
        XCTAssertFalse(MizanLiveDismissal.decide(s, event: event, hidden: b.string(forKey: MizanLiveDismissal.key)).show)
        let metrics = MizanLiveCalm.store(b).load("metrics", as: LiveMetrics.self, default: LiveMetrics())
        XCTAssertEqual(metrics.kinds["participant.queue"]?.shown, 1)
        XCTAssertEqual(metrics.kinds["participant.queue"]?.hidden, 1)
        XCTAssertEqual(Set(metrics.kinds.keys), ["participant.queue"], "only the static kind label is stored")
    }

    /// Two moments at once for one person: one card, the turn first; the other is only a number in the chip.
    func testTwoSimultaneousMomentsGiveOneCard() {
        let turn = MizanLiveState(kind: .session, english: false, place: "قاعة 1", count: 0, done: 0, asOf: now)
        let sitting = panel()
        let pick = LivePriorityEngine.pick([MizanLiveCalm.candidate(for: sitting, event: "e"), MizanLiveCalm.candidate(for: turn, event: "e")])
        XCTAssertEqual(pick.primary?.kind, "participant.session")
        XCTAssertEqual(pick.chip(english: false), "و1 غيرها")
        XCTAssertEqual(pick.chip(english: true), "+1 more")
        let order = [MizanLiveCalm.candidate(for: queue(4), event: "e"), MizanLiveCalm.candidate(for: turn, event: "e"), MizanLiveCalm.candidate(for: MizanLiveState(kind: .done, english: false, place: "", count: 0, done: 0, asOf: now), event: "e")]
        XCTAssertEqual(LivePriorityEngine.pick(order).primary?.kind, "participant.session")
        XCTAssertEqual(LivePriorityEngine.pick(order.reversed()).primary?.kind, "participant.session", "never depends on the input order")
        // On the device: the participant's card and the judge's card never both stay.
        let cards = [LiveCard(id: "a", key: "participant:p1", phase: .active), LiveCard(id: "b", key: "judge", phase: .active)]
        let plan = LiveReconcile.plan(cards, desired: "participant:p1")
        XCTAssertEqual(plan.keep, "a"); XCTAssertEqual(plan.end, ["b"])
    }

    /// Hide, then a new event: the hidden moment stays hidden (also when it turns «over time»); a new competition, kind or account shows.
    func testHideThenNewEvent() {
        let event = MizanLiveDismissal.event(account: "u1", competition: "c1")
        let calm = panel(); let late = panel(overrun: true); let rest = panel(rest: true)
        let hidden = MizanLiveDismissal.token(.panel, event: event)
        for s in [calm, late, rest] { XCTAssertFalse(MizanLiveDismissal.decide(s, event: event, hidden: hidden).show, "the pace flags never bring a hidden card back") }
        XCTAssertTrue(MizanLiveDismissal.decide(calm, event: MizanLiveDismissal.event(account: "u1", competition: "c2"), hidden: hidden).show, "another competition")
        XCTAssertTrue(MizanLiveDismissal.decide(calm, event: MizanLiveDismissal.event(account: "u2", competition: "c1"), hidden: hidden).show, "another account")
        XCTAssertTrue(MizanLiveDismissal.decide(queue(1), event: event, hidden: hidden).show, "another kind")
        // The kit's own memory agrees: the third hide of a kind asks once.
        var memory = LiveHideMemory()
        var asked = 0
        for n in 0..<5 { if case .askToStop = memory.hide(eventKey: "e\(n)", kind: "judge.panel", now: now) { asked += 1 } }
        XCTAssertEqual(asked, 1)
    }

    /// A server reading is never overwritten by an older app reading, and the pace flags stay with the same moment only.
    func testAppReadingKeepsTheServersPaceOnlyForTheSameMoment() {
        let server = panel(waiting: 2, started: now.addingTimeInterval(-900), overrun: true)
        let app = panel(waiting: 2)
        XCTAssertEqual(app.keeping(server).overrun, true)
        XCTAssertEqual(app.keeping(server).startedAt, server.startedAt)
        XCTAssertNil(panel(waiting: 1).keeping(server).overrun, "the next participant came in: the old flag is dropped")
    }

    /// An update over a running card (an older build wrote it): the state decodes without the new keys.
    func testAnOlderStateStillDecodes() throws {
        let old = #"{"kind":"panel","english":false,"place":"اللجنة","count":2,"done":7,"asOf":818586000,"total":10}"#
        let s = try JSONDecoder().decode(MizanLiveState.self, from: Data(old.utf8))
        XCTAssertNil(s.overrun); XCTAssertNil(s.rest); XCTAssertNil(s.note)
        let newer = try JSONEncoder().encode(panel(overrun: true))
        XCTAssertEqual(try JSONDecoder().decode(MizanLiveState.self, from: newer).overrun, true)
    }

    func testCalmKindsAreStaticLabels() {
        for k in MizanLiveCalm.kinds { XCTAssertEqual(LiveMetrics.cleanKind(k), k) }
        var m = LiveMetrics()
        XCTAssertFalse(m.record(.shown, kind: "participant.A-101", allowed: MizanLiveCalm.kinds))
    }
}
