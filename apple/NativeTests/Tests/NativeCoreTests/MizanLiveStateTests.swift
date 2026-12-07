import XCTest
@testable import MizanLogic

/// The Live Activity's reading: only a real, fresh event of the person's own; nothing personal on the Lock Screen.
final class MizanLiveStateTests: XCTestCase {
    private let now = ISO8601DateFormatter().date(from: "2027-03-01T09:00:00Z")!

    private func participant(status: String = "in_queue", competition: String = "live", expectedAt: String = "2027-03-01T09:30:00Z", wait: Int = 20, ar: Bool = true) -> MizanData {
        MizanData.decode("""
        {"snapshot":{"role":"participant","account":"u1","name":"علي","ar":\(ar),
          "competition":{"id":"c1","name":"كأس القرآن","status":"\(competition)"},
          "participant":{"id":"p1","code":"A-101","name":"علي","status":"\(status)","committee":{"code":"C1","name":"اللجنة الأولى","hall":"قاعة 1"},
            "queue":{"number":7,"ahead":3,"waitMinutes":\(wait),"expectedAt":"\(expectedAt)"},"result":{"score":97.5,"status":"published"}}}}
        """)!
    }

    func testQueueCardHasHallCountAndExpectedTurn() throws {
        let s = try XCTUnwrap(MizanLiveState.make(from: participant(), now: now))
        XCTAssertEqual(s.kind, .queue)
        XCTAssertEqual(s.place, "قاعة 1")
        XCTAssertEqual(s.count, 3)
        XCTAssertEqual(s.expected, now.addingTimeInterval(1800))
        XCTAssertEqual(s.timerEnd(at: now), now.addingTimeInterval(1800))
        XCTAssertNil(s.timerEnd(at: now.addingTimeInterval(3600)), "a past estimate has nothing left to count")
        XCTAssertEqual(s.staleDate, now.addingTimeInterval(1200))
    }

    func testPastExpectedTimeFallsBackToTheWaitInMinutesAndNothingIfNone() throws {
        let late = try XCTUnwrap(MizanLiveState.make(from: participant(expectedAt: "2027-03-01T08:00:00Z", wait: 12), now: now))
        XCTAssertEqual(late.expected, now.addingTimeInterval(720))
        let none = try XCTUnwrap(MizanLiveState.make(from: participant(expectedAt: "", wait: 0), now: now))
        XCTAssertNil(none.expected, "no time from the page, no timer: nothing is invented")
    }

    func testInSessionIsATurnUnderway() throws {
        let s = try XCTUnwrap(MizanLiveState.make(from: participant(status: "in_session"), now: now))
        XCTAssertEqual(s.kind, .session)
        XCTAssertNil(s.expected)
        XCTAssertEqual(s.destination, "journey")
    }

    func testEndsWhenTheTurnIsOver() {
        for status in ["tested", "approved", "checked_in", "certified", "appealed", "draft", ""] {
            XCTAssertNil(MizanLiveState.make(from: participant(status: status), now: now), status)
        }
        XCTAssertNil(MizanLiveState.make(from: participant(competition: "paused"), now: now))
        XCTAssertNil(MizanLiveState.make(from: participant(competition: "completed"), now: now))
        XCTAssertNil(MizanLiveState.make(from: participant(competition: "results_published"), now: now))
    }

    func testEnglishFollowsThePage() throws {
        XCTAssertTrue(try XCTUnwrap(MizanLiveState.make(from: participant(ar: false), now: now)).english)
        XCTAssertFalse(try XCTUnwrap(MizanLiveState.make(from: participant(), now: now)).english)
    }

    func testJudgeSessionOnlyWhileCommitteeIsTesting() throws {
        func judge(inSession: Bool, waiting: Int = 4, avg: Int = 6) -> MizanData {
            MizanData.decode("""
            {"snapshot":{"role":"judge","account":"j1","name":"الشيخ","ar":true,"competition":{"name":"م","status":"live"},
             "judge":{"committee":{"code":"C1","name":"اللجنة الأولى","hall":"ق1","completed":11,"averageMinutes":\(avg)},"waiting":\(waiting),"inSession":\(inSession),
                      "queue":[{"code":"A-9","category":"الحفظ","queueNumber":1,"status":"in_session"}]}}}
            """)!
        }
        let s = try XCTUnwrap(MizanLiveState.make(from: judge(inSession: true), now: now))
        XCTAssertEqual(s.kind, .panel)
        XCTAssertEqual(s.place, "اللجنة الأولى")
        XCTAssertEqual(s.count, 4); XCTAssertEqual(s.done, 11)
        XCTAssertEqual(s.expected, now.addingTimeInterval(24 * 60))
        XCTAssertEqual(s.destination, "n.panel")
        XCTAssertNil(MizanLiveState.make(from: judge(inSession: false), now: now))
        XCTAssertNil(try XCTUnwrap(MizanLiveState.make(from: judge(inSession: true, avg: 0), now: now)).expected, "no average, no estimate")
        XCTAssertNil(try XCTUnwrap(MizanLiveState.make(from: judge(inSession: true, waiting: 0), now: now)).expected)
    }

    func testManagersAndEmptyReadingsHaveNoCard() throws {
        let a = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"comp_admin","account":"a","admin":{"total":9,"counts":{"in_queue":3}}}}"#))
        XCTAssertNil(MizanLiveState.make(from: a, now: now))
        XCTAssertNil(MizanLiveState.make(from: MizanData(), now: now))
    }

    func testNothingPersonalIsCarried() throws {
        for data in [participant(), participant(status: "in_session")] {
            let s = try XCTUnwrap(MizanLiveState.make(from: data, now: now))
            let json = String(decoding: try JSONEncoder().encode(s), as: UTF8.self)
            for secret in ["A-101", "علي", "97.5", "score", "\"number\"", "u1", "p1"] { XCTAssertFalse(json.contains(secret), secret) }
            let keys = Set((try JSONSerialization.jsonObject(with: JSONEncoder().encode(s)) as! [String: Any]).keys)
            XCTAssertTrue(keys.isSubset(of: ["kind", "english", "place", "count", "done", "expected", "asOf"]), "nothing outside the known keys")
        }
    }

    func testRoundTrips() throws {
        let s = try XCTUnwrap(MizanLiveState.make(from: participant(), now: now))
        XCTAssertEqual(try JSONDecoder().decode(MizanLiveState.self, from: JSONEncoder().encode(s)), s)
    }
}
