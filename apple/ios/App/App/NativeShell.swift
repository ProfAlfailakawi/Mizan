import SwiftUI
import UIKit
import WebKit
import TipKit
import CoreSpotlight
import UniformTypeIdentifiers
import Combine

// MARK: - Native shell (SwiftUI) around ميزان's web screens (generated from shellkit)
//
// The app keeps ONE Capacitor web view (MainViewController): passkeys, print,
// downloads, links and the Duo geometry bridge all live on it and keep working
// unchanged. The SwiftUI shell only adds native chrome for a signed-in account:
//   · compact width (iPhone, Duo closed): TabView with the system tab bar;
//   · regular width (iPad, Mac, Duo open):  NavigationSplitView with a sidebar.
// The single web view moves into whichever container is on screen.
//
// The shell never decides what a person may open. It reads the destinations the
// web app itself publishes for the signed-in account (src/native/nativeNav.ts:
// every role has at least its home; sections where the screen has them) and, when
// one is chosen, presses that same web control. Roles, routes and rules stay in
// the web app and the server. Signed out, public share links, hall displays (a
// venue surface opened over a page, #board) and the broadcast role stay bare.

struct ShellNavItem: Identifiable, Hashable {
    let id: String
    let label: String
    let badge: Int
    /// SF Symbol chosen by the web app for this destination.
    var symbol: String = "square.grid.2x2"
    /// The web app asks for this destination in the iPhone tab bar (at most four).
    var tab: Bool = false
    /// Section title in «المزيد» and the sidebar.
    var group: String = ""
}

struct ShellRequest: Equatable {
    let id: String
    let at = Date()
}

/// Where the web view currently sits; the page's stylesheet hides the web
/// controls the native chrome replaces in that position.
enum ShellPlacement: String {
    case bare = ""        // signed out, student, loading: the page as it is today
    case tabs             // root of an iPhone tab
    case stack            // pushed from «المزيد», under a native navigation bar
    case split            // detail column of the split view
}

enum ShellBrand {
    static let name = "ميزان"
    static let mark = "م"
    static let primary = Color(red: 0.059, green: 0.361, blue: 0.290)
    static let deep = Color(red: 0.043, green: 0.165, blue: 0.133)
    static let menuID = "com.dralfailakawi.mizan.go"
}

@MainActor
final class ShellModel: ObservableObject {
    static let shared = ShellModel()

    let bridge = MainViewController()

    /// Every destination of the teacher's dock, in the web's order, «الرئيسية» first.
    @Published private(set) var destinations: [ShellNavItem] = []
    /// The destinations the page itself announced (the shell's own read-only screens are added to `destinations`).
    private var webDestinations: [ShellNavItem] = []
    @Published private(set) var active: String?
    /// What is selected now: a page destination, or one of the shell's own screens (`n.*`).
    @Published private(set) var current: String?
    /// The web dock offers quick search (admin teachers).
    @Published private(set) var canSearch = false
    @Published var pageReady = false
    /// iPhone Duo closed: the system sets the tabs down the side (set by the web slot from the real tab bar).
    /// Web-first tab roots read it to keep the rail's top capsule there, and only there.
    @Published var tabsOnSide = false
    /// iPhone Duo open: the app draws its own rail (`DuoRailShell`), so no system tab bar is expected.
    @Published var customRail = false
    /// The Duo-closed rail bar is on screen above the selected web tab (set by `WebTabRail`).
    @Published private(set) var duoRailShown = false
    /// The web view is hosted by a top-level web tab's slot and is the page on screen (set by `WebSlotController`).
    @Published private(set) var webInRailedTab = false
    private var railApplied = false
    /// The single owner of `html[data-duo-rail]` (`TabsSide.railAttribute`); the slot's top edge follows it too.
    var duoRailActive: Bool { TabsSide.railAttribute(barShown: duoRailShown, webInRailedTab: webInRailedTab, signedIn: signedIn) }
    func setDuoRail(_ on: Bool) {
        if duoRailShown != on { duoRailShown = on }
        syncDuoRail()
    }
    func noteWebHost(railed: Bool) {
        if webInRailedTab != railed { webInRailedTab = railed }
        syncDuoRail()
    }
    /// The tabs went away (split, signed out): the hook never outlives them.
    func clearDuoRail() {
        if duoRailShown { duoRailShown = false }
        syncDuoRail()
    }
    private func syncDuoRail() {
        defer { syncNativeSearch() }
        let on = duoRailActive
        guard on != railApplied else { return }
        railApplied = on
        run(TabsSide.railScript(on))
    }

    /// The split shell's sidebar (with its own «بحث سريع») is on screen beside the page (set by `SplitShell`).
    private var splitSidebarShown = false
    private var nativeSearchApplied = false
    func setSplitSidebar(_ on: Bool) {
        splitSidebarShown = on
        syncNativeSearch()
    }
    /// The single owner of `html[data-native-search]`: the page hides its header search only while a native one shows.
    var nativeSearchActive: Bool {
        TabsSide.nativeSearch(canSearch: canSearch, railShown: duoRailActive, sidebarShown: splitSidebarShown && signedIn)
    }
    private func syncNativeSearch() {
        let on = nativeSearchActive
        guard on != nativeSearchApplied else { return }
        nativeSearchApplied = on
        run(TabsSide.nativeSearchScript(on))
    }
    @Published var request: ShellRequest?

    /// Signed in as a teacher = the web app renders its dock. Before that the page is shown bare.
    var signedIn: Bool { !webDestinations.isEmpty }

    /// The iPhone tab bar: the destinations the web app marks as tabs (at most four); the rest live under «المزيد».
    var tabs: [ShellNavItem] { Array(destinations.filter(\.tab).prefix(4)) }
    var moreItems: [ShellNavItem] { let t = Set(tabs.map(\.id)); return destinations.filter { !t.contains($0.id) } }
    /// Destinations grouped as the web app groups them, in order.
    func grouped(_ list: [ShellNavItem]) -> [(title: String, items: [ShellNavItem])] {
        var out: [(title: String, items: [ShellNavItem])] = []
        for item in list {
            if let i = out.firstIndex(where: { $0.title == item.group }) { out[i].items.append(item) }
            else { out.append((item.group, [item])) }
        }
        return out
    }

    func label(for id: String) -> String {
        if id == ShellScript.accountID { return "الحساب والإعدادات" }
        if id == ShellScript.lockScreenID { return "شاشة القفل" }
        if id == ShellScript.searchID { return "بحث سريع" }
        return destinations.first { $0.id == id }?.label ?? ShellBrand.name
    }

    var placement: ShellPlacement = .bare {
        didSet { if placement != oldValue { pushPlacement() } }
    }

    private var pending: [() -> Void] = []

    // MARK: Web → native

    func receive(_ body: Any) {
        guard let dict = body as? [String: Any] else { return }
        if (dict["kind"] as? String) == "data" {
            MizanNative.shared.pull()
            return
        }
        if (dict["kind"] as? String) == "ready" {
            if !pageReady { pageReady = true }
            // A loaded page starts without the hook: give it again, under the same rule.
            if duoRailActive { run(TabsSide.railScript(true)) }
            if nativeSearchActive { run(TabsSide.nativeSearchScript(true)) }
            #if DEBUG
            ShellDebug.readyHook(signedIn: signedIn)
            #endif
            return
        }
        let wasSignedIn = signedIn
        let list: [ShellNavItem] = (dict["dock"] as? [[String: Any]] ?? []).compactMap { d in
            guard let id = d["id"] as? String, !id.isEmpty else { return nil }
            return ShellNavItem(id: id, label: (d["label"] as? String) ?? id, badge: (d["badge"] as? Int) ?? 0,
                                symbol: (d["symbol"] as? String) ?? "square.grid.2x2",
                                tab: (d["tab"] as? Bool) ?? false, group: (d["group"] as? String) ?? "")
        }
        applyTheme(dict["themePref"] as? String)
        ShellContinuity.shared.pageChanged()
        ShellNotifications.shared.installIfNeeded()
        let search = (dict["search"] as? Bool) ?? false
        if search != canSearch { canSearch = search }
        if list != webDestinations {
            webDestinations = list
            if list.isEmpty { MizanNative.shared.signedOut() }
            remerge()
        }
        let a = dict["active"] as? String
        if a != active { active = a; if a != nil { current = a } }
        if list.isEmpty, current != nil { current = nil }
        if wasSignedIn && !signedIn { clearDuoRail() }  // signed out: the bare root never keeps the hook
        syncNativeSearch()  // search offered or withdrawn, signed in or out
        if !wasSignedIn && signedIn {
            pageReady = true
            let queue = pending
            pending = []
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { queue.forEach { $0() } }
        }
    }

    /// The page's destinations plus the shell's own read-only screens for the signed-in role.
    func remerge() {
        var merged = webDestinations
        if !webDestinations.isEmpty {
            var tabsLeft = 4 - webDestinations.filter(\.tab).count
            for screen in MizanScreen.extras(for: MizanNative.shared.role) where !merged.contains(where: { $0.id == screen.destination }) {
                // «لجنتي» and «التنبيهات» take a free tab on the iPhone; the rest live under «المزيد».
                let wantsTab = (screen == .judgePanel || screen == .alerts || screen == .orgOverview) && tabsLeft > 0
                if wantsTab { tabsLeft -= 1 }
                merged.append(ShellNavItem(id: screen.destination, label: screen.title,
                                           badge: screen == .alerts ? MizanNative.shared.unread : 0,
                                           symbol: screen.symbol, tab: wantsTab,
                                           group: screen == .judgePanel ? "التحكيم" : [.orgOverview, .orgParticipants, .orgResults].contains(screen) ? "المسابقة" : "الأدوات"))
            }
        }
        guard merged != destinations else { return }
        let idsChanged = merged.map(\.id) != destinations.map(\.id)
        destinations = merged
        if idsChanged { DispatchQueue.main.async { UIMenuSystem.main.setNeedsRebuild() } }
        publishSystemEntries(merged)
    }

    private var nativeWatch = Set<AnyCancellable>()
    private func watchNative() {
        MizanNative.shared.$role.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.remerge() }.store(in: &nativeWatch)
        MizanNative.shared.resource.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] _ in
            DispatchQueue.main.async { self?.remerge() }
        }.store(in: &nativeWatch)
    }
    init() { watchNative() }

    // MARK: System entry points — Home Screen quick actions and Spotlight
    //
    // Only the destinations the page already published for the signed-in account. Signing out
    // publishes none, which clears both, so nothing of one account is left for the next.
    private static let spotlightDomain = "shell.destinations"
    private func publishSystemEntries(_ list: [ShellNavItem]) {
        let available = list.filter(\.tab) + list.filter { !$0.tab }
        let titles = ["المشاركون", "الحضور", "الطابور", "النتائج", "تقييماتي", "حالة المشاركة", "النتيجة", "التنبيهات"]
        let first = titles.compactMap { title in available.first { $0.label == title } }
        let ordered = first + available.filter { item in !first.contains { $0.id == item.id } }
        UIApplication.shared.shortcutItems = ordered.prefix(4).map {
            UIApplicationShortcutItem(type: "shell.open", localizedTitle: $0.label, localizedSubtitle: nil,
                                      icon: UIApplicationShortcutIcon(systemImageName: $0.symbol),
                                      userInfo: ["id": $0.id as NSString])
        }
        KitSpotlight.replace(domain: Self.spotlightDomain, appName: ShellBrand.name,
                             entries: ordered.map { KitSpotlight.Entry(id: $0.id, title: $0.label, detail: ShellBrand.name, keywords: [$0.label]) })
        // Shortcuts and Siri list the same destinations (App Intents); signing out empties them too.
        MizanDestinationStore.save(ordered.map { MizanDestination(id: $0.id, label: $0.label, symbol: $0.symbol) })
        MizanIntentsRefresh.destinationsChanged()
    }

    /// A Home Screen quick action: opens its destination once the page is signed in.
    static func handle(shortcut: UIApplicationShortcutItem) -> Bool {
        guard shortcut.type == "shell.open", let id = shortcut.userInfo?["id"] as? String else { return false }
        shared.open(id)
        return true
    }

    /// A Spotlight result (a destination or the reading's own entries), or a page continued from another device (Handoff).
    static func handle(activity: NSUserActivity) -> Bool {
        if let id = KitSpotlight.routeID(from: activity) { shared.open(id); return true }
        // «افتح على الآيفون» on the watch: a short route name, mapped to a destination the app knows (never anything else).
        if activity.activityType == MizanWristWire.handoffType(bundleID: Bundle.main.bundleIdentifier ?? "com.dralfailakawi.mizan") {
            if let route = activity.userInfo?[MizanWristWire.routeKey] as? String, let id = MizanWristWire.destination(forRoute: route) {
                _ = MizanCompanion.shared.handle(url: MizanLink.url(id))
            }
            return true
        }
        return ShellContinuity.shared.continueActivity(activity)
    }

    /// The page's theme choice (account menu): «فاتح» is the default, «تلقائي» follows the
    /// device. The native bars follow it so they never disagree with the page. Under
    /// «تلقائي» the window stays unspecified, so the page's prefers-color-scheme keeps tracking.
    private var appliedThemePref = ""
    private func applyTheme(_ pref: String?) {
        let p = pref ?? "auto"
        let style: UIUserInterfaceStyle = p == "dark" ? .dark : p == "auto" ? .unspecified : .light
        let windows = bridge.viewIfLoaded?.window?.windowScene?.windows ?? []
        guard p != appliedThemePref || windows.contains(where: { $0.overrideUserInterfaceStyle != style }) else { return }
        appliedThemePref = p
        for w in windows { w.overrideUserInterfaceStyle = style }
    }

    // MARK: Native → web

    func openDestination(_ id: String) {
        if id == ShellScript.accountID { run("window.__nativeShell && window.__nativeShell.account()") }
        else if id == ShellScript.searchID { openSearch() }
        else if id.hasPrefix("n.") { select(id) }
        else {
            select(id)
            run("window.__nativeShell && window.__nativeShell.dock(\(Self.quote(id)))")
            DuoTabLoading.shared.track(bridge.webView)
        }
    }
    func openSearch() {
        run("window.__nativeShell && window.__nativeShell.search()")
        DuoTabLoading.shared.track(bridge.webView)
    }

    /// A destination asked for from outside the page (menu bar, ⌘ shortcut). Selected as a tap would be.
    func open(_ id: String) { whenSignedIn { self.request = ShellRequest(id: id) } }

    /// The selection moved by the person (a tap) before the page answers: native screens never wait for the page.
    func select(_ id: String) { if current != id { current = id } }

    func whenSignedIn(_ action: @escaping () -> Void) {
        if signedIn { action() } else { pending.append(action) }
    }

    func pushPlacement() {
        ShellScript.placement = placement
        run("window.__nativeShell && window.__nativeShell.place(\(Self.quote(placement.rawValue)))")
    }

    private func run(_ js: String) {
        bridge.webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private static func quote(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        let arr = String(decoding: data, as: UTF8.self)
        return String(arr.dropFirst().dropLast())
    }
}

// MARK: - The page script (read the web's own dock; press its own controls)

enum ShellScript {
    static let handlerName = "nativeShell"
    static let moreID = "__more"
    static let accountID = "__account"
    /// Native only: the page never hears of it.
    static let lockScreenID = "__lockscreen"
    static let searchID = "__search"
    /// Read at document start so a reload keeps the right chrome hidden.
    static var placement: ShellPlacement = .bare
    private static var handler: Handler?

    static func install(on webView: WKWebView) {
        let controller = webView.configuration.userContentController
        controller.removeScriptMessageHandler(forName: handlerName)
        let h = Handler()
        handler = h
        controller.add(h, name: handlerName)
        let js = source.replacingOccurrences(of: "__PLACEMENT__", with: placement.rawValue)
        controller.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // The first document may already be loading: run once now as well (idempotent).
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private final class Handler: NSObject, WKScriptMessageHandler {
        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame else { return }
            let body = message.body
            Task { @MainActor in ShellModel.shared.receive(body) }
        }
    }

    // The page script itself is shared with the Mac app (Screens/MizanNative.swift): one contract, one source.
    private static let source = ShellPageScript.source
}

// MARK: - The slot that hosts the single web view

/// A container that takes the shared web view when it appears on screen.
final class WebSlotController: UIViewController {
    var placement: ShellPlacement = .bare
    var railed = false
    /// iPhone tabs: the page ends above the glass tab bar, so no web control sits under it.
    var stopsAtBottomBar = false
    private var bottom: NSLayoutConstraint?
    private var bottomIsOverBar = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "ShellBackground") ?? .systemBackground
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        adopt()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        adopt()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        noteTabsSide()
        // Safety net: a slot that is on screen while the web view is nowhere takes it.
        let web = ShellModel.shared.bridge
        if view.window != nil, web.viewIfLoaded?.window == nil { adopt() }
        pinBottom()
        // A fold or a sidebar can change the page's width without a window transition reaching
        // this slot (half-open iPhone Duo kept a squeezed home page). Any real size change of
        // the web view tells the page to lay out again.
        if web.parent === self {
            let size = web.view.bounds.size
            if size.width > 0, size != lastWebSize {
                lastWebSize = size
                relayoutPage()
            }
        }
    }
    private var lastWebSize: CGSize = .zero

    /// Where the tabs are right now: down the side (iPhone Duo closed) only on positive evidence
    /// (`TabsSide.onSide`); no bar, a hidden one or one not laid out yet is not "side".
    private func noteTabsSide() {
        guard stopsAtBottomBar, view.window != nil, !ShellModel.shared.customRail else { return }
        var side = false
        if let bar = tabBarController?.tabBar {
            let frame = bar.convert(bar.bounds, to: view)
            side = TabsSide.onSide(visible: !bar.isHidden && bar.alpha > 0.01, inWindow: bar.window != nil,
                                   width: Double(frame.width), height: Double(frame.height))
        }
        if ShellModel.shared.tabsOnSide != side { DispatchQueue.main.async { ShellModel.shared.tabsOnSide = side } }
    }

    /// The page stops above the tab bar only while that bar runs along the bottom. When the
    /// system sets the tabs down the side (iPhone Duo closed), the page reaches the bottom edge.
    private var bottomOverBar: Bool {
        guard stopsAtBottomBar, let bar = tabBarController?.tabBar, !bar.isHidden, bar.window != nil else { return false }
        let frame = bar.convert(bar.bounds, to: view)
        return frame.width > frame.height && frame.minY > view.bounds.midY
    }

    private func pinBottom() {
        let web = ShellModel.shared.bridge
        guard web.parent === self, let current = bottom else { return }
        let overBar = bottomOverBar
        if overBar == bottomIsOverBar { return }
        current.isActive = false
        let b = web.view.bottomAnchor.constraint(equalTo: overBar ? view.safeAreaLayoutGuide.bottomAnchor : view.bottomAnchor)
        b.isActive = true
        bottom = b
        bottomIsOverBar = overBar
    }

    func adopt() {
        let model = ShellModel.shared
        let web = model.bridge
        model.placement = placement
        // Wherever the web view goes, the rail hook follows (cleared in «المزيد», split, bare, under a native screen).
        let railed = self.railed
        DispatchQueue.main.async { model.noteWebHost(railed: railed) }
        #if DEBUG
        NSLog("[NativeShell] adopt placement=%@ already=%d", placement.rawValue, web.parent === self ? 1 : 0)
        #endif
        guard web.parent !== self else { return }
        if web.parent != nil {
            web.willMove(toParent: nil)
            web.view.removeFromSuperview()
            web.removeFromParent()
        }
        addChild(web)
        web.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web.view)
        let bottomAnchor = stopsAtBottomBar ? view.safeAreaLayoutGuide.bottomAnchor : view.bottomAnchor
        let b = web.view.bottomAnchor.constraint(equalTo: bottomAnchor)
        bottom = b
        bottomIsOverBar = stopsAtBottomBar
        NSLayoutConstraint.activate([
            // Inside the shell the page starts under the status bar, never behind it: the web
            // header has no safe-area padding of its own. Signed out, the page is shown as before.
            web.view.topAnchor.constraint(equalTo: placement == .bare ? view.topAnchor : view.safeAreaLayoutGuide.topAnchor),
            web.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            b
        ])
        web.didMove(toParent: self)
        relayoutPage()
    }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in self?.relayoutPage() }
    }

    /// A page that measured itself while the web view was elsewhere (another slot, another
    /// screen of a foldable) can keep that layout: tell it, the way a window resize would.
    private func relayoutPage() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self, ShellModel.shared.bridge.parent === self else { return }
            guard let webView = ShellModel.shared.bridge.webView else { return }
            webView.setNeedsLayout()
            webView.layoutIfNeeded()
            webView.evaluateJavaScript("window.dispatchEvent(new Event('resize'))", completionHandler: nil)
        }
    }
}

struct WebSlot: UIViewControllerRepresentable {
    var placement: ShellPlacement
    var stopsAtBottomBar = false
    /// A top-level web tab's slot with the page on screen (the only place `data-duo-rail` may be set).
    var railed = false

    func makeUIViewController(context: Context) -> WebSlotController {
        let c = WebSlotController()
        c.placement = placement
        c.stopsAtBottomBar = stopsAtBottomBar
        c.railed = railed
        return c
    }

    func updateUIViewController(_ c: WebSlotController, context: Context) {
        if c.railed != railed {
            c.railed = railed
            if ShellModel.shared.bridge.parent === c {
                let on = railed
                DispatchQueue.main.async { ShellModel.shared.noteWebHost(railed: on) }
            }
        }
        if c.placement != placement || c.stopsAtBottomBar != stopsAtBottomBar {
            c.placement = placement
            c.stopsAtBottomBar = stopsAtBottomBar
            if c.view.window != nil {
                // Re-pin with the new placement.
                let web = ShellModel.shared.bridge
                if web.parent === c {
                    web.willMove(toParent: nil); web.view.removeFromSuperview(); web.removeFromParent()
                }
                c.adopt()
            }
        }
    }
}


// MARK: - Icons for the web's destinations (visual only; unknown ones get a neutral glyph)

@MainActor
enum ShellSymbols {
    static func symbol(for id: String) -> String {
        switch id {
        case ShellScript.searchID: return "magnifyingglass"
        case ShellScript.moreID: return "ellipsis.circle"
        case ShellScript.accountID: return "person.crop.circle"
        case ShellScript.lockScreenID: return "lock.iphone"
        default: return ShellModel.shared.destinations.first { $0.id == id }?.symbol ?? "square.grid.2x2"
        }
    }
}

// MARK: - SwiftUI root

struct ShellRoot: View {
    @ObservedObject var model: ShellModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var curtain = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Group {
                if !model.signedIn {
                    WebSlot(placement: .bare).ignoresSafeArea()
                } else if sizeClass == .regular && UIDevice.current.userInterfaceIdiom != .phone {
                    SplitShell(model: model)
                } else {
                    TabsShell(model: model, railMode: sizeClass == .regular)
                        .onDisappear { model.clearDuoRail() }
                }
            }
            if curtain {
                LaunchCurtain()
                    .transition(reduceMotion ? .opacity
                                : .asymmetric(insertion: .identity,
                                              removal: .opacity.combined(with: .scale(scale: 1.04))))
                    .zIndex(1)
            }
        }
        .onReceive(model.$pageReady) { ready in if ready { lift(after: 0.35) } }
        .onAppear { lift(after: 15) }   // never hold the page hostage
        .tint(Color("ShellAccent"))
        .duoTypeCap()
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
    }

    private func lift(after delay: Double) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            guard curtain else { return }
            // Reduce Motion: a plain short fade, no spring and no scale.
            withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .spring(response: 0.6, dampingFraction: 0.9)) { curtain = false }
        }
    }
}

/// Holds the OS launch frame until the page has drawn, then lifts away (no second splash).
struct LaunchCurtain: View {
    // The same flat frame the OS already shows from LaunchScreen.storyboard, so the only
    // splash the person sees is the web one. No re-drawn letter, no second logo.
    var body: some View {
        // The picture is drawn INSIDE a layout-neutral frame. A bare `scaledToFill` image reports
        // its filled size (the splash is square, so a screen-high width), which made the ZStack of
        // ShellRoot wider than the window while the curtain was up: the page was laid out and
        // clipped at that wider width, then jumped into place when the curtain lifted.
        Color.clear
            .overlay { Image("Splash").resizable().scaledToFill() }
            .clipped()
            .ignoresSafeArea()
            .accessibilityHidden(true)
    }
}

private func selectionHaptic() {
    UISelectionFeedbackGenerator().selectionChanged()
}

/// The web slot's safe-area edges. While the Duo-closed rail bar is shown the page never runs under the top edge,
/// so it starts below the bar (`TabsSide.ignoresTop`); otherwise the slot keeps the edges it asked for.
struct WebSlotEdges: ViewModifier {
    let edges: Edge.Set
    @ObservedObject private var shell = ShellModel.shared
    func body(content: Content) -> some View {
        var e = edges
        if !shell.customRail, !TabsSide.ignoresTop(requested: e.contains(.top), railShown: shell.duoRailActive) { e.remove(.top) }
        return content.ignoresSafeArea(edges: e)
    }
}

/// iPhone (and Duo closed): the system tab bar.
/// Web-first tab roots (owner, Dec 9 2026): the page fills the tab. On iPhone Duo closed (tabs down the side) the rail's
/// top capsule stays, exactly where a native screen's toolbar used to put it; everywhere else the bar stays hidden, so
/// nothing native sits over the page and there is no second header.
struct WebTabRail<Buttons: View>: ViewModifier {
    let active: Bool
    /// Read again on every change of the shell: the bar shows only when at least one button will be drawn,
    /// so a person with nothing for the capsule (no search, the bell already a tab) gets no empty band.
    let hasButtons: @MainActor () -> Bool
    let buttons: () -> Buttons
    @ObservedObject private var shell = ShellModel.shared
    init(active: Bool = true, hasButtons: @escaping @MainActor () -> Bool = { true }, @ViewBuilder buttons: @escaping () -> Buttons) {
        self.active = active; self.hasButtons = hasButtons; self.buttons = buttons
    }

    func body(content: Content) -> some View {
        if active && !shell.customRail {
            let show = shell.tabsOnSide && hasButtons()
            NavigationStack {
                content
                    .toolbar {
                        if show { ToolbarItemGroup(placement: .primaryAction) { buttons() } }
                    }
                    .toolbar(show ? .visible : .hidden, for: .navigationBar)
                    .toolbarBackground(.hidden, for: .navigationBar)
            }
            .onAppear { shell.setDuoRail(show) }
            .onChange(of: show) { on in shell.setDuoRail(on) }
        } else {
            content
                .onAppear { if !shell.customRail { shell.setDuoRail(false) } }
        }
    }
}

struct TabsShell: View {
    @ObservedObject var model: ShellModel
    /// iPhone Duo open: the same rail as closed, drawn by the app (rules v1.1).
    var railMode = false
    @State private var selection = ""
    @State private var morePath: [String] = []

    var body: some View {
        Group { if railMode { railBody } else { tabView } }
        .onDisappear { if railMode { model.customRail = false; model.clearDuoRail() } }
        .onChange(of: railMode) { on in model.customRail = on; if on { model.setDuoRail(true) } else { model.clearDuoRail() } }
        .onAppear {
            model.customRail = railMode
            if railMode { model.setDuoRail(true) }
            if selection.isEmpty { selection = model.tabs.first?.id ?? "" }; follow(model.active)
        }
        .onReceive(model.$active) { follow($0) }
        .onReceive(model.$request) { r in
            guard let r else { return }
            if model.tabs.contains(where: { $0.id == r.id }) {
                if selection == r.id { model.openDestination(r.id) } else { choose(r.id) }
            } else {
                selection = ShellScript.moreID
                morePath = [r.id]
            }
        }
    }

    private var railTabs: [DuoRailTab] {
        model.tabs.map { DuoRailTab(id: $0.id, symbol: ShellSymbols.symbol(for: $0.id), label: $0.label, badge: $0.badge) }
            + [DuoRailTab(id: ShellScript.moreID, symbol: ShellSymbols.symbol(for: ShellScript.moreID), label: "المزيد",
                          badge: model.moreItems.reduce(0) { $0 + $1.badge })]
    }

    private var railBody: some View {
        DuoRailShell(tabs: railTabs, selection: selection, select: { choose($0) }) {
            // One page on screen: the app has a single web view that moves into the slot being shown.
            if selection == ShellScript.moreID {
                MoreView(model: model, path: $morePath)
            } else {
                MizanContent(model: model, id: selection, placement: .tabs, stopsAtBottomBar: true).id(selection)
            }
        } commands: {
            ShellRailButtons()
        }
    }

    private var tabView: some View {
        TabView(selection: Binding(get: { selection }, set: choose)) {
            ForEach(model.tabs) { item in
                MizanContent(model: model, id: item.id, placement: .tabs, stopsAtBottomBar: true)
                    .tabItem { Label(item.label, systemImage: ShellSymbols.symbol(for: item.id)) }
                    .tag(item.id)
                    .badge(item.badge)
            }
            MoreView(model: model, path: $morePath)
                .tabItem { Label("المزيد", systemImage: ShellSymbols.symbol(for: ShellScript.moreID)) }
                .tag(ShellScript.moreID)
                .badge(model.moreItems.reduce(0) { $0 + $1.badge })
        }
    }

    private func choose(_ new: String) {
        if new == selection {
            if new == ShellScript.moreID { morePath = [] }   // re-tap: back to the list
            return
        }
        selection = new
        selectionHaptic()
        if new == ShellScript.moreID { morePath = [] } else { model.openDestination(new) }
    }

    /// The page moved on its own (a card, a link): the tab follows, without navigating again.
    private func follow(_ active: String?) {
        guard let active, selection != ShellScript.moreID, active != selection,
              model.tabs.contains(where: { $0.id == active }) else { return }
        selection = active
    }
}

/// «المزيد»: the rest of the teacher's destinations, search, and the account.
struct MoreView: View {
    @ObservedObject var model: ShellModel
    @Binding var path: [String]
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        NavigationStack(path: $path) {
            List {
                // The first-use hint is an ordinary row at the top of this list: it never covers a page,
                // a bar, a button or the tab bar.
                AppQuickAccessTipRow()
                ForEach(model.grouped(model.moreItems), id: \.title) { g in
                    Section(g.title) {
                        ForEach(g.items) { item in
                            NavigationLink(value: item.id) { ShellRow(item: item) }
                        }
                    }
                }
                if model.canSearch {
                    Section {
                        NavigationLink(value: ShellScript.searchID) {
                            ShellRow(item: ShellNavItem(id: ShellScript.searchID, label: "بحث سريع", badge: 0))
                        }
                    }
                }
                if MizanLockScreenPage.available(role: native.role) {
                    Section {
                        NavigationLink(value: ShellScript.lockScreenID) {
                            ShellRow(item: ShellNavItem(id: ShellScript.lockScreenID, label: model.label(for: ShellScript.lockScreenID), badge: 0))
                        }
                    }
                }
                Section {
                    NavigationLink(value: ShellScript.accountID) {
                        ShellRow(item: ShellNavItem(id: ShellScript.accountID, label: "الحساب والإعدادات", badge: 0), neutral: true)
                    }
                } footer: {
                    Text("الحساب والإعدادات — كما في الموقع.")
                }
            }
            .navigationTitle("المزيد")
            // Shown once (MaxDisplayCount 1), and done for good once the list has been seen. onAppear also
            // covers an app that reopens with «المزيد» already selected, where no tab change fires.
            .onAppear { AppQuickAccessTipRow.markSeen() }
            .onDisappear { AppQuickAccessTipRow.done() }
            .navigationDestination(for: String.self) { id in
                if id == ShellScript.lockScreenID { MizanLockScreenPage() } else {
                MizanContent(model: model, id: id, placement: .stack, stopsAtBottomBar: true, embedded: true)
                    .navigationTitle(model.label(for: id))
                    .navigationBarTitleDisplayMode(.inline)
                    .onAppear {
                        selectionHaptic()
                        // The account sheet and search open over the page the teacher was on.
                        model.openDestination(id)
                    }
                    // A new screen asked for while another is pushed is a new view, so it opens too.
                    .id(id)
                }
            }
        }
    }
}

struct ShellRow: View {
    let item: ShellNavItem
    var neutral = false
    var body: some View {
        HStack(spacing: 12) {
            IconTile(symbol: ShellSymbols.symbol(for: item.id), neutral: neutral)
            Text(item.label)
            Spacer(minLength: 8)
            if item.badge > 0 {
                Text(item.badge > 99 ? "99+" : "\(item.badge)")
                    .font(.caption.weight(.semibold).monospacedDigit())
                    .padding(.horizontal, 7).padding(.vertical, 2)
                    .background(Capsule().fill(Color.accentColor))
                    .foregroundStyle(.white)
                    .accessibilityLabel("\(item.badge) جديدة")
            }
        }
    }
}

/// iPad, Mac and Duo open: a sidebar with every destination.
struct SplitShell: View {
    @ObservedObject var model: ShellModel
    @State private var visibility: NavigationSplitViewVisibility = .all
    @State private var hingeSidebarWidth: CGFloat?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var width: CGFloat = 0
    @ObservedObject private var native = MizanNative.shared
    /// «شاشة القفل» is the app's own page: it takes the detail column without asking the web page to move.
    @State private var showsLockScreen = false

    /// Too narrow for the sidebar and the page side by side (an iPad in portrait, a narrow
    /// Stage Manager window): the sidebar slides over the page, so it gives the page back once
    /// a destination is chosen. A hinge always keeps both columns. 900: an 11" iPad in portrait
    /// (834) slides the sidebar over; an iPhone Duo opened flat (951) keeps both columns.
    private var overlaysPage: Bool { Self.overlays(width: width, hinge: hingeSidebarWidth) }
    private static func overlays(width: CGFloat, hinge: CGFloat?) -> Bool { width > 0 && width < 900 && hinge == nil }

    var body: some View {
        NavigationSplitView(columnVisibility: $visibility) {
            List(selection: Binding(get: { showsLockScreen ? ShellScript.lockScreenID : model.current ?? model.active }, set: choose)) {
                ForEach(model.grouped(model.destinations), id: \.title) { g in
                    Section(g.title) {
                        ForEach(g.items) { item in ShellRow(item: item).tag(Optional(item.id)) }
                    }
                }
                Section {
                    if MizanLockScreenPage.available(role: native.role) {
                        ShellRow(item: ShellNavItem(id: ShellScript.lockScreenID, label: model.label(for: ShellScript.lockScreenID), badge: 0))
                            .tag(Optional(ShellScript.lockScreenID))
                    }
                    ShellRow(item: ShellNavItem(id: ShellScript.accountID, label: "الحساب والإعدادات", badge: 0), neutral: true)
                        .tag(Optional(ShellScript.accountID))
                }
            }
            .navigationTitle(ShellBrand.name)
            .toolbar {
                if model.canSearch {
                    ToolbarItem(placement: .primaryAction) {
                        Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                            .accessibilityLabel("بحث سريع")
                    }
                }
            }
            .navigationSplitViewColumnWidth(min: 240, ideal: hingeSidebarWidth ?? 280, max: max(340, hingeSidebarWidth ?? 0))
        } detail: {
            if showsLockScreen {
                NavigationStack { MizanLockScreenPage() }
            } else {
                let id = model.current ?? model.active ?? ""
                // Top and bottom only: the sidebar reports itself as a side safe area, so the page
                // stops at it rather than run underneath.
                MizanContent(model: model, id: id, placement: .split, ignoredEdges: .vertical)
                    .environment(\.shellShowSidebar, visibility == .detailOnly ? ShellShowSidebar(action: showSidebar) : nil)
                    .toolbar(.hidden, for: .navigationBar)
                    // Web screens get a title bar with the sidebar button; native screens carry it in their own bar.
                    .duoMenuBar(shown: visibility == .detailOnly && MizanScreen.screen(for: id, role: MizanNative.shared.role) == nil,
                                title: model.label(for: id), open: showSidebar) {
                        ShellRailButtons(includeTabs: true)
                    }
            }
        }
        .navigationSplitViewStyle(.balanced)
        // «بحث سريع» is in the sidebar, or in the title bar while the sidebar is away: the page header's copy steps aside.
        .onAppear { model.setSplitSidebar(true) }
        .onDisappear { model.setSplitSidebar(false) }
        .background(HingeReader(sidebarWidth: $hingeSidebarWidth))
        .background(GeometryReader { g in
            Color.clear
                .onAppear {
                    width = g.size.width
                    if overlaysPage { visibility = .detailOnly }
                    // A split view ignores a visibility set before its first layout: say it again once laid out.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                        if overlaysPage { visibility = .detailOnly }
                    }
                }
                .onChange(of: g.size.width) { w in
                    width = w
                    visibility = Self.overlays(width: w, hinge: hingeSidebarWidth) ? .detailOnly : .all
                }
                .onChange(of: hingeSidebarWidth) { h in
                    visibility = Self.overlays(width: g.size.width, hinge: h) ? .detailOnly : .all
                }
        })
        .onReceive(model.$request) { r in
            guard let r else { return }
            choose(r.id)
        }
        // The page moved on its own (a card, a link), or the role changed: the lock screen page steps aside.
        .onChange(of: model.current ?? model.active) { _ in showsLockScreen = false }
        .onChange(of: native.role) { _ in showsLockScreen = false }
    }

    private func showSidebar() {
        selectionHaptic()
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .all }
    }

    private func choose(_ id: String?) {
        guard let id else { return }
        if id == ShellScript.lockScreenID {
            selectionHaptic()
            showsLockScreen = true
            if overlaysPage { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .detailOnly } }
            return
        }
        let leavingLockScreen = showsLockScreen
        showsLockScreen = false
        if id != ShellScript.accountID && id == (model.current ?? model.active) {
            if leavingLockScreen && overlaysPage { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .detailOnly } }
            return
        }
        selectionHaptic()
        model.openDestination(id)
        if overlaysPage { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .detailOnly } }
    }
}

/// iPhone Duo open: when the screen reports a vertical division (the hinge), the
/// sidebar ends exactly at it, so the hinge falls between the two columns and
/// never across a control. Verified against the iOS 27.2 SDK: UIView.reservedRegions(kind: .division).
struct HingeReader: UIViewRepresentable {
    @Binding var sidebarWidth: CGFloat?

    func makeUIView(context: Context) -> Probe { Probe { sidebarWidth = $0 } }
    func updateUIView(_ uiView: Probe, context: Context) {}

    final class Probe: UIView {
        let report: (CGFloat?) -> Void
        private var lastValue: CGFloat?? = .none
        init(report: @escaping (CGFloat?) -> Void) {
            self.report = report
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }
        required init?(coder: NSCoder) { fatalError() }

        override func layoutSubviews() {
            super.layoutSubviews()
            var width: CGFloat?
            if #available(iOS 27.1, *) {
                let bounds: CGRect = self.bounds
                var best: CGRect?
                for region in reservedRegions(kind: .division) where region.isActive {
                    let r: CGRect = region.frame.intersection(bounds)
                    guard r.height > r.width, r.width > 0 else { continue }
                    if best == nil || r.height > best!.height { best = r }
                }
                if let d = best {
                    // RTL: the sidebar sits on the right of the hinge.
                    let rtl: Bool = effectiveUserInterfaceLayoutDirection == .rightToLeft
                    let w: CGFloat = rtl ? bounds.maxX - d.maxX : d.minX
                    if w >= 200 { width = w }
                }
            }
            if case .some(let previous) = lastValue, previous == width { return }
            lastValue = .some(width)
            DispatchQueue.main.async { [report] in report(width) }
        }
    }
}


/// One quiet tile per destination: the brand colour for every screen, neutral grey for the account row.
struct IconTile: View {
    let symbol: String
    var neutral = false
    @ScaledMetric(relativeTo: .body) private var side: CGFloat = 29
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: side * 0.5, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: side, height: side)
            .background(
                RoundedRectangle(cornerRadius: side * 0.26, style: .continuous)
                    .fill((neutral ? Color.gray : ShellBrand.primary).gradient)
            )
            .accessibilityHidden(true)
    }
}

/// Root view controller for the scene.
final class ShellHostingController: UIHostingController<ShellRoot> {
    init() {
        super.init(rootView: ShellRoot(model: ShellModel.shared))
        // The page handles the keyboard itself, as it did before the shell.
        if #available(iOS 16.4, *) { safeAreaRegions = .container }
    }
    @MainActor required dynamic init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.semanticContentAttribute = .forceRightToLeft
        view.backgroundColor = UIColor(named: "ShellBackground") ?? .systemBackground
    }
}

// MARK: - Menu bar (Mac) and keyboard shortcuts (iPad, Mac)

/// «انتقال» in the Mac menu bar, also listed when ⌘ is held on an iPad keyboard: ⌘1…⌘7 for the
/// teacher's destinations, ⌘K for quick search. Rebuilt whenever the destinations change.
@MainActor
enum ShellMenu {
    static let identifier = UIMenu.Identifier(ShellBrand.menuID)

    static func build(_ builder: UIMenuBuilder) {
        let model = ShellModel.shared
        guard builder.system == .main, model.signedIn else { return }
        let items: [UIMenuElement] = model.destinations.prefix(9).enumerated().map { i, item in
            UIKeyCommand(title: item.label, image: UIImage(systemName: ShellSymbols.symbol(for: item.id)),
                         action: #selector(AppDelegate.shellOpen(_:)), input: "\(i + 1)",
                         modifierFlags: .command, propertyList: item.id)
        }
        var tools: [UIMenuElement] = []
        if model.canSearch {
            tools.append(UIKeyCommand(title: "بحث سريع", image: UIImage(systemName: "magnifyingglass"),
                                      action: #selector(AppDelegate.shellOpen(_:)), input: "k",
                                      modifierFlags: .command, propertyList: ShellScript.searchID))
        }
        tools.append(UICommand(title: "الحساب والإعدادات", image: UIImage(systemName: "person.crop.circle"),
                               action: #selector(AppDelegate.shellOpen(_:)), propertyList: ShellScript.accountID))
        let menu = UIMenu(title: "انتقال", identifier: identifier, children: [
            UIMenu(options: .displayInline, children: items),
            UIMenu(options: .displayInline, children: tools)
        ])
        builder.remove(menu: identifier)
        builder.insertSibling(menu, afterMenu: .view)
    }
}

#if DEBUG
/// Debug-only hooks for simulator review; not compiled into release builds.
@MainActor
enum ShellDebug {
    static func readyHook(signedIn: Bool) {
        _ = signedIn
    }
}
#endif

// MARK: - First-use hint («أقسام إضافية»)
//
// The hint is an inline row at the top of the «المزيد» list. It never covers a page, a navigation bar, a button,
// the home page or the tab bar, and — not being a presentation — can never hold up a `.sheet`. It is shown once
// (`MaxDisplayCount(1)`) and retired for good when closed, tapped, or once the list has been seen.

@available(iOS 17.0, *)
private struct AppQuickAccessTip: Tip {
    var title: Text { Text("أقسام إضافية") }
    var message: Text? { Text("هنا المسابقات والأدوار والنتائج وبقية الأقسام.") }
    var image: Image? { Image(systemName: "ellipsis.circle") }
    var options: [TipOption] { [Tips.MaxDisplayCount(1)] }
}

struct AppQuickAccessTipRow: View {
    private static let seenKey = "AppQuickAccessTipSeen"

    var body: some View {
        if #available(iOS 17.0, *) {
            TipView(AppQuickAccessTip())
                .onTapGesture { Self.done() }
                .listRowInsets(EdgeInsets(top: 4, leading: 8, bottom: 4, trailing: 8))
                .listRowBackground(Color.clear)
        }
    }

    /// The list is on screen. If it was already seen in an earlier run (the app reopened with «المزيد»
    /// selected), the hint is finished now; otherwise this first showing is its one display.
    static func markSeen() {
        if UserDefaults.standard.bool(forKey: seenKey) { done() }
        UserDefaults.standard.set(true, forKey: seenKey)
    }

    /// Closed, tapped or seen: never show it again.
    static func done() {
        if #available(iOS 17.0, *) { AppQuickAccessTip().invalidate(reason: .actionPerformed) }
    }
}

// MARK: - The side bar's top capsule (iPhone Duo closed), as in الجدول

/// Search and notifications next to a screen's «المزيد» menu, the way الجدول lays out its
/// toolbar. On iPhone Duo closed the system sets the tab bar down the trailing side and stacks
/// this group in its own glass capsule at the top, above the tabs. A button shows only when the
/// page offers it, and the bell never repeats a tab that is already in the tab bar.
struct ShellRailButtons: View {
    /// Off where the screen already has its own bell (مجال).
    var bell = true
    /// The split view has no tab bar, so the bell shows even when alerts would be a tab on the iPhone.
    var includeTabs = false
    @ObservedObject private var shell = ShellModel.shared

    private var alerts: ShellNavItem? { Self.alerts(in: shell, includeTabs: includeTabs) }

    /// The alerts destination for the bell, unless it is already a tab of its own.
    static func alerts(in shell: ShellModel, includeTabs: Bool = false) -> ShellNavItem? {
        let keys = ["notification", "alert", "inbox", "bell", "إشعار", "تنبيه"]
        return shell.destinations.first { item in
            (includeTabs || !shell.tabs.contains(where: { $0.id == item.id }))
                && keys.contains { item.id.lowercased().contains($0) || item.label.contains($0) }
        }
    }

    /// True when `body` draws at least one button (search, or a bell that is not already a tab).
    @MainActor static func drawsAny(bell: Bool = true) -> Bool {
        let shell = ShellModel.shared
        return shell.canSearch || (bell && alerts(in: shell) != nil)
    }

    var body: some View {
        if shell.canSearch {
            Button {
                UISelectionFeedbackGenerator().selectionChanged()
                shell.openSearch()
            } label: { Image(systemName: "magnifyingglass") }
            .accessibilityLabel("بحث")
        }
        if bell, let alerts {
            Button {
                UISelectionFeedbackGenerator().selectionChanged()
                shell.open(alerts.id)
            } label: { Image(systemName: alerts.badge > 0 ? "bell.badge" : "bell") }
            .accessibilityLabel(alerts.badge > 0 ? "\(alerts.label)، \(alerts.badge) جديدة" : alerts.label)
        }
    }
}
