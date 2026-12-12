import XCTest
@testable import MizanLogic

/// The wrist: what the iPhone builds, how it crosses, what the screens and faces say, and the one tap an arrival may cause.
final class MizanWatchTests: XCTestCase {
    private let now = ISO8601DateFormatter().date(from: "2027-03-01T09:00:00Z")!
    private let zone = MizanWristReading.kuwait

    // MARK: Builders

    private func participant(status: String = "in_queue", comp: String = "live", ahead: Int = 3, expectedAt: String = "2027-03-01T09:30:00Z", arrival: String = "", start: String = "2027-03-01T00:00:00Z", days: Int = 1) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"participant","account":"u1","name":"علي","ar":true,
          "competition":{"id":"c1","name":"كأس","status":"\(comp)","start":"\(start)","days":\(days),"day":1},
          "participant":{"id":"p1","code":"A-101","name":"علي","status":"\(status)","arrivalSlot":"\(arrival)",
            "committee":{"code":"C1","name":"اللجنة الأولى","hall":"قاعة 1"},
            "queue":{"number":7,"ahead":\(ahead),"waitMinutes":20,"expectedAt":"\(expectedAt)"},"result":{"score":97.5,"status":"published"}}}}
        """)!
    }

    private func judge(inSession: Bool = true, waiting: Int = 4, done: Int = 7, avg: Int = 5) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"judge","account":"j1","name":"الشيخ","ar":true,"competition":{"id":"c1","name":"م","status":"live"},
         "judge":{"committee":{"code":"C1","name":"اللجنة الأولى","hall":"ق1","completed":\(done),"averageMinutes":\(avg),"status":"testing"},"waiting":\(waiting),"inSession":\(inSession),
                  "queue":[{"code":"A-9","category":"الحفظ","queueNumber":1,"status":"in_session","name":"سري"}]}}}
        """)!
    }

    private func ops(frozen: Bool = false, critical: Bool = false) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"ops_manager","account":"o1","competition":{"id":"c1","name":"م","status":"\(frozen ? "paused" : "live")"},
         "admin":{"counts":{"approved":100,"in_queue":20,"tested":140,"certified":10,"submitted":3},
          "attention":[{"id":"inc1","title":"حريق","kind":"incident","tone":"\(critical ? "critical" : "warning")","count":2}],
          "committees":[{"code":"C1","name":"لجنة 1","status":"testing","queue":9},{"code":"C2","name":"لجنة 2","status":"paused","queue":6},{"code":"C3","name":"لجنة 3","status":"ready","queue":0}]}}}
        """)!
    }

    private func make(_ d: MizanData, at t: Date? = nil, _ tr: inout MizanWristTracker) -> MizanWristReading? {
        MizanWristReading.make(from: d, now: t ?? now, tracker: &tr)
    }

    private func snap(_ r: MizanWristReading, readAt: Date? = nil) -> WatchSnapshot {
        MizanWristWire.snapshot(r, readAt: readAt ?? now, sentAt: now, zone: zone)
    }

    // MARK: Participant

    func testQueueTurnCarriesCountPlaceAndExpectedOnly() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(participant(), &tr))
        XCTAssertEqual(r.role, .participant)
        XCTAssertEqual(r.turn?.phase, .queue)
        XCTAssertEqual(r.turn?.ahead, 3)
        XCTAssertEqual(r.turn?.committee, "اللجنة الأولى")
        XCTAssertEqual(r.turn?.expected, now.addingTimeInterval(1800))
        let back = try XCTUnwrap(MizanWristWire.reading(from: snap(r)))
        XCTAssertEqual(back.turn, r.turn)
        let json = String(decoding: try JSONEncoder().encode(snap(r)), as: UTF8.self)
        for secret in ["A-101", "علي", "97.5", "published", "سري"] {
            XCTAssertFalse(json.contains(secret), "\(secret) must not cross")
        }
    }

    func testCalledIsTheCallAndTestedIsOnlyDone() throws {
        var tr = MizanWristTracker()
        let called = try XCTUnwrap(make(participant(status: "in_session"), &tr))
        XCTAssertEqual(called.turn?.phase, .called)
        let done = try XCTUnwrap(make(participant(status: "certified"), &tr))
        XCTAssertEqual(done.turn?.phase, .done)
        XCTAssertEqual(done.turn?.committee, "", "after the test nothing but «تم اختبارك»")
        let text = MizanWatchText(arabic: true)
        let face = MizanWristFace.make(MizanWristModel.make(snap(done), now: now), now: now, text: text)
        XCTAssertEqual(face.line, "تم اختبارك")
    }

    func testPausedCompetitionHasNoQueueTurn() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(participant(comp: "paused"), &tr))
        XCTAssertEqual(r.turn?.phase, .idle)
    }

    func testDayBeforeAppointmentOnlyWithADerivableDate() throws {
        var tr = MizanWristTracker()
        let d = participant(status: "approved", comp: "registration_closed", arrival: "09:00–09:20", start: "2027-03-02T00:00:00Z")
        let r = try XCTUnwrap(make(d, &tr))
        XCTAssertEqual(r.turn?.phase, .scheduled)
        let a = try XCTUnwrap(r.turn?.appointment)
        var cal = Calendar(identifier: .gregorian); cal.timeZone = zone
        XCTAssertEqual(cal.component(.hour, from: a), 9)
        XCTAssertEqual(cal.component(.day, from: a), 2)
        let face = MizanWristFace.make(MizanWristModel.make(snap(r), now: now), now: now, text: MizanWatchText(arabic: true))
        XCTAssertEqual(face.big, "09:00")
        XCTAssertTrue(face.line.hasPrefix("موعدك"))
        // A running multi-day competition: the slot's day is unknown, so no appointment is invented.
        let multi = try XCTUnwrap(make(participant(status: "approved", comp: "live", arrival: "09:00–09:20", start: "2027-03-01T00:00:00Z", days: 3), &tr))
        XCTAssertEqual(multi.turn?.phase, .idle)
    }

    func testQueueArcAndNearTone() throws {
        var tr = MizanWristTracker()
        _ = make(participant(ahead: 8), &tr)
        let r = try XCTUnwrap(make(participant(ahead: 2), &tr))
        XCTAssertEqual(r.turn?.startedWith, 8)
        let m = MizanWristModel.make(snap(r), now: now)
        let f = MizanWristFace.make(m, now: now, text: MizanWatchText(arabic: true))
        XCTAssertEqual(f.big, "2")
        XCTAssertEqual(f.line, MizanWatchText(arabic: true).ahead(2))
        XCTAssertEqual(f.tone, .near)
        XCTAssertEqual(try XCTUnwrap(f.progress), 0.75, accuracy: 0.01)
    }

    // MARK: Judge

    func testJudgeCarriesCountsAndTimesNeverAParticipant() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(judge(), &tr))
        let s = try XCTUnwrap(r.session)
        XCTAssertEqual(s.phase, .testing)
        XCTAssertEqual(s.done, 7)
        XCTAssertEqual(s.waiting, 4)
        XCTAssertEqual(s.total, 12)
        XCTAssertEqual(s.since, now)
        let json = String(decoding: try JSONEncoder().encode(snap(r)), as: UTF8.self)
        for secret in ["A-9", "سري", "الحفظ", "الشيخ"] { XCTAssertFalse(json.contains(secret)) }
        XCTAssertEqual(MizanWatchText(arabic: true).tested(7, of: 12), "اختبرت 7 من 12")
    }

    func testJudgeSessionStartIsRememberedAcrossReadings() throws {
        var tr = MizanWristTracker()
        _ = make(judge(), at: now, &tr)
        let later = try XCTUnwrap(make(judge(), at: now.addingTimeInterval(120), &tr))
        XCTAssertEqual(later.session?.since, now, "the same session keeps its start")
        let next = try XCTUnwrap(make(judge(done: 8), at: now.addingTimeInterval(240), &tr))
        XCTAssertEqual(next.session?.since, now.addingTimeInterval(240), "a new session starts a new timer")
    }

    func testJudgeHasNoPaceCueAndOnlyOwnTimelineBreakCue() throws {
        var tr = MizanWristTracker()
        _ = make(judge(avg: 1), at: now, &tr)
        let r = try XCTUnwrap(make(judge(avg: 1), at: now.addingTimeInterval(60), &tr))
        let s = snap(r, readAt: now.addingTimeInterval(60))
        // The committee's average (even a tiny one) never reaches the wire, and no cue follows from it.
        let json = String(decoding: try JSONEncoder().encode(s), as: UTF8.self)
        XCTAssertFalse(json.contains("limit"))
        for minutes in [2, 8, 15, 40] { XCTAssertNil(MizanWristHaptics.due(s, now: now.addingTimeInterval(Double(minutes) * 60))) }
        XCTAssertEqual(MizanWristHaptics.nextDue(s, after: now), try XCTUnwrap(MizanWristWire.reading(from: s)?.session?.breakAt), "the only wake-up is the break")
        let a = snap(try XCTUnwrap(make(judge(avg: 1), at: now.addingTimeInterval(120), &tr)))
        let b = snap(try XCTUnwrap(make(judge(avg: 60), at: now.addingTimeInterval(120), &tr)))
        XCTAssertEqual(a.items.map(\.id), b.items.map(\.id))
        XCTAssertEqual(a.items.map(\.end), b.items.map(\.end), "the committee average changes nothing sent")
        // A long run of work: ninety minutes without a gap.
        var t = now
        var last: MizanWristReading?
        for _ in 0..<20 { t = t.addingTimeInterval(5 * 60); last = make(judge(), at: t, &tr) }
        let brk = try XCTUnwrap(last?.session?.breakAt)
        let s2 = snap(try XCTUnwrap(last), readAt: brk)
        XCTAssertNil(MizanWristHaptics.due(s2, now: brk.addingTimeInterval(-10)))
        let cue = try XCTUnwrap(MizanWristHaptics.due(s2, now: brk.addingTimeInterval(10)))
        XCTAssertEqual(cue.kind, .reminder)
        XCTAssertTrue(cue.eventID.hasPrefix("break."))
        XCTAssertNil(MizanWristHaptics.due(s2, now: brk.addingTimeInterval(600)), "a moment long past is not tapped")
    }

    func testJudgeScreenHasNoScoreOrQuestionWords() {
        for arabic in [true, false] {
            let t = MizanWatchText(arabic: arabic)
            let all = [t.tested(7, of: 20), t.waitingLine(4), t.sessionNow, t.between, t.noSession, t.committeePaused, t.shortBreak, t.openSessionOnPhone].joined(separator: " ")
            for bad in ["درجة", "نتيجة", "سؤال", "score", "result", "question", "rank", "ترتيب", "مؤهل", "qualified"] {
                XCTAssertFalse(all.lowercased().contains(bad), bad)
            }
        }
    }

    // MARK: Operations manager

    func testOperationsCountsCommitteesAndCriticalIncident() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(ops(critical: true), &tr))
        let o = try XCTUnwrap(r.operations)
        XCTAssertEqual(o.done, 150)
        XCTAssertEqual(o.total, 270)
        XCTAssertEqual(o.incidents, 2)
        XCTAssertEqual(o.critical.count, 1)
        XCTAssertEqual(o.committees.first?.name, "لجنة 2", "the late one comes first")
        XCTAssertTrue(o.committees[0].late)
        let back = try XCTUnwrap(MizanWristWire.reading(from: snap(r)))
        XCTAssertEqual(back.operations?.committees, o.committees)
        XCTAssertEqual(back.operations?.critical, o.critical)
        let json = String(decoding: try JSONEncoder().encode(snap(r)), as: UTF8.self)
        XCTAssertFalse(json.contains("حريق"), "an incident's title never crosses")
    }

    func testOperationsCallTapOnFreezeAndNewCriticalOnlyOnce() throws {
        var tr = MizanWristTracker()
        let calm = snap(try XCTUnwrap(make(ops(), &tr)))
        let frozen = snap(try XCTUnwrap(make(ops(frozen: true), &tr)))
        let tap = try XCTUnwrap(MizanWristHaptics.onArrival(before: calm, after: frozen, now: now))
        XCTAssertEqual(tap.kind, .call)
        XCTAssertNil(MizanWristHaptics.onArrival(before: frozen, after: frozen, now: now), "already frozen: no new tap")
        XCTAssertNil(MizanWristHaptics.onArrival(before: nil, after: frozen, now: now), "a first look is shown, not tapped")
        let crit = snap(try XCTUnwrap(make(ops(critical: true), &tr)))
        XCTAssertEqual(MizanWristHaptics.onArrival(before: calm, after: crit, now: now)?.kind, .call)
    }

    // MARK: Manager

    func testManagerDayAndBacklog() throws {
        let d = MizanData.decode(#"{"snapshot":{"role":"comp_admin","account":"a","competition":{"id":"c1","status":"live","day":2,"days":5},"admin":{"counts":{"submitted":5,"under_review":3,"tested":9}}}}"#)!
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(d, &tr))
        XCTAssertEqual(r.manager?.backlog, 8)
        XCTAssertEqual(r.manager?.day, 2)
        let f = MizanWristFace.make(MizanWristModel.make(snap(r), now: now), now: now, text: MizanWatchText(arabic: true))
        XCTAssertEqual(f.detail, "اليوم 2 من 5")
        let sealed = MizanData.decode(#"{"snapshot":{"role":"org_admin","account":"a","competition":{"id":"c1","status":"results_published"},"admin":{"counts":{}}}}"#)!
        XCTAssertEqual(try XCTUnwrap(make(sealed, &tr)).manager?.status, "judging_complete", "no word about outcomes")
    }

    func testOtherRolesAreThePlainOpenOnPhoneState() throws {
        for role in ["head_judge", "delegation_manager", "broadcast_operator", "exception_host", "support_agent", "guardian", "stranger"] {
            let d = MizanData.decode(#"{"snapshot":{"role":"\#(role)","account":"x"}}"#)!
            var tr = MizanWristTracker()
            let r = try XCTUnwrap(make(d, &tr))
            XCTAssertEqual(r.role, .phone)
            let m = MizanWristModel.make(snap(r), now: now)
            XCTAssertEqual(m.kind, .openOnPhone)
        }
    }

    // MARK: Required scenarios

    func testFirstRunWithoutASnapshotAndSignedOut() {
        XCTAssertEqual(MizanWristModel.make(nil, now: now).kind, .waiting)
        let out = WatchSnapshot.outgoing(reading: nil, forgotten: true, at: now, zone: zone)
        XCTAssertEqual(MizanWristModel.make(out, now: now).kind, .signedOut)
        XCTAssertNil(WatchSnapshot.outgoing(reading: nil, forgotten: false, at: now, zone: zone))
    }

    func testStaleReadingFromYesterdayShowsNoNumber() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(participant(), &tr))
        let old = snap(r, readAt: now.addingTimeInterval(-26 * 3600))
        let m = MizanWristModel.make(old, now: now)
        XCTAssertEqual(m.kind, .stale)
        let f = MizanWristFace.make(m, now: now, text: MizanWatchText(arabic: true))
        XCTAssertTrue(f.isState)
        XCTAssertEqual(f.big, "")
        XCTAssertEqual(MizanWristRelevance.weight(old, at: now), 0)
        XCTAssertNotNil(m.updatedLine(now: now, text: MizanWatchText(arabic: true)))
        // Half an hour past its window the number is dimmed, then gone.
        let aging = MizanWristModel.make(snap(r, readAt: now.addingTimeInterval(-25 * 60)), now: now)
        XCTAssertEqual(aging.level, .dim)
    }

    func testPhoneFarMeansTheLastReadingKeepsAging() throws {
        var tr = MizanWristTracker()
        let r = try XCTUnwrap(make(participant(), &tr))
        let s = snap(r)
        XCTAssertEqual(MizanWristModel.make(s, now: now.addingTimeInterval(18 * 60)).level, .aging)
        XCTAssertNotNil(MizanWristModel.make(s, now: now.addingTimeInterval(18 * 60)).updatedLine(now: now.addingTimeInterval(18 * 60), text: MizanWatchText(arabic: false)))
    }

    func testSwitchingAccountToAnotherRoleNeverTapsAndNeverMixes() throws {
        var tr = MizanWristTracker()
        let p = snap(try XCTUnwrap(make(participant(status: "in_session"), &tr)))
        let j = snap(try XCTUnwrap(make(judge(), &tr)))
        XCTAssertEqual(MizanWristWire.reading(from: j)?.role, .judge)
        XCTAssertNil(MizanWristHaptics.onArrival(before: p, after: j, now: now))
        XCTAssertNil(MizanWristWire.reading(from: j)?.turn)
        // Another person with the same role: the called state is a first look, but a CALL is still a CALL for a new event.
        var tr2 = MizanWristTracker()
        let other = MizanData.decode(#"{"snapshot":{"role":"participant","account":"u2","competition":{"id":"c1","status":"live"},"participant":{"id":"p2","status":"in_session","committee":{"name":"ل","hall":"ق"}}}}"#)!
        let o = snap(try XCTUnwrap(make(other, &tr2)))
        XCTAssertEqual(MizanWristHaptics.onArrival(before: p, after: o, now: now)?.kind, .call)
        XCTAssertNotEqual(MizanWristWire.reading(from: p)?.event, MizanWristWire.reading(from: o)?.event)
    }

    func testTwoEventsAtOnceGiveOneTapOnlyAndTheStrongerKind() throws {
        var tr = MizanWristTracker()
        let queue = snap(try XCTUnwrap(make(participant(ahead: 5), &tr)))
        let called = snap(try XCTUnwrap(make(participant(status: "in_session"), &tr)))
        let tap = try XCTUnwrap(MizanWristHaptics.onArrival(before: queue, after: called, now: now))
        XCTAssertEqual(tap.kind, .call)
        // Near (a reminder) arriving after a stale call is not a second tap for the same person.
        XCTAssertNil(MizanWristHaptics.onArrival(before: called, after: called, now: now))
        // Ledger: one tap per event id.
        let near = snap(try XCTUnwrap(make(participant(ahead: 2), &tr)))
        let a = MizanWristHaptics.onArrival(before: queue, after: near, now: now)
        XCTAssertEqual(a?.kind, .reminder)
        XCTAssertEqual(a, MizanWristHaptics.onArrival(before: queue, after: near, now: now), "same event id, so the ledger can drop the repeat")
    }

    func testMoreThanSixtyCommitteesKeepsTheBudgetAndCountsTheRest() throws {
        var tr = MizanWristTracker()
        let rows = (0..<100).map { #"{"code":"C\#($0)","name":"لجنة \#($0)","status":"ready","queue":\#($0 % 7)}"# }.joined(separator: ",")
        let d = MizanData.decode(#"{"snapshot":{"role":"ops_manager","account":"o","competition":{"id":"c","status":"live"},"admin":{"counts":{"tested":1},"committees":[\#(rows)]}}}"#)!
        let r = try XCTUnwrap(make(d, &tr))
        XCTAssertEqual(r.operations?.committees.count, MizanWristReading.committeeCap)
        XCTAssertEqual(r.operations?.moreCommittees, 60)
        let s = snap(r)
        XCTAssertLessThanOrEqual(s.items.count, WatchSnapshot.limit)
        let back = try XCTUnwrap(MizanWristWire.reading(from: s))
        XCTAssertEqual(back.operations?.committees.count, MizanWristReading.committeeCap)
        XCTAssertEqual(back.operations?.moreCommittees, 60)
    }

    // MARK: Participant taps

    func testCallTapIsOncePerDayAndOnlyWhenFresh() throws {
        var tr = MizanWristTracker()
        let queue = snap(try XCTUnwrap(make(participant(ahead: 4), &tr)))
        let called = snap(try XCTUnwrap(make(participant(status: "in_session"), &tr)))
        XCTAssertEqual(MizanWristHaptics.onArrival(before: queue, after: called, now: now)?.kind, .call)
        XCTAssertNil(MizanWristHaptics.onArrival(before: queue, after: called, now: now.addingTimeInterval(10 * 60)), "an old call is not tapped")
        let done = snap(try XCTUnwrap(make(participant(status: "tested"), &tr)))
        XCTAssertNil(MizanWristHaptics.onArrival(before: called, after: done, now: now), "after the test: silent")
        XCTAssertEqual(MizanWristHaptics.onArrival(before: queue, after: snap(try XCTUnwrap(make(participant(ahead: 2), &tr))), now: now)?.kind, .reminder)
    }

    func testAlreadyNearDoesNotTapAgainAndNewcomerDoes() throws {
        var tr = MizanWristTracker()
        let two = snap(try XCTUnwrap(make(participant(ahead: 2), &tr)))
        let one = snap(try XCTUnwrap(make(participant(ahead: 1), &tr)))
        XCTAssertNil(MizanWristHaptics.onArrival(before: two, after: one, now: now), "already near: no second reminder")
        XCTAssertNil(MizanWristHaptics.onArrival(before: two, after: two, now: now))
        // A newcomer's first fresh reading that is already time-critical DOES tap (the event id includes the account).
        XCTAssertEqual(MizanWristHaptics.onArrival(before: nil, after: one, now: now)?.kind, .reminder)
        let called = snap(try XCTUnwrap(make(participant(status: "in_session"), &tr)))
        XCTAssertEqual(MizanWristHaptics.onArrival(before: nil, after: called, now: now)?.kind, .call)
        // First looks of the other roles are silent.
        var t2 = MizanWristTracker()
        for d in [judge(), ops(frozen: true, critical: true)] { XCTAssertNil(MizanWristHaptics.onArrival(before: nil, after: snap(try XCTUnwrap(make(d, &t2))), now: now)) }
    }

    // MARK: Fairness: no person, code, mark, result, certificate, incident title or scope text on any wrist

    private let poison = ["ZZNAME", "ZZCODE", "ZZSCORE", "96.37", "ZZCERT", "ZZINCIDENT", "ZZSCOPE", "ZZQUEUE", "ZZPUB", "ZZJUDGE"]

    private func poisoned(_ role: String) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"\(role)","account":"ZZJUDGE-acct","name":"ZZNAME","ar":true,
         "competition":{"id":"c1","name":"ZZPUB","status":"live","start":"2027-03-01T00:00:00Z","day":2,"days":5},
         "participant":{"id":"p1","code":"ZZCODE","name":"ZZNAME","status":"in_queue","category":"ZZSCOPE","committee":{"code":"C1","name":"لجنة","hall":"قاعة"},
           "queue":{"number":9,"ahead":3,"waitMinutes":20,"expectedAt":"2027-03-01T09:30:00Z"},"result":{"score":96.37,"status":"published"},
           "scope":{"from":"ZZSCOPE","to":"ZZSCOPE","text":"ZZSCOPE"}},
         "judge":{"committee":{"code":"ZZCODE","name":"لجنة","hall":"قاعة","completed":7,"averageMinutes":5,"status":"testing","categories":["ZZSCOPE"]},"waiting":4,"inSession":true,
           "queue":[{"code":"ZZQUEUE","category":"ZZSCOPE","queueNumber":1,"status":"in_session","name":"ZZNAME"}]},
         "admin":{"counts":{"approved":100,"tested":50,"submitted":3},
           "committees":[{"id":"x","code":"ZZCODE","name":"لجنة 1","status":"paused","queue":6,"done":3,"judges":2}],
           "participants":[{"id":"p","code":"ZZCODE","name":"ZZNAME","status":"tested","category":"ZZSCOPE","committee":"ZZQUEUE"}],
           "published":[{"code":"ZZCODE","name":"ZZPUB","score":96.37,"category":"ZZSCOPE"}],
           "certificates":[{"number":"ZZCERT","code":"ZZCODE","name":"ZZNAME"}],
           "results":{"total":9,"sealed":1,"published":2,"pending":3},
           "attention":[{"id":"inc-ZZINCIDENT","title":"ZZINCIDENT","kind":"incident","tone":"critical","count":1}]}}}
        """)!
    }

    func testNoPersonCodeMarkResultCertificateIncidentTitleOrScopeInAnyRolesWire() throws {
        for role in ["participant", "judge", "ops_manager", "comp_admin", "org_admin", "head_judge", "delegation_manager", "broadcast_operator", "exception_host", "support_agent", "guardian"] {
            var tr = MizanWristTracker()
            let r = try XCTUnwrap(make(poisoned(role), &tr), role)
            let s = snap(r)
            let json = String(decoding: try JSONEncoder().encode(s), as: UTF8.self)
            XCTAssertFalse(s.items.isEmpty && r.role != .phone, role)
            for p in poison { XCTAssertFalse(json.contains(p), "\(p) reached the wire for \(role)") }
            // The decoded reading (what every screen and face draws from) is clean too.
            let back = String(describing: MizanWristWire.reading(from: s) as Any)
            for p in poison { XCTAssertFalse(back.contains(p), "\(p) reached the screens for \(role)") }
            // And the wrist strings drawn from it.
            let text = MizanWatchText(arabic: true)
            let face = MizanWristFace.make(MizanWristModel.make(s, now: now), now: now, text: text)
            let drawn = [face.big, face.line, face.detail].joined(separator: " ")
            for p in poison { XCTAssertFalse(drawn.contains(p), "\(p) on a face for \(role)") }
        }
        // The incident ids that cross are hashes, never the id text.
        var tr = MizanWristTracker()
        let ops = try XCTUnwrap(make(poisoned("ops_manager"), &tr))
        XCTAssertEqual(ops.operations?.critical.count, 1)
        XCTAssertNotEqual(ops.operations?.critical.first, "inc-ZZINCIDENT")
    }

    // MARK: Wire, handoff, relevance

    func testHandoffRoutesAreSafeAndMapped() {
        XCTAssertEqual(MizanWristWire.handoffType(bundleID: "com.dralfailakawi.mizan"), "com.dralfailakawi.mizan.watch.open")
        for role in [MizanWristRole.participant, .judge, .operations, .manager, .phone] {
            let route = MizanWristWire.route(for: role)
            XCTAssertNotNil(WatchHandoff.route(route), route)
            XCTAssertNotNil(MizanWristWire.destination(forRoute: route))
        }
        XCTAssertNil(MizanWristWire.destination(forRoute: "https://evil"))
    }

    func testSmartStackRisesOnTheDayAndStaysQuietOtherwise() throws {
        var tr = MizanWristTracker()
        let d = participant(status: "approved", comp: "registration_closed", arrival: "09:00–09:20", start: "2027-03-01T06:00:00Z")
        let r = try XCTUnwrap(make(d, &tr))
        let s = snap(r)
        let a = try XCTUnwrap(r.turn?.appointment)
        XCTAssertGreaterThan(MizanWristRelevance.weight(s, at: a.addingTimeInterval(-1800)), 0.7)
        XCTAssertEqual(MizanWristRelevance.weight(snap(try XCTUnwrap(make(participant(status: "tested"), &tr))), at: now), 0)
        XCTAssertFalse(MizanWristRelevance.spans(s, from: a.addingTimeInterval(-3 * 3600)).isEmpty)
        XCTAssertLessThanOrEqual(MizanWristRelevance.timelineDates(s, from: now).count, 60)
    }

    func testEveryWristStringIsFreeOfForbiddenWords() {
        for arabic in [true, false] {
            let t = MizanWatchText(arabic: arabic)
            var all: [String] = [t.appName, t.waiting, t.waitingDetail, t.signedOut, t.stale, t.staleDetail, t.openOnPhone, t.openOnPhoneDetail, t.openPhoneShort, t.openToRefresh,
                                 t.handoff, t.openSession, t.openSessionOnPhone, t.noTurn, t.noTurnShort, t.yourTurn, t.youAreNext, t.nextShort, t.nowShort, t.goInNow, t.tested,
                                 t.ahead(0), t.ahead(3), t.expected("09:30"), t.appointment("09:00"), t.appointmentShort, t.tested(7, of: 20), t.tested(7, of: 0), t.waitingLine(4),
                                 t.sessionNow, t.between, t.noSession, t.committeePaused, t.shortBreak, t.sessionShort, t.testedOf(140, 300), t.committees, t.allQuiet,
                                 t.openIncidents(1), t.openIncidents(3), t.emergencyPause, t.noCommittees, t.lateTag, t.day(2, of: 5), t.backlog(8), t.nothingToReview,
                                 t.faceName, t.faceDescription, t.stackName, t.stackDescription, t.actionTitle]
            all += (0...12).map(t.queueLine)
            all += ["ready", "testing", "paused", "offline"].map(t.committeeStatus)
            all += ["draft", "configured", "registration_open", "registration_closed", "live", "paused", "judging_complete", "completed", "archived"].map(t.competitionStatus)
            let text = all.joined(separator: "\n").lowercased()
            for bad in ["نتيجة", "الترتيب", "مؤهل", "الفائز", "result", "rank", "qualif", "winner", "score", "درجة", "question", "سؤال"] {
                XCTAssertFalse(text.contains(bad), "\(bad) (arabic \(arabic))")
            }
        }
    }
}
