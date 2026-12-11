import XCTest
@testable import NativeKit
@testable import MizanLogic

final class MizanLogicTests: XCTestCase {

    /// The Duo rail shows only on positive evidence that the tabs run down the side.
    func testTabsSideNeedsPositiveEvidence() {
        XCTAssertTrue(TabsSide.onSide(visible: true, inWindow: true, width: 80, height: 620))
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 390, height: 83), "bottom bar")
        XCTAssertFalse(TabsSide.onSide(visible: false, inWindow: true, width: 80, height: 620), "hidden bar")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: false, width: 80, height: 620), "bar not in a window")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 0, height: 0), "not laid out yet")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 0, height: 620), "zero width")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 90, height: 90), "square: no evidence")
    }

    /// Rail shown: the page sits below the bar and is told so; rail hidden: nothing changes.
    func testDuoRailInsetsThePageAndMarksIt() {
        XCTAssertFalse(TabsSide.ignoresTop(requested: true, railShown: true), "never under the bar")
        XCTAssertTrue(TabsSide.ignoresTop(requested: true, railShown: false), "hidden bar: unchanged")
        XCTAssertFalse(TabsSide.ignoresTop(requested: false, railShown: false))
        XCTAssertEqual(TabsSide.railScript(true), "document.documentElement.setAttribute('data-duo-rail','1')")
        XCTAssertEqual(TabsSide.railScript(false), "document.documentElement.removeAttribute('data-duo-rail')")
    }

    /// One search per screen: the header's copy hides only while a native search button is on screen.
    func testNativeSearchHidesTheHeaderCopyOnlyWhileShown() {
        XCTAssertTrue(TabsSide.nativeSearch(canSearch: true, railShown: true, sidebarShown: false), "Duo closed rail capsule")
        XCTAssertTrue(TabsSide.nativeSearch(canSearch: true, railShown: false, sidebarShown: true), "split sidebar / Mac toolbar")
        XCTAssertFalse(TabsSide.nativeSearch(canSearch: true, railShown: false, sidebarShown: false), "plain iPhone: header keeps it")
        XCTAssertFalse(TabsSide.nativeSearch(canSearch: false, railShown: true, sidebarShown: true), "no native search: header keeps it")
        XCTAssertEqual(TabsSide.nativeSearchScript(true), "document.documentElement.setAttribute('data-native-search','1')")
        XCTAssertEqual(TabsSide.nativeSearchScript(false), "document.documentElement.removeAttribute('data-native-search')")
    }

    /// `data-duo-rail` has one owner: bar shown + web view in a top-level web tab + signed in, nothing less.
    func testDuoRailAttributeHasOneRule() {
        XCTAssertTrue(TabsSide.railAttribute(barShown: true, webInRailedTab: true, signedIn: true))
        XCTAssertFalse(TabsSide.railAttribute(barShown: false, webInRailedTab: true, signedIn: true), "bar hidden")
        XCTAssertFalse(TabsSide.railAttribute(barShown: true, webInRailedTab: false, signedIn: true), "«المزيد», split, bare or a native screen")
        XCTAssertFalse(TabsSide.railAttribute(barShown: true, webInRailedTab: true, signedIn: false), "signed out")
    }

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
        XCTAssertNil(MizanScreen.screen(for: "journey", role: "participant"), "web-first: the page is the screen")
        XCTAssertNil(MizanScreen.screen(for: "record", role: "participant"))
        XCTAssertNil(MizanScreen.screen(for: "journey", role: "judge"))
        XCTAssertNil(MizanScreen.screen(for: "participants", role: "participant"))
        // The manager's work surfaces are the page itself (approve, bulk, export; seal, publish, ties, certificates).
        XCTAssertNil(MizanScreen.screen(for: "participants", role: "comp_admin"))
        XCTAssertNil(MizanScreen.screen(for: "results", role: "comp_admin"))
        XCTAssertNil(MizanScreen.screen(for: "overview", role: "comp_admin"), "web-first: the manager's overview is the page")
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
        XCTAssertEqual(MizanNativeActions.allowed, Set(["markNotificationRead", "markAllNotificationsRead", "archiveNotification",
                                                         "openNotificationReply", "openNotificationCompose", "selectCompetition"]))
        for a in MizanNativeActions.allowed {
            for word in ["score", "result", "seal", "publish", "draw", "question", "approve", "checkIn"] { XCTAssertFalse(a.localizedCaseInsensitiveContains(word), a) }
        }
    }

    func testCompetitionJourneyStepFollowsThePage() {
        XCTAssertEqual(["draft", "registration_open", "registration_closed", "live", "results_sealed", "results_published", "archived", "??"].map(MizanText.competitionStep),
                       [0, 1, 2, 3, 4, 5, 6, 0])
        XCTAssertEqual(MizanText.competitionSteps.count, 6)
    }

    func testWebHandoffPicksAPageDestinationTheRoleSeesAsThePage() {
        // Web-first (Dec 9 2026): journey, record and overview are the web pages themselves, so they are valid hand-offs.
        XCTAssertEqual(MizanScreen.webHandoff(destinations: ["journey", "prepare", "record", "n.alerts"], role: "participant"), "journey")
        XCTAssertNil(MizanScreen.webHandoff(destinations: ["n.alerts", "__more"], role: "participant"), "no page underneath: no hand-off")
        XCTAssertEqual(MizanScreen.webHandoff(destinations: ["overview", "engine", "participants"], role: "comp_admin"), "overview")
        XCTAssertEqual(MizanScreen.webHandoff(destinations: ["home", "n.panel"], role: "judge"), "home")
    }

    func testParticipantJourneyExtrasDecode() throws {
        let d = try XCTUnwrap(MizanData.decode(#"""
        {"snapshot":{"role":"participant","account":"u","participant":{"code":"A-1","status":"in_queue","stage":3,
          "queue":{"number":3,"ticket":7,"size":5,"ahead":2,"waitMinutes":9,"expectedAt":""},
          "transfer":{"from":"C2","to":"C1","waitedMinutes":12,"equity":true,"wouldBe":9,"fair":3,"reason":"عطل"},
          "scope":{"text":"الأجزاء ١–٥","juz":5,"ayat":600,"blocked":false},
          "passport":[{"competition":"الكأس","year":"2026","category":"الحفظ","verified":true}],
          "selfCheckIn":true,"appeals":true,
          "result":{"score":91.5,"status":"published","category":"الحفظ","sealed":true,"rank":2,"standing":{"percentage":91.5,"text":"ضمن المنافسة","threshold":80}}}}}
        """#))
        let p = try XCTUnwrap(d.snapshot?.participant)
        XCTAssertEqual(p.queue?.ticketNumber, 7)
        XCTAssertEqual(p.queue?.size, 5)
        XCTAssertEqual(p.transfer?.fair, 3)
        XCTAssertEqual(p.scope?.ayat, 600)
        XCTAssertEqual(p.passport.first?.verified, true)
        XCTAssertEqual(p.result?.rank, 2)
        XCTAssertEqual(p.result?.standing?.threshold, 80)
        XCTAssertTrue(p.selfCheckIn && p.appeals)
        XCTAssertFalse(p.finished)
        // A page a version behind: every new field is optional.
        let old = try XCTUnwrap(MizanData.decode(#"{"snapshot":{"role":"participant","participant":{"code":"A-1","status":"tested","queue":{"number":4},"result":{"score":80}}}}"#))
        XCTAssertEqual(old.snapshot?.participant?.queue?.ticketNumber, 4)
        XCTAssertNil(old.snapshot?.participant?.result?.rank)
        XCTAssertNil(old.snapshot?.participant?.result?.standing)
        XCTAssertEqual(old.snapshot?.participant?.pass, "")
        XCTAssertTrue(old.snapshot?.participant?.finished ?? false)
    }

    func testOverviewAttentionOrderAndAlertsBoxes() throws {
        let d = try XCTUnwrap(MizanData.decode(#"""
        {"snapshot":{"role":"comp_admin","admin":{"attention":[{"id":"a","title":"إعداد","kind":"setup","tone":"info"},{"id":"b","title":"عطل","kind":"incident","tone":"warning","count":3},{"id":"c","title":"مراجعة","kind":"review","tone":"critical"}],
          "seal":{"approvals":1,"required":2},"registrationLink":"https://mizan-quran.web.app/#register?comp=c1",
          "setup":[{"id":"identity","title":"الهوية","note":"","done":true},{"id":"open","title":"فتح التسجيل","note":"","done":false}],
          "certificates":[{"number":"MZ-0001","code":"A-102","name":"عمر"}]}},
         "notifications":{"canCompose":true,"rows":[{"id":"1","title":"أ","category":"admin","read":false,"replyable":true},{"id":"2","title":"ب","category":"system","read":true},{"id":"3","title":"موعد","category":"admin","read":true}]}}
        """#))
        let a = try XCTUnwrap(d.snapshot?.admin)
        XCTAssertEqual(a.attentionSorted.map(\.id), ["c", "b", "a"])
        XCTAssertEqual(a.seal.required, 2)
        XCTAssertEqual(a.setup.filter(\.done).count, 1)
        let n = try XCTUnwrap(d.notifications)
        XCTAssertTrue(n.canCompose)
        XCTAssertEqual(n.boxes().map(\.id), ["admin", "system"])
        XCTAssertEqual(n.boxes().first?.unread, 1)
        XCTAssertEqual(n.filtered("admin", query: "").map(\.id), ["1", "3"])
        XCTAssertEqual(n.filtered("unread", query: "").map(\.id), ["1"])
        XCTAssertEqual(n.filtered("all", query: "موعد").map(\.id), ["3"])
        XCTAssertEqual(MizanSearch.hits("MZ-0001", data: d).first?.id, "cert:MZ-0001")
        XCTAssertEqual(MizanSearch.hits("MZ-0001", data: d).first?.screen, .adminResults)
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
