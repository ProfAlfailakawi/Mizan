import AppKit
import SwiftUI
import Combine

// MARK: - The Mac's shell model
//
// The shared SwiftUI screens (apple/ios/App/App/Screens) talk to a `ShellModel` and read the page through
// `ShellModel.shared.bridge.webView`. On iPhone and iPad that model is the UIKit shell (NativeShell.swift); on the Mac
// it is this one. Same contract, same page script (ShellPageScript), no UIKit:
//   · the sidebar lists the destinations the page itself publishes for the signed-in account, plus the role's
//     read-only native screens (`n.*`) — never an invented section, and none at all while signed out;
//   · choosing a destination presses the page's own control; the shell decides nothing about access.

@MainActor
final class ShellModel: ObservableObject {
    static let shared = ShellModel()

    let bridge = MacWeb()

    @Published private(set) var destinations: [ShellNavItem] = []
    private var webDestinations: [ShellNavItem] = []
    /// The destination the page says is open.
    @Published private(set) var active: String?
    /// What is selected in the sidebar: a page destination or one of the shell's own screens (`n.*`).
    @Published private(set) var current: String?
    @Published private(set) var canSearch = false
    @Published private(set) var pageReady = false
    /// The page shown in place of the native screen of the same destination («افتح في الويب»).
    @Published private(set) var lifted = false
    /// The page is in English (the sidebar, menus and states follow it; Arabic otherwise).
    @Published private(set) var english = false
    /// Settings ▸ المظهر: تلقائي / نهاري / ليلي. The page's own picker and this one stay the same choice.
    @Published private(set) var theme: KitThemeMode

    var signedIn: Bool { !webDestinations.isEmpty }
    var selection: String? { current ?? active }
    /// The native screen for what is selected, for the signed-in role; nil = the page.
    var screen: MizanScreen? { lifted ? nil : MizanScreen.screen(for: selection, role: MizanNative.shared.role) }
    /// A native screen exists for the selection (shown or lifted).
    var hasNativeScreen: Bool { MizanScreen.screen(for: selection, role: MizanNative.shared.role) != nil }

    private var pending: [() -> Void] = []
    private var watch = Set<AnyCancellable>()
    private static let themeKey = "mac.theme"
    private static let lastKey = "mac.lastDestination"
    /// The section open when the app was last quit, restored once it exists for the signed-in account.
    private var restoreID: String? = UserDefaults.standard.string(forKey: ShellModel.lastKey)

    init() {
        theme = KitThemeMode.from(UserDefaults.standard.string(forKey: Self.themeKey))
        // The shared reader (also sets the app's identity for the kit: colours, cache name, address).
        let native = MizanNative.shared
        bridge.onShellMessage = { [weak self] body in self?.receive(body) }
        native.$role.removeDuplicates().receive(on: DispatchQueue.main).sink { [weak self] _ in self?.remerge() }.store(in: &watch)
        native.resource.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] _ in
            DispatchQueue.main.async { self?.remerge(); self?.objectWillChange.send() }
        }.store(in: &watch)
        // Never hold the window behind the launch curtain: a page that never says «ready» is shown anyway.
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in self?.pageReady = true }
    }

    /// The window toolbar's «بحث سريع» (shown over the page whenever search is offered) stands in for the page
    /// header's copy: one search button per screen (`TabsSide.nativeSearch`).
    private var nativeSearchApplied = false
    private func syncNativeSearch(force: Bool = false) {
        let on = TabsSide.nativeSearch(canSearch: canSearch, railShown: false, sidebarShown: signedIn)
        guard force || on != nativeSearchApplied else { return }
        nativeSearchApplied = on
        bridge.run(TabsSide.nativeSearchScript(on))
    }

    // MARK: Page → shell

    func receive(_ body: Any) {
        guard let dict = body as? [String: Any] else { return }
        switch dict["kind"] as? String {
        case "data":
            MizanNative.shared.pull()
            return
        case "ready":
            if !pageReady { pageReady = true }
            bridge.place(signedIn ? "split" : "")
            syncNativeSearch(force: true)
            return
        default:
            break
        }
        let wasSignedIn = signedIn
        let list = MacSidebar.items(fromDock: dict["dock"])
        adoptPageTheme(dict["themePref"] as? String)
        if let lang = dict["lang"] as? String, !lang.isEmpty { setEnglish(lang.lowercased().hasPrefix("en")) }
        let search = (dict["search"] as? Bool) ?? false
        if search != canSearch { canSearch = search }
        if list != webDestinations {
            webDestinations = list
            if list.isEmpty { MizanNative.shared.signedOut(); lifted = false }
            remerge()
        }
        let a = dict["active"] as? String
        if a != active {
            active = a
            // The page moved by itself (a card, a link): the sidebar follows, unless a native-only screen is open.
            if let a, !(current?.hasPrefix("n.") ?? false) { current = a }
        }
        if list.isEmpty, current != nil { current = nil }
        if wasSignedIn != signedIn { bridge.place(signedIn ? "split" : "") }
        syncNativeSearch()
        if !wasSignedIn && signedIn {
            pageReady = true
            MizanNative.shared.pull()
            let queue = pending
            pending = []
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { queue.forEach { $0() } }
        }
    }

    func remerge() {
        let merged = MacSidebar.merge(web: webDestinations, role: MizanNative.shared.role, unread: MizanNative.shared.unread)
        if merged != destinations { destinations = merged }
        if let id = MacSidebar.restorable(restoreID, among: merged), signedIn {
            restoreID = nil
            if id != selection { choose(id) }
        }
        // A screen the role no longer has (the role changed): fall back to what the page shows.
        if let c = current, !merged.contains(where: { $0.id == c }) { current = active }
    }

    private func setEnglish(_ value: Bool) {
        KitConfig.english = value
        if english != value { english = value }
    }

    // MARK: Shell → page

    /// The person chose a row (sidebar, menu bar, ⌘1…⌘9).
    func choose(_ id: String) {
        restoreID = nil
        if id == MacSidebar.accountID { openAccount(); return }
        guard destinations.contains(where: { $0.id == id }) else { return }
        lifted = false
        if current != id { current = id }
        UserDefaults.standard.set(id, forKey: Self.lastKey)
        if !id.hasPrefix("n.") { bridge.run("window.__nativeShell && window.__nativeShell.dock(\(MacWeb.quote(id)))") }
    }

    /// Asked for by a shared screen («افتح التحكيم», a search hit) or a menu command.
    func open(_ id: String) { whenSignedIn { self.choose(id) } }

    func whenSignedIn(_ action: @escaping () -> Void) {
        if signedIn { action() } else { pending.append(action) }
    }

    /// «افتح في الويب»: the page of the same destination. A native-only screen has no page of its own: go to the page's home.
    func liftWeb() {
        if current?.hasPrefix("n.") ?? false, let target = active ?? webDestinations.first?.id { current = target }
        lifted = true
    }

    /// Back to the native screen (and a fresh reading: what was done in the page may have changed it).
    func lowerWeb() {
        lifted = false
        MizanNative.shared.pull()
    }

    /// The account sheet belongs to the page: show the page and open it there.
    func openAccount() {
        guard signedIn else { return }
        if hasNativeScreen { lifted = true }
        bridge.run("window.__nativeShell && window.__nativeShell.account()")
    }

    func openPageSearch() {
        guard signedIn, canSearch else { return }
        if hasNativeScreen { lifted = true }
        bridge.run("window.__nativeShell && window.__nativeShell.search()")
    }

    /// ⌘R: a new reading for the native screens; the page itself too when it is what is on screen.
    func refresh() {
        if screen == nil { bridge.reload() }
        MizanNative.shared.pull()
    }

    /// ⌘F: the search field of the screen on show; the page's find bar while the page is on show; else the search screen.
    func find() {
        if screen != nil, Self.focusToolbarSearch() { return }
        if screen == nil { bridge.findVisible = true; return }
        if destinations.contains(where: { $0.id == MizanScreen.search.destination }) {
            choose(MizanScreen.search.destination)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { _ = Self.focusToolbarSearch() }
        }
    }

    @discardableResult
    private static func focusToolbarSearch() -> Bool {
        guard let window = NSApp.keyWindow ?? NSApp.mainWindow,
              let item = window.toolbar?.items.compactMap({ $0 as? NSSearchToolbarItem }).first else { return false }
        item.beginSearchInteraction()
        return true
    }

    // MARK: Theme

    private var systemDark: Bool {
        // What «تلقائي» resolves to: the system's appearance, not the one the app is overriding with.
        UserDefaults.standard.string(forKey: "AppleInterfaceStyle")?.lowercased() == "dark"
    }

    /// Settings ▸ المظهر.
    func setTheme(_ mode: KitThemeMode) {
        store(mode)
        bridge.applyTheme(mode, systemDark: systemDark)
    }

    /// The person used the page's own picker: the window follows it.
    private func adoptPageTheme(_ pref: String?) {
        guard let pref else { return }
        let mode = KitThemeMode.from(pref)
        if mode != theme { store(mode) }
    }

    private func store(_ mode: KitThemeMode) {
        theme = mode
        UserDefaults.standard.set(mode.rawValue, forKey: Self.themeKey)
        applyAppearance()
    }

    func applyAppearance() {
        NSApp?.appearance = theme == .light ? NSAppearance(named: .aqua) : theme == .dark ? NSAppearance(named: .darkAqua) : nil
    }

    func label(for id: String?) -> String {
        guard let id else { return KitConfig.current.appName }
        return destinations.first { $0.id == id }?.label ?? KitConfig.current.appName
    }
}

// MARK: - Outside the window

/// On iPhone this feeds the widgets, Spotlight and the Live Activity. On the Mac it feeds the unread count on the Dock icon
/// and the menu bar's status (MacMenuBar.swift, the widget's own reading); both leave with the account.
@MainActor
final class MizanCompanion {
    static let shared = MizanCompanion()

    func update(_ data: MizanData, fresh: Bool = true, readAt: Date = Date()) {
        let unread = data.notifications?.unread ?? 0
        NSApp?.dockTile.badgeLabel = unread > 0 ? (unread > 99 ? "99+" : "\(unread)") : nil
        MacMenuStatus.shared.set(MizanBriefing.make(from: data, now: readAt))
    }

    func forget() {
        NSApp?.dockTile.badgeLabel = nil
        MacMenuStatus.shared.set(nil)
    }
}

// MARK: - Role names (the page's own wording)

enum MacRole {
    static func title(_ role: String?, english: Bool) -> String {
        let pair: (String, String)
        switch role ?? "" {
        case "participant": pair = ("متسابق", "Participant")
        case "judge": pair = ("محكّم", "Judge")
        case "head_judge": pair = ("رئيس لجنة التحكيم", "Head judge")
        case "comp_admin": pair = ("مدير المسابقة", "Competition manager")
        case "org_admin", "branch_admin", "storage_admin", "billing_admin": pair = ("إدارة الجهة", "Organization")
        case "ops_manager": pair = ("مركز العمليات", "Operations")
        case "super_admin": pair = ("غرفة القيادة", "Control tower")
        case "operator_owner", "operator_admin": pair = ("المشغّل", "Operator")
        case "guardian": pair = ("وليّ أمر", "Guardian")
        case "auditor": pair = ("مدقّق", "Auditor")
        case "support_agent": pair = ("الدعم", "Support")
        case "delegation_manager": pair = ("مدير الوفد", "Delegation")
        case "exception_host": pair = ("مكتب الاستثناءات", "Exception desk")
        default: pair = ("", "")
        }
        return english ? pair.1 : pair.0
    }
}
