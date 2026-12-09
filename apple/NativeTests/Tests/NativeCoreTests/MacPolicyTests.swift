import XCTest
@testable import MizanLogic

/// The rules of the Mac window's web view (apple/macos/MacPolicy.swift): where the main frame may go, what a pop-up
/// becomes, who may use the microphone, what a downloaded file is called, and what the sidebar lists.
final class MacPolicyTests: XCTestCase {
    private func url(_ s: String) -> URL? { URL(string: s) }

    // MARK: Main-frame allowlist

    func testMainFrameStaysOnTheSiteAndItsAuthHandlerOnly() {
        XCTAssertEqual(MacPolicy.navigation(to: url("https://mizan-quran.web.app/"), isMainFrame: true), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("https://mizan-quran.web.app/demo#a=1"), isMainFrame: true), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("https://mizan-f2ce3.firebaseapp.com/__/auth/handler"), isMainFrame: true), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("about:blank"), isMainFrame: true), .allow)
    }

    func testNoBlanketGoogleOrFirebaseHostsInTheMainFrame() {
        // The old allowlist let the window itself navigate to any *.googleapis.com / *.firebaseapp.com page.
        for s in ["https://storage.googleapis.com/x/y.html", "https://www.googleapis.com/", "https://evil.firebaseapp.com/",
                  "https://everyayah.com/data/", "https://accounts.google.com/o/oauth2/auth", "https://mizan-quran.web.app.evil.example/"] {
            XCTAssertEqual(MacPolicy.navigation(to: url(s), isMainFrame: true), .external, s)
        }
        XCTAssertFalse(MacPolicy.isAppHost(url("https://sub.mizan-quran.web.app/")))
        XCTAssertFalse(MacPolicy.isAppHost(url("http://mizan-quran.web.app/")))
    }

    func testTheAllowlistIsForTheMainFrameOnly() {
        // Frames (the Firebase auth iframe, reCAPTCHA, an embedded document) are the site's CSP's business.
        XCTAssertEqual(MacPolicy.navigation(to: url("https://mizan-f2ce3.firebaseapp.com/__/auth/iframe"), isMainFrame: false), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("https://www.google.com/recaptcha/api2/anchor"), isMainFrame: false), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("blob:https://mizan-quran.web.app/1-2"), isMainFrame: false), .allow)
        XCTAssertEqual(MacPolicy.navigation(to: url("about:srcdoc"), isMainFrame: false), .allow)
    }

    func testPlainHttpNeverLoadsAndOtherSchemesAreHandedOverOrDropped() {
        XCTAssertEqual(MacPolicy.navigation(to: url("http://mizan-quran.web.app/"), isMainFrame: true), .external)
        XCTAssertEqual(MacPolicy.navigation(to: url("http://example.org/x.js"), isMainFrame: false), .cancel)
        XCTAssertEqual(MacPolicy.navigation(to: url("mailto:someone@example.org"), isMainFrame: true), .external)
        XCTAssertEqual(MacPolicy.navigation(to: url("tel:+96500000000"), isMainFrame: true), .external)
        XCTAssertEqual(MacPolicy.navigation(to: url("file:///etc/passwd"), isMainFrame: true), .cancel)
        XCTAssertEqual(MacPolicy.navigation(to: url("javascript:alert(1)"), isMainFrame: true), .cancel)
        XCTAssertEqual(MacPolicy.navigation(to: url("data:text/html,x"), isMainFrame: true), .cancel)
        XCTAssertEqual(MacPolicy.navigation(to: url("mailto:x@example.org"), isMainFrame: false), .cancel)
        XCTAssertEqual(MacPolicy.navigation(to: nil, isMainFrame: true), .cancel)
    }

    // MARK: Pop-ups

    func testPopupsOfTheSiteOpenAsASheetAndOthersInTheBrowser() {
        XCTAssertEqual(MacPolicy.popup(for: nil), .sheet)                       // window.open('') the page then writes into
        XCTAssertEqual(MacPolicy.popup(for: url("about:blank")), .sheet)
        XCTAssertEqual(MacPolicy.popup(for: url("https://mizan-quran.web.app/verify/abc")), .sheet)
        XCTAssertEqual(MacPolicy.popup(for: url("https://mizan-f2ce3.firebaseapp.com/__/auth/handler?x=1")), .sheet)
        XCTAssertEqual(MacPolicy.popup(for: url("blob:https://mizan-quran.web.app/1-2")), .sheet)
        XCTAssertEqual(MacPolicy.popup(for: url("https://qurancomplex.gov.sa/")), .external)
        XCTAssertEqual(MacPolicy.popup(for: url("http://example.org/")), .external)
        XCTAssertEqual(MacPolicy.popup(for: url("mailto:x@example.org")), .external)
        XCTAssertEqual(MacPolicy.popup(for: url("file:///tmp/x")), .cancel)
    }

    func testInsideAPopupOnlyTheSitesOwnHostsLoad() {
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("https://mizan-quran.web.app/print")), .allow)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("https://mizan-f2ce3.firebaseapp.com/__/auth/handler")), .allow)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("about:blank")), .allow)
        // Anyone else's site goes to the default browser, never into a sheet with the app's capabilities.
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("https://login.example-idp.com/saml")), .external)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("https://evil.example.com/")), .external)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("https://mizan-quran.web.app.evil.example/")), .external)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("http://mizan-quran.web.app/")), .external)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("file:///tmp/x")), .cancel)
        XCTAssertEqual(MacPolicy.popupNavigation(to: url("mailto:x@example.org")), .external)
    }

    func testPrintMessagesOnlyFromTheWindowsOwnMainFrame() {
        XCTAssertTrue(MacPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "mizan-quran.web.app"))
        XCTAssertFalse(MacPolicy.acceptsMessage(isMainFrame: false, fromMainView: true, scheme: "https", host: "mizan-quran.web.app"))
        XCTAssertFalse(MacPolicy.acceptsMessage(isMainFrame: true, fromMainView: false, scheme: "https", host: "mizan-quran.web.app"))
        XCTAssertFalse(MacPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "http", host: "mizan-quran.web.app"))
        XCTAssertFalse(MacPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "mizan-f2ce3.firebaseapp.com"))
        XCTAssertFalse(MacPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "evil.example.com"))
    }

    // MARK: Microphone and camera

    func testCaptureIsForTheSitesOwnTopPageOnly() {
        XCTAssertTrue(MacPolicy.allowsCapture(scheme: "https", host: "mizan-quran.web.app", isMainFrame: true))
        XCTAssertTrue(MacPolicy.allowsCapture(scheme: "HTTPS", host: "Mizan-Quran.web.app", isMainFrame: true))
        XCTAssertFalse(MacPolicy.allowsCapture(scheme: "https", host: "mizan-quran.web.app", isMainFrame: false))
        XCTAssertFalse(MacPolicy.allowsCapture(scheme: "http", host: "mizan-quran.web.app", isMainFrame: true))
        XCTAssertFalse(MacPolicy.allowsCapture(scheme: "https", host: "mizan-f2ce3.firebaseapp.com", isMainFrame: true))
        XCTAssertFalse(MacPolicy.allowsCapture(scheme: "https", host: "login.example-idp.com", isMainFrame: true))
    }

    // MARK: Downloads

    func testSafeFilename() {
        XCTAssertEqual(MacPolicy.safeFilename("شهادة-104.pdf"), "شهادة-104.pdf")
        XCTAssertEqual(MacPolicy.safeFilename("../../etc/passwd"), "passwd")
        XCTAssertEqual(MacPolicy.safeFilename("C:\\Users\\x\\results.csv"), "results.csv")
        XCTAssertEqual(MacPolicy.safeFilename(".hidden"), "hidden")
        XCTAssertEqual(MacPolicy.safeFilename("a:b.txt"), "a-b.txt")
        XCTAssertEqual(MacPolicy.safeFilename(""), "mizan-download")
        XCTAssertEqual(MacPolicy.safeFilename("  /  "), "mizan-download")
        XCTAssertEqual(MacPolicy.safeFilename("x\u{0}y\n.pdf"), "xy.pdf")
        let long = MacPolicy.safeFilename(String(repeating: "ن", count: 400) + ".pdf")
        XCTAssertLessThanOrEqual(long.count, 200)
        XCTAssertTrue(long.hasSuffix(".pdf"))
    }

    func testAttachmentHeader() {
        XCTAssertTrue(MacPolicy.isAttachment(contentDisposition: "attachment; filename=\"a.csv\""))
        XCTAssertTrue(MacPolicy.isAttachment(contentDisposition: " Attachment"))
        XCTAssertFalse(MacPolicy.isAttachment(contentDisposition: "inline; filename=\"a.pdf\""))
        XCTAssertFalse(MacPolicy.isAttachment(contentDisposition: nil))
    }

    // MARK: Sidebar

    private let home = ShellNavItem(id: "home", label: "التحكيم", badge: 0, symbol: "hammer")

    func testSignedOutSidebarListsNothing() {
        XCTAssertTrue(MacSidebar.merge(web: [], role: nil, unread: 3).isEmpty)
        XCTAssertTrue(MacSidebar.merge(web: [], role: "judge", unread: 3).isEmpty)
    }

    func testSidebarIsThePagesDestinationsPlusTheRolesOwnScreens() {
        // Before the page has said who is signed in: only what the page published.
        XCTAssertEqual(MacSidebar.merge(web: [home], role: nil, unread: 0).map(\.id), ["home"])
        let judge = MacSidebar.merge(web: [home], role: "judge", unread: 4)
        XCTAssertEqual(judge.map(\.id), ["home", "n.panel", "n.alerts", "n.search"])
        XCTAssertEqual(judge.first { $0.id == "n.alerts" }?.badge, 4)
        XCTAssertEqual(judge.first { $0.id == "n.panel" }?.group, "التحكيم")
        // A participant never gets a manager's screens.
        let participant = MacSidebar.merge(web: [ShellNavItem(id: "journey", label: "دورك", badge: 0), ShellNavItem(id: "record", label: "سجلّك", badge: 0)],
                                           role: "participant", unread: 0)
        XCTAssertEqual(participant.map(\.id), ["journey", "record", "n.alerts", "n.search"])
        let org = MacSidebar.merge(web: [home], role: "org_admin", unread: 0).map(\.id)
        XCTAssertEqual(org, ["home", "n.overview", "n.participants", "n.results", "n.competitions", "n.alerts", "n.search"])
        // Every row the Mac lists for a role resolves to a screen that role owns (or is the page's own).
        for role in ["participant", "judge", "head_judge", "comp_admin", "org_admin", "ops_manager", "super_admin", "guardian"] {
            for item in MacSidebar.merge(web: [home], role: role, unread: 0) where item.id.hasPrefix("n.") {
                XCTAssertNotNil(MizanScreen.screen(for: item.id, role: role), "\(role) \(item.id)")
            }
        }
    }

    func testPageDestinationWithTheSameIdIsNotDuplicated() {
        let web = [home, ShellNavItem(id: "n.alerts", label: "تنبيهات الصفحة", badge: 1)]
        let merged = MacSidebar.merge(web: web, role: "judge", unread: 9)
        XCTAssertEqual(merged.filter { $0.id == "n.alerts" }.count, 1)
        XCTAssertEqual(merged.first { $0.id == "n.alerts" }?.label, "تنبيهات الصفحة")
    }

    func testDockParsingDropsRowsWithoutAnId() {
        let dock: [[String: Any]] = [["id": "overview", "label": "نظرة عامة", "badge": 2, "symbol": "square.grid.2x2", "group": "المسابقة"],
                                     ["label": "بلا معرّف"], ["id": ""], ["id": "results"], ["id": "overview", "label": "مكرّر"]]
        let items = MacSidebar.items(fromDock: dock)
        XCTAssertEqual(items.map(\.id), ["overview", "results"])
        XCTAssertEqual(items[0].badge, 2)
        XCTAssertEqual(items[0].group, "المسابقة")
        XCTAssertEqual(items[1].label, "results")
        XCTAssertEqual(items[1].symbol, "square.grid.2x2")
        XCTAssertTrue(MacSidebar.items(fromDock: nil).isEmpty)
        XCTAssertTrue(MacSidebar.items(fromDock: "nonsense").isEmpty)
    }

    func testGroupingKeepsThePagesOrder() {
        let list = [ShellNavItem(id: "a", label: "a", badge: 0, group: "x"), ShellNavItem(id: "b", label: "b", badge: 0, group: "y"),
                    ShellNavItem(id: "c", label: "c", badge: 0, group: "x")]
        let groups = MacSidebar.grouped(list)
        XCTAssertEqual(groups.map(\.title), ["x", "y"])
        XCTAssertEqual(groups[0].items.map(\.id), ["a", "c"])
    }

    func testRestoreOnlyASectionThatStillExists() {
        let list = MacSidebar.merge(web: [home], role: "judge", unread: 0)
        XCTAssertEqual(MacSidebar.restorable("n.panel", among: list), "n.panel")
        XCTAssertNil(MacSidebar.restorable("n.participants", among: list))   // another role's screen from the last session
        XCTAssertNil(MacSidebar.restorable(MacSidebar.accountID, among: list))
        XCTAssertNil(MacSidebar.restorable(nil, among: list))
        XCTAssertNil(MacSidebar.restorable("home", among: []))
    }

    func testShortcutsAreCommandOneToNine() {
        let list = (1...12).map { ShellNavItem(id: "d\($0)", label: "d\($0)", badge: 0) }
        let keys = MacSidebar.shortcuts(list)
        XCTAssertEqual(keys.count, 9)
        XCTAssertEqual(keys.first?.key, "1")
        XCTAssertEqual(keys.last?.key, "9")
        XCTAssertEqual(keys.last?.item.id, "d9")
    }
}
