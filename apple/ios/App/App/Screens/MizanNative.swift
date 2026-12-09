import SwiftUI
import WebKit
import Combine

// MARK: - Mizan's identity for the shared kit

enum MizanConfig {
    /// The address the web view loads (capacitor.config.json `server.url`).
    static let baseURL: URL = {
        if let url = Bundle.main.url(forResource: "capacitor.config", withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let s = (o["server"] as? [String: Any])?["url"] as? String, let u = URL(string: s) { return u }
        return URL(string: "https://mizan-quran.web.app")!
    }()

    /// Call once at launch, before anything reads `KitConfig.current` or `KitTheme`.
    /// The colours are the shell's own (Assets ShellAccent/ShellBackground) and the page's tokens (index.css), not new ones.
    static func install() {
        KitConfig.current = KitConfig(
            appName: "ميزان", baseURL: baseURL,
            accentLight: "#0F5C4A", accentDark: "#C9A961",
            backgroundLight: "#F7F5EF", backgroundDark: "#0F1A16", cacheNamespace: "mizan")
        KitTheme.palette = KitPalette(
            surface: ("#FFFEFB", "#16241E"), surfaceRaised: ("#EFEDE7", "#1D2D26"),
            separator: ("#DCDAD2", "#2B3C34"),
            textPrimary: ("#171B18", "#ECE6D6"), textSecondary: ("#5E655F", "#A9B2AC"),
            success: ("#276B4E", "#86C6A8"), warning: ("#855400", "#E0B15A"),
            danger: ("#B3261E", "#F0867F"), info: ("#2F5F8A", "#8FBCE0"))
    }
}

// MARK: - The data the page publishes, as the native screens see it

/// The page (not a second network stack) is the only reader of Firestore and of the server: it holds the
/// Firebase session, so the app never learns a token and signing in, MFA and passkeys stay where they are.
/// The page publishes a read-only snapshot (`window.__nativeData`, see src/native/nativeData.ts); this
/// object reads it, keeps the last good reading on disk for the person it belongs to, and offers the
/// two closed, safe actions the page allows (mark a notification read).
@MainActor
final class MizanNative: ObservableObject {
    static let shared = MizanNative()

    let store: KitStore
    let resource = KitResource<MizanData>()
    /// Who the page says is signed in (changes when another person signs in; the cache follows).
    @Published private(set) var role: String?
    @Published private(set) var account: String?
    @Published var actionError: String?
    private var pulling: Task<Void, Never>?
    private var bag = Set<AnyCancellable>()

    var data: MizanData? { resource.value }
    var snapshot: MizanSnapshot? { resource.value?.snapshot }
    var notifications: MizanNotifications { resource.value?.notifications ?? MizanNotifications() }
    var unread: Int { notifications.unread }

    init() {
        MizanConfig.install()
        store = KitStore(namespace: KitConfig.current.cacheNamespace)
        // The widgets and Spotlight follow every new reading.
        resource.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] _ in
            Task { @MainActor in self?.readingChanged() }
        }.store(in: &bag)
        // A person who closed the app offline still sees their last reading: the page's
        // first publication re-opens the same folder (identity is set from it).
        if let last = UserDefaults.standard.string(forKey: Self.lastAccountKey) { store.identity = last; account = last }
    }

    private var inFlight = Set<String>()
    private static let lastAccountKey = "mizan.native.lastAccount"

    /// The page announced new data (or the person pulled to refresh): read it and settle.
    func pull(force: Bool = true) {
        pulling?.cancel()
        pulling = Task { [weak self] in
            guard let self else { return }
            // The page may have switched person since the last reading: identity first.
            if let json = try? await Self.readPage(), let d = MizanData.decode(json), let snap = d.snapshot, !snap.account.isEmpty {
                self.adopt(account: snap.account, role: snap.role)
            }
            await self.resource.load(key: "data", store: self.store, force: force) {
                guard let json = try await Self.readPage() else { throw await Self.pageNotReady() }
                guard let d = MizanData.decode(json), d.snapshot != nil else {
                    throw KitError.server(0, "وصلت من الصفحة بيانات لم يستطع التطبيق قراءتها. حدّث الشاشة بعد لحظات.")
                }
                return d
            }
        }
    }

    private func adopt(account next: String, role nextRole: String) {
        if account != next {
            // Someone else is signed in: nothing of the previous person stays on disk or in the widget.
            if let old = account, old != next { store.erase() }
            account = next
            store.identity = next
            UserDefaults.standard.set(next, forKey: Self.lastAccountKey)
        }
        if role != nextRole { role = nextRole }
    }

    /// Signed out: no folder, no role, no outside copy.
    func signedOut() {
        guard account != nil || role != nil else { return }
        store.erase()
        store.identity = nil
        account = nil
        role = nil
        UserDefaults.standard.removeObject(forKey: Self.lastAccountKey)
        MizanCompanion.shared.forget()
    }

    private func readingChanged() {
        guard let d = resource.value else { return }
        // A reading shown from the offline cache is not an event: it never starts or changes a Live Activity.
        var fresh = true
        var readAt = Date()
        if case .loaded(_, let stale, let savedAt) = resource.state { fresh = !stale; readAt = savedAt ?? readAt }
        MizanCompanion.shared.update(d, fresh: fresh, readAt: readAt)
    }

    // MARK: Page

    @MainActor
    private static func readPage() async throws -> String? {
        guard let web = ShellModel.shared.bridge.webView else { throw KitError.server(0, "الصفحة لم تُفتح بعد. انتظر لحظة ثم حدّث.") }
        do {
            let any = try await web.callAsyncJavaScript("return window.__nativeData ? JSON.stringify(window.__nativeData) : null;",
                                                        arguments: [:], in: nil, contentWorld: .page)
            return any as? String
        } catch { throw KitError.server(0, "تعذّرت قراءة الصفحة الآن. حدّث بعد لحظات.") }
    }

    /// The page has published nothing yet: offline only when the page itself says the device is; otherwise it is simply not ready.
    @MainActor
    private static func pageNotReady() async -> KitError {
        if let web = ShellModel.shared.bridge.webView,
           let online = try? await web.callAsyncJavaScript("return navigator.onLine;", arguments: [:], in: nil, contentWorld: .page) as? Bool, online == false {
            return .offline
        }
        return .server(0, "الصفحة لم تنشر بياناتها بعد. انتظر لحظة ثم حدّث.")
    }

    /// The two actions the page allows (`NATIVE_DATA_ACTIONS` in nativeData.ts): reading a notification. Nothing else.
    static let allowedActions = MizanNativeActions.allowed

    @discardableResult
    func perform(_ action: String, argument: String? = nil) async -> Bool {
        guard Self.allowedActions.contains(action), let web = ShellModel.shared.bridge.webView else { return false }
        // A double tap while the same action is still running does nothing (reading a notification is idempotent, but one request is enough).
        let flight = action + "|" + (argument ?? "")
        guard !inFlight.contains(flight) else { return false }
        inFlight.insert(flight); defer { inFlight.remove(flight) }
        actionError = nil
        do {
            let ok = try await web.callAsyncJavaScript(
                "const a = window.__nativeDataActions; if (a && typeof a[name] === 'function') { await a[name](arg); return true; } return false;",
                arguments: ["name": action, "arg": argument ?? NSNull()], in: nil, contentWorld: .page)
            if (ok as? Bool) == true {
                KitHaptics.success()
                try? await Task.sleep(nanoseconds: 600_000_000)
                pull()
                return true
            }
        } catch {}
        actionError = "تعذّر إكمال الطلب. جرّب من الويب."
        KitHaptics.error()
        return false
    }
}

// MARK: - The page script (read the web's own destinations; press its own controls)

/// One script for the iPhone/iPad shell (NativeShell.swift) and the Mac app (apple/macos): it reads what the page
/// publishes (`window.__nativeNav`, `window.__nativeData`) and posts it to the `nativeShell` message handler.
/// `__PLACEMENT__` is replaced by where the page sits ("" bare, "tabs", "stack", "split").
enum ShellPageScript {
    // CSS: only hides the web dock the native chrome now provides, and only while
    // the page is inside the native shell (html[data-native-shell]).
    static let source = #"""
    (function () {
      if (window.__nativeShell) return;
      var MH = window.webkit && window.webkit.messageHandlers;
      if (!MH || !MH.nativeShell) return;
      var root = document.documentElement;
      // The web app publishes its own destinations (src/native/nativeNav.ts):
      //   window.__nativeNav = { items:[{id,label,badge,symbol,tab,group}], active, themePref, search }
      //   window.__nativeNavActions = { open(id), account(), search() }
      // and fires 'native-nav' whenever they change. Signed out (or a role that gets no
      // native chrome) = no items: the page is shown bare.
      var STYLE = ["nav.mz-el-mnav"];
      function ensureStyle() {
        if (document.getElementById('native-shell-style')) return;
        var s = document.createElement('style');
        s.id = 'native-shell-style';
        s.textContent = STYLE.map(function (sel) { return 'html[data-native-shell] ' + sel + '{display:none!important}'; }).join('\n');
        (document.head || root).appendChild(s);
      }
      function place(p) {
        if (p) root.setAttribute('data-native-shell', p); else root.removeAttribute('data-native-shell');
        try { window.dispatchEvent(new CustomEvent('native-shell-place', { detail: p || '' })); } catch (e) {}
        schedule();
      }
      function read() {
        var n = window.__nativeNav || {};
        var items = Array.isArray(n.items) ? n.items : [];
        return { dock: items.map(function (i) { return { id: String(i.id), label: String(i.label || i.id), badge: Number(i.badge) || 0,
                   symbol: String(i.symbol || 'square.grid.2x2'), tab: !!i.tab, group: String(i.group || '') }; }),
                 active: items.length ? (n.active || null) : null,
                 themePref: n.themePref || null, search: !!n.search,
                 lang: String(root.getAttribute('lang') || '') };
      }
      var last = '', timer = 0;
      function send() {
        timer = 0;
        var json = JSON.stringify(read());
        if (json === last) return;
        last = json;
        post(JSON.parse(json));
      }
      function schedule() { if (!timer) timer = setTimeout(send, 80); }
      function post(msg) { try { MH.nativeShell.postMessage(msg); } catch (e) {} }
      function watchReady() {
        var tries = 0;
        (function look() {
          var r = document.getElementById('root') || document.body;
          if (r && r.firstElementChild && r.textContent.trim().length > 0) {
            requestAnimationFrame(function () { requestAnimationFrame(function () { post({ kind: 'ready' }); }); });
            return;
          }
          if (++tries < 300) setTimeout(look, 100); else post({ kind: 'ready' });
        })();
      }
      // The page's read-only snapshot for the native screens (src/native/nativeData.ts): only a ping is
      // posted; the shell reads window.__nativeData itself, so a large reading never rides the message.
      var dataTimer = 0;
      function dataPing() {
        if (dataTimer) return;
        dataTimer = setTimeout(function () { dataTimer = 0; post({ kind: 'data' }); }, 150);
      }
      function act(name, arg) { var a = window.__nativeNavActions; if (a && typeof a[name] === 'function') { a[name](arg); schedule(); } }
      window.__nativeShell = {
        place: place,
        dock: function (id) { act('open', id); },
        search: function () { act('search'); },
        account: function () { act('account'); },
        refresh: function () { last = ''; schedule(); }
      };
      function start() {
        ensureStyle();
        place('__PLACEMENT__');
        window.addEventListener('native-nav', schedule);
        window.addEventListener('native-data', dataPing);
        if (window.__nativeData) dataPing();
        window.addEventListener('storage', schedule);
        schedule();
        watchReady();
      }
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    })();
    """#
}
