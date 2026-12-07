import XCTest
@testable import NativeKit
@testable import MizanLogic

final class MizanLogicTests: XCTestCase {
    private let full = """
    {"snapshot":{"v":1,"role":"participant","account":"u1","name":"علي","ar":true,
      "competition":{"id":"c1","name":"كأس القرآن","edition":"2027","status":"live","start":"2027-03-01","end":"2027-03-03","venue":"القاعة","registered":3,"approved":2,"attended":1,"day":1,"days":3},
      "competitions":[],
      "participant":{"id":"p1","code":"A-101","name":"علي","status":"in_queue","stage":3,"category":"الحفظ","riwaya":"حفص","country":"الكويت","arrivalSlot":"09:00","checkedInAt":"",
        "committee":{"code":"C1","name":"اللجنة الأولى","hall":"قاعة 1","status":"testing"},
        "queue":{"number":2,"ahead":1,"waitMinutes":8,"expectedAt":"2027-03-01T10:00:00.000Z"},"resultHeld":true}},
     "notifications":{"unread":1,"rows":[{"id":"n1","title":"تنبيه","body":"نص","category":"admin","priority":"urgent","createdAt":"2027-03-01T08:00:00Z","sender":"الإدارة","read":false,"context":""}]}}
    """

    func testDecodesFullReading() throws {
        let d = try XCTUnwrap(MizanData.decode(full))
        XCTAssertEqual(d.snapshot?.participant?.code, "A-101")
        XCTAssertEqual(d.snapshot?.participant?.queue?.ahead, 1)
        XCTAssertEqual(d.snapshot?.participant?.committee?.hall, "قاعة 1")
        XCTAssertTrue(d.snapshot?.participant?.resultHeld ?? false)
        XCTAssertNil(d.snapshot?.participant?.result)
        XCTAssertEqual(d.notifications?.unread, 1)
        XCTAssertEqual(d.notifications?.rows.first?.priority, "urgent")
    }

    func testToleratesMissingAndUnknownFields() throws {
        // A page one version behind (fields missing) or ahead (fields unknown) never breaks a screen.
        let d = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"judge","account":"j","future":{"x":1},"judge":{"queue":[{"code":"A-1"}]}},"extra":1}"#))
        XCTAssertEqual(d.snapshot?.role, "judge")
        XCTAssertEqual(d.snapshot?.judge?.queue.first?.code, "A-1")
        XCTAssertEqual(d.snapshot?.judge?.queue.first?.category, "")
        XCTAssertEqual(d.snapshot?.judge?.waiting, 0)
    }

    func testBadJSONIsNothingNotACrash() {
        XCTAssertNil(MizanData.decode("not json"))
        XCTAssertNil(MizanData.decode(""))
        XCTAssertNil(MizanData.decode("null"))
        XCTAssertNil(MizanData.decode(#"{"snapshot":"oops"}"#)?.snapshot)
        XCTAssertNil(MizanData.decode(#"{"snapshot":{"participant":[1,2]}}"#)?.snapshot?.participant)
    }

    func testRoundTripsThroughTheOfflineCache() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("mizan-cache-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = KitStore(namespace: "mizan-test", directory: dir)
        let d = try XCTUnwrap(MizanData.decode(full))
        store.identity = "u1"
        store.save(d, key: "data")
        XCTAssertEqual(store.load(MizanData.self, key: "data")?.value, d)
        // Another person never reads u1's reading; erasing leaves nothing.
        store.identity = "u2"
        XCTAssertNil(store.load(MizanData.self, key: "data"))
        store.identity = "u1"
        store.erase()
        XCTAssertNil(store.load(MizanData.self, key: "data"))
    }

    func testScreensBelongToTheirRoleOnly() {
        XCTAssertEqual(MizanScreen.screen(for: "journey", role: "participant"), .participantJourney)
        XCTAssertNil(MizanScreen.screen(for: "journey", role: "judge"))
        XCTAssertNil(MizanScreen.screen(for: "participants", role: "participant"))
        XCTAssertEqual(MizanScreen.screen(for: "participants", role: "comp_admin"), .adminParticipants)
        XCTAssertNil(MizanScreen.screen(for: "judging", role: "comp_admin"), "panels and judges stay in the page")
        XCTAssertNil(MizanScreen.screen(for: "home", role: "judge"), "live judging stays in the page")
        XCTAssertEqual(MizanScreen.screen(for: "n.panel", role: "head_judge"), .judgePanel)
        XCTAssertNil(MizanScreen.screen(for: "n.panel", role: "participant"))
        XCTAssertNil(MizanScreen.screen(for: "n.competitions", role: "participant"))
        XCTAssertEqual(MizanScreen.screen(for: "n.alerts", role: "guardian"), .alerts)
        XCTAssertNil(MizanScreen.screen(for: "journey", role: nil))
        XCTAssertNil(MizanScreen.screen(for: "journey", role: ""))
    }

    func testExtrasPerRole() {
        XCTAssertEqual(MizanScreen.extras(for: "participant"), [.alerts, .search])
        XCTAssertEqual(MizanScreen.extras(for: "judge"), [.judgePanel, .alerts, .search])
        XCTAssertEqual(MizanScreen.extras(for: "comp_admin"), [.competitions, .alerts, .search])
        XCTAssertEqual(MizanScreen.extras(for: nil), [])
        // The roles without the manager's own page sections get the same read-only sections from the shell.
        XCTAssertEqual(MizanScreen.extras(for: "org_admin"), [.orgOverview, .orgParticipants, .orgResults, .competitions, .alerts, .search])
        XCTAssertEqual(MizanScreen.extras(for: "ops_manager"), [.orgOverview, .orgParticipants, .orgResults, .competitions, .alerts, .search])
        XCTAssertEqual(MizanScreen.extras(for: "super_admin"), [.orgOverview, .competitions, .alerts, .search])
        XCTAssertEqual(MizanScreen.screen(for: "n.participants", role: "org_admin"), .orgParticipants)
        XCTAssertNil(MizanScreen.screen(for: "n.participants", role: "super_admin"), "the name list is only where the web shows it")
        XCTAssertNil(MizanScreen.screen(for: "n.overview", role: "judge"))
        XCTAssertNil(MizanScreen.screen(for: "n.results", role: "participant"))
        XCTAssertEqual(MizanScreen.overview(for: "comp_admin"), .adminOverview)
        XCTAssertEqual(MizanScreen.overview(for: "ops_manager"), .orgOverview)
    }

    func testNoScreenAndNoLinkCanReachAScoringOrDrawPath() {
        // The native layer exposes no destination that records or changes a score, a result or a draw.
        let ids = MizanScreen.allCases.map(\.destination)
        for id in ids { XCTAssertFalse(id.contains("score") || id.contains("draw") || id.contains("seal") || id.contains("publish"), id) }
        XCTAssertEqual(MizanNativeActions.allowed, Set(["markNotificationRead", "markAllNotificationsRead"]))
    }

    func testBriefingForParticipantCarriesNoResult() throws {
        let d = try XCTUnwrap(MizanData.decode(full))
        let b = try XCTUnwrap(MizanBriefing.make(from: d))
        XCTAssertEqual(b.destination, "journey")
        XCTAssertEqual(b.headline, "قبلك 1 في الطابور")
        XCTAssertEqual(b.primary, 1)
        let json = String(decoding: try JSONEncoder().encode(b), as: UTF8.self)
        XCTAssertFalse(json.contains("score"))
        XCTAssertFalse(json.contains("@"))
        XCTAssertFalse(json.contains("A-101"), "the access code never reaches the lock screen")
        XCTAssertFalse(json.contains("علي"), "the name never reaches the lock screen")
        XCTAssertFalse(json.contains("\"name\""))
    }

    func testBriefingForJudgeAndAdmin() throws {
        let j = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"judge","account":"j","competition":{"name":"م"},"judge":{"committee":{"name":"اللجنة 1","hall":"ق1"},"waiting":4,"queue":[]}}}"#))
        let bj = try XCTUnwrap(MizanBriefing.make(from: j))
        XCTAssertEqual(bj.destination, "n.panel"); XCTAssertEqual(bj.secondary, 4)
        let a = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"comp_admin","account":"a","admin":{"total":9,"counts":{"in_queue":3}}}}"#))
        let ba = try XCTUnwrap(MizanBriefing.make(from: a))
        XCTAssertEqual(ba.destination, "overview"); XCTAssertEqual(ba.secondary, 3); XCTAssertEqual(ba.detail, "9 مشارك")
        XCTAssertNil(MizanBriefing.make(from: MizanData()), "no account, no reading")
    }

    func testLinks() {
        XCTAssertEqual(MizanLink.destination(from: URL(string: "mizan://open/n.alerts")!), "n.alerts")
        XCTAssertEqual(MizanLink.destination(from: URL(string: "mizan://open/journey")!), "journey")
        XCTAssertNil(MizanLink.destination(from: URL(string: "mizan://other/journey")!))
        XCTAssertNil(MizanLink.destination(from: URL(string: "https://example.com/open/journey")!))
        XCTAssertNil(MizanLink.destination(from: URL(string: "mizan://open/")!))
        XCTAssertEqual(MizanLink.allowed("journey", among: ["journey", "record"]), "journey")
        XCTAssertNil(MizanLink.allowed("results", among: ["journey"]), "a link can never name anything the role does not have")
    }

    func testSearchFoldsArabicAndRespectsRole() throws {
        let d = try XCTUnwrap(MizanData.decode("""
        {"snapshot":{"role":"comp_admin","account":"a",
          "competitions":[{"id":"c1","name":"كأس القرآن","status":"live"}],
          "admin":{"participants":[{"id":"p1","code":"A-101","name":"أحمد إبراهيم","status":"approved","category":"الحفظ"}],"committees":[{"id":"m1","code":"C1","name":"اللجنة الأولى","hall":"قاعة ١"}]}},
         "notifications":{"rows":[{"id":"n1","title":"موعد الاختبار"}]}}
        """))
        XCTAssertEqual(MizanSearch.hits("احمد", data: d).first?.id, "p:p1", "alef variants fold together")
        XCTAssertEqual(MizanSearch.hits("a-101", data: d).first?.id, "p:p1")
        XCTAssertEqual(MizanSearch.hits("اللجنه", data: d).first?.id, "c:m1", "taa marbuta folds to haa")
        XCTAssertEqual(MizanSearch.hits("القران", data: d).first?.id, "k:c1")
        XCTAssertEqual(MizanSearch.hits("موعد", data: d).first?.id, "n:n1")
        XCTAssertTrue(MizanSearch.hits("  ", data: d).isEmpty)
        // A participant account has no roster to search.
        let p = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"participant","account":"x","admin":{"participants":[{"id":"p1","name":"سرّي"}]}}}"#))
        XCTAssertTrue(MizanSearch.hits("سري", data: p).isEmpty)
    }

    func testWording() {
        XCTAssertEqual(MizanText.participantStatus("in_queue"), "بالانتظار")
        XCTAssertEqual(MizanText.participantStatus("weird"), "weird")
        XCTAssertEqual(MizanText.participantStatus(""), "—")
        XCTAssertEqual(MizanText.competitionStatus("results_sealed"), "النتائج مختومة")
        XCTAssertEqual(MizanText.score(97.4), "97.4")
        XCTAssertEqual(MizanText.score(100), "100")
        XCTAssertEqual(MizanText.score(96.505), "96.51")
        XCTAssertNotNil(MizanText.parse("2027-03-01"))
        XCTAssertNotNil(MizanText.parse("2027-03-01T10:00:00.000Z"))
        XCTAssertNotNil(MizanText.parse("2027-03-01T10:00:00Z"))
        XCTAssertNil(MizanText.parse("غير تاريخ"))
        XCTAssertEqual(MizanText.shortDate("غير تاريخ"), "غير تاريخ")
        XCTAssertEqual(MizanText.shortDate(""), "—")
    }
}
