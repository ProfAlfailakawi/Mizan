import XCTest
@testable import MizanLogic

/// «دوري الآن؟», the destinations offered to Shortcuts, and the Live Activity push registration: what they may say and hand over.
final class MizanIntentsLogicTests: XCTestCase {
    private func briefing(role: String = "participant", turn: String? = "in_queue") -> MizanBriefing {
        MizanBriefing(account: "u1", role: role, updatedAt: Date(timeIntervalSince1970: 1_800_000_000), headline: "قبلك 3 في الطابور",
                      detail: "انتظار تقريبي 24 دقيقة · قاعة 1", primary: 1, primaryLabel: "تنبيه جديد", secondary: 3, secondaryLabel: "قبلك",
                      destination: "journey", turn: turn)
    }

    func testQueueSummaryCarriesCountHallAndAgeOnly() {
        let s = MizanTurnSummary.make(from: briefing())
        XCTAssertEqual(s.state, .queue)
        XCTAssertEqual(s.ahead, 3)
        XCTAssertEqual(s.headline, "قبلك 3 في الطابور")
        XCTAssertEqual(s.asOf, Date(timeIntervalSince1970: 1_800_000_000))
        XCTAssertEqual(s.destination, "journey")
    }

    func testSessionAndOtherStatuses() {
        XCTAssertEqual(MizanTurnSummary.make(from: briefing(turn: "in_session")).state, .session)
        XCTAssertEqual(MizanTurnSummary.make(from: briefing(turn: "in_session")).headline, "دورك الآن")
        let other = MizanTurnSummary.make(from: briefing(turn: "approved"))
        XCTAssertEqual(other.state, .other); XCTAssertNil(other.ahead)
        // A reading saved by an older build (no turn) is never shown as a queue.
        XCTAssertEqual(MizanTurnSummary.make(from: briefing(turn: nil)).state, .other)
    }

    func testOtherRolesSeeNothingOfTheirOwnData() {
        for role in ["judge", "head_judge", "comp_admin", "org_admin"] {
            var b = briefing(role: role, turn: nil); b.headline = "اللجنة الأولى"; b.detail = "قاعة 1"; b.secondary = 9
            let s = MizanTurnSummary.make(from: b)
            XCTAssertEqual(s.state, .notParticipant)
            XCTAssertNil(s.ahead); XCTAssertNil(s.asOf)
            XCTAssertFalse(s.headline.contains("اللجنة") || s.detail.contains("قاعة"), "no judge-only data in «دوري الآن؟»")
        }
        XCTAssertEqual(MizanTurnSummary.make(from: nil).state, .unknown)
    }

    func testBriefingWithoutTurnStillDecodes() throws {
        let old = #"{"account":"u1","role":"participant","updatedAt":1800000000,"headline":"h","detail":"","primary":0,"primaryLabel":"","secondary":0,"secondaryLabel":"","destination":"journey"}"#
        let d = JSONDecoder(); d.dateDecodingStrategy = .secondsSince1970
        XCTAssertNil(try d.decode(MizanBriefing.self, from: Data(old.utf8)).turn)
    }

    func testDestinationStoreRoundTripSearchAndSignOut() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "mizan.tests.destinations"))
        defaults.removePersistentDomain(forName: "mizan.tests.destinations")
        let list = [MizanDestination(id: "journey", label: "رحلتي", symbol: "figure.walk"),
                    MizanDestination(id: "n.alerts", label: "التنبيهات", symbol: "bell")]
        MizanDestinationStore.save(list, in: defaults)
        XCTAssertEqual(MizanDestinationStore.load(from: defaults), list)
        XCTAssertEqual(MizanDestinationStore.matching("تنبيه", in: list).map(\.id), ["n.alerts"])
        XCTAssertEqual(MizanDestinationStore.matching("  ", in: list).count, 2)
        MizanDestinationStore.save([], in: defaults)
        XCTAssertTrue(MizanDestinationStore.load(from: defaults).isEmpty, "signing out leaves nothing for Shortcuts")
    }

    func testLiveRegistrationHandsOverOnlyFourFields() throws {
        XCTAssertEqual(MizanLivePushToken.hex(Data([0x0a, 0xff, 0x00])), "0aff00")
        let owner = MizanLivePushToken.Owner(role: "participant", participantID: "p1", competitionID: "c1", deviceID: "d1")
        let r = try XCTUnwrap(MizanLivePushToken.registration(activityID: "A-1", token: "0102", claim: nil, owner: owner, english: false))
        XCTAssertEqual(r, ["activityId": "A-1", "token": "0102", "participantId": "p1", "competitionId": "c1", "deviceId": "d1", "language": "ar", "v": "2"])
        let judge = MizanLivePushToken.Owner(role: "head_judge", competitionID: "c1")
        XCTAssertEqual(MizanLivePushToken.registration(activityID: "A-1", token: "01", claim: nil, owner: judge, english: true)?["role"], "judge")
        XCTAssertEqual(MizanLivePushToken.registration(activityID: "A-1", token: "01", claim: "k", owner: nil, english: false), ["activityId": "A-1", "token": "01", "claim": "k", "language": "ar"])
        XCTAssertNil(MizanLivePushToken.registration(activityID: "A-1", token: "01", claim: nil, owner: MizanLivePushToken.Owner(role: "participant", participantID: " "), english: true))
        XCTAssertNil(MizanLivePushToken.registration(activityID: "A-1", token: "", claim: nil, owner: owner, english: true))
        XCTAssertEqual(MizanLivePushToken.startRegistration(token: "01", owner: owner, os: 18)?["os"], "18")
        XCTAssertNil(MizanLivePushToken.startRegistration(token: "01", owner: judge, os: 18))
    }

    /// The server's push must decode as the app's own state (ActivityKit uses the default JSONDecoder: dates since 2001).
    func testServerContentStateDecodes() throws {
        let json = #"{"kind":"queue","english":false,"place":"القاعة 2","count":2,"done":0,"expected":786700000,"asOf":786698440}"#
        let s = try JSONDecoder().decode(MizanLiveState.self, from: Data(json.utf8))
        XCTAssertEqual(s.kind, .queue); XCTAssertEqual(s.count, 2)
        XCTAssertEqual(s.expected, Date(timeIntervalSinceReferenceDate: 786_700_000))
        let ended = #"{"kind":"session","english":true,"place":"","count":0,"done":0,"asOf":786698440}"#
        XCTAssertNil(try JSONDecoder().decode(MizanLiveState.self, from: Data(ended.utf8)).expected)
    }
}
