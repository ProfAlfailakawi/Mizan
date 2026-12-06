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
            success: ("#2E7D5B", "#86C6A8"), warning: ("#9A6200", "#E0B15A"),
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
                guard let json = try await Self.readPage(), let d = MizanData.decode(json), d.snapshot != nil else { throw KitError.offline }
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
        MizanCompanion.shared.update(d)
    }

    // MARK: Page

    @MainActor
    private static func readPage() async throws -> String? {
        guard let web = ShellModel.shared.bridge.webView else { throw KitError.offline }
        do {
            let any = try await web.callAsyncJavaScript("return window.__nativeData ? JSON.stringify(window.__nativeData) : null;",
                                                        arguments: [:], in: nil, contentWorld: .page)
            return any as? String
        } catch { throw KitError.offline }
    }

    /// The two actions the page allows (`NATIVE_DATA_ACTIONS` in nativeData.ts): reading a notification. Nothing else.
    static let allowedActions = MizanNativeActions.allowed

    @discardableResult
    func perform(_ action: String, argument: String? = nil) async -> Bool {
        guard Self.allowedActions.contains(action), let web = ShellModel.shared.bridge.webView else { return false }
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
