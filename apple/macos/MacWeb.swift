import AppKit
import SwiftUI
import WebKit

// MARK: - The one web view of the Mac window
//
// Everything that has no native screen (sign-in, MFA, live judging, the Mushaf, practice recording, admin actions,
// printing, certificates) runs here, inside the same window, with the things a bare WKWebView does not give a site:
// JavaScript dialogs, file pickers, pop-up windows, downloads, printing, microphone/camera permission, and a
// navigation allowlist for the main frame. The rules themselves live in MacPolicy.swift (tested).

struct MacToast: Identifiable, Equatable {
    let id = UUID()
    var message: String
    var symbol = "checkmark.circle.fill"
    var isError = false
    /// A finished download: «إظهار في Finder».
    var file: URL?
}

@MainActor
final class MacWeb: NSObject, ObservableObject {
    static let shellHandler = "nativeShell"
    static let printHandler = "macPrint"

    @Published private(set) var loading = true
    @Published private(set) var progress: Double = 0
    /// The first page could not be loaded (offline, server down). Cleared by the next successful load.
    @Published private(set) var failure: KitError?
    @Published private(set) var canGoBack = false
    @Published private(set) var canGoForward = false
    @Published private(set) var pageURL: URL?
    @Published var popup: MacPopup?
    @Published var toast: MacToast?
    @Published var findVisible = false
    @Published private(set) var findMissed = false
    @Published private(set) var zoom: Double = 1

    private let view: WKWebView
    /// `MizanNative` (shared with iOS) reads the page through this.
    var webView: WKWebView? { view }
    /// Messages the page script posts for the shell (destinations, «ready», «data»).
    var onShellMessage: ((Any) -> Void)?

    private var observers: [NSKeyValueObservation] = []
    private var saveTargets: [ObjectIdentifier: URL] = [:]
    private var placement = ""
    /// A document of the site is on screen (so a later failed step keeps it instead of replacing it with an error).
    private var committed = false
    private var toastTask: Task<Void, Never>?

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        // A window opens only when the person asks for one (a click): never on a page's own initiative.
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.preferences.isElementFullscreenEnabled = true
        // No recitation (or any other sound) starts by itself: audio plays only after the person presses a control.
        config.mediaTypesRequiringUserActionForPlayback = .audio
        config.applicationNameForUserAgent = "MizanMac/" + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1")
        view = WKWebView(frame: .zero, configuration: config)
        super.init()

        let content = config.userContentController
        // The page learns it is inside the Mac app before any of its own scripts run (src/lib/appleNativeShell.ts).
        content.addUserScript(WKUserScript(source: "window.__mizanMacShell = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.addUserScript(WKUserScript(source: Self.printScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        content.addUserScript(WKUserScript(source: ShellPageScript.source.replacingOccurrences(of: "__PLACEMENT__", with: ""),
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(MacMessageProxy(self), name: MacWeb.shellHandler)
        content.add(MacMessageProxy(self), name: MacWeb.printHandler)

        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.allowsMagnification = true
        view.underPageBackgroundColor = NSColor(name: nil) { appearance in
            let dark = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            let (r, g, b) = KitColor.components(dark ? MizanMacBrand.backgroundDark : MizanMacBrand.backgroundLight)
            return NSColor(srgbRed: r, green: g, blue: b, alpha: 1)
        }
        #if DEBUG
        view.isInspectable = true
        #endif

        observers = [
            view.observe(\.estimatedProgress, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.progress = v.estimatedProgress } },
            view.observe(\.isLoading, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.loading = v.isLoading } },
            view.observe(\.canGoBack, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.canGoBack = v.canGoBack } },
            view.observe(\.canGoForward, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.canGoForward = v.canGoForward } },
            view.observe(\.url, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.pageURL = v.url } },
        ]
        loadHome()
    }

    // MARK: Loading

    func loadHome() {
        failure = nil
        view.load(URLRequest(url: MizanConfig.baseURL, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 45))
    }

    func reload() {
        if failure != nil || !committed { loadHome() } else { view.reload() }
    }

    func back() { if view.canGoBack { view.goBack() } }
    func forward() { if view.canGoForward { view.goForward() } }
    func openInBrowser() { NSWorkspace.shared.open(KitContinuity.safeURL(view.url, base: MizanConfig.baseURL) ?? MizanConfig.baseURL) }

    func setZoom(_ value: Double) {
        zoom = min(2.0, max(0.6, (value * 10).rounded() / 10))
        view.pageZoom = zoom
    }

    func run(_ js: String) { view.evaluateJavaScript(js, completionHandler: nil) }

    /// Where the page sits: "" (bare: signed out) or "split" (beside the native sidebar, which replaces the page's own dock).
    func place(_ next: String) {
        placement = next
        run("window.__nativeShell && window.__nativeShell.place(\(Self.quote(next)))")
    }

    static func quote(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        return String(String(decoding: data, as: UTF8.self).dropFirst().dropLast())
    }

    // MARK: Theme (the page's own contract: src/lib/mihrab-theme.ts and public/theme-boot.js)

    /// The Mac's choice (Settings ▸ المظهر) reaches the page the way its own picker does: the same storage key,
    /// the same root attribute, the same event. `systemDark` is what «تلقائي» resolves to right now.
    func applyTheme(_ mode: KitThemeMode, systemDark: Bool) {
        let dark = mode == .dark || (mode == .auto && systemDark)
        run("""
        (function (pref, dark) {
          try { var k = 'mizan.theme'; if (pref === 'auto') localStorage.removeItem(k); else localStorage.setItem(k, dark ? 'mihrab' : 'light'); } catch (e) {}
          var el = document.documentElement;
          if (dark) el.setAttribute('data-mizan-theme', 'mihrab'); else el.removeAttribute('data-mizan-theme');
          window.__themePref = pref;
          if (window.__nativeNav) window.__nativeNav.themePref = pref;
          try { window.dispatchEvent(new CustomEvent('mizan:theme', { detail: dark ? 'mihrab' : 'light' })); } catch (e) {}
          if (window.__nativeShell) window.__nativeShell.refresh();
        })(\(Self.quote(mode.rawValue)), \(dark ? "true" : "false"));
        """)
    }

    // MARK: Find in page (⌘F while the page is on screen)

    func find(_ text: String, backwards: Bool = false) {
        let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { findMissed = false; return }
        let config = WKFindConfiguration()
        config.backwards = backwards
        config.wraps = true
        config.caseSensitive = false
        view.find(query, configuration: config) { [weak self] result in
            Task { @MainActor in self?.findMissed = !result.matchFound }
        }
    }

    func closeFind() {
        findVisible = false
        findMissed = false
        run("window.getSelection && window.getSelection().removeAllRanges()")
        view.window?.makeFirstResponder(view)
    }

    // MARK: Printing

    /// `window.print()` has no effect in a bare WKWebView on the Mac: the page's call is routed to the system print panel.
    private static let printScript = """
    (function () {
      var h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.macPrint;
      if (!h) return;
      window.print = function () { try { h.postMessage('print'); } catch (e) {} };
    })();
    """

    func printPage(_ target: WKWebView? = nil) {
        MacPrinter.print(target ?? view)
    }

    fileprivate func printRequested(_ message: WKScriptMessage) {
        guard let source = message.webView else { return }
        if message.frameInfo.isMainFrame { MacPrinter.print(source); return }
        // A document the page wrote into a hidden frame: print that document, not the page around it.
        let base = message.frameInfo.request.url.flatMap { MacPolicy.isAppHost($0) ? $0 : nil } ?? MizanConfig.baseURL
        source.evaluateJavaScript("document.documentElement.outerHTML", in: message.frameInfo, in: .page) { result in
            guard case .success(let any) = result, let html = any as? String else { return }
            Task { @MainActor in MacPrinter.print(html: html, baseURL: base, window: source.window) }
        }
    }

    // MARK: Toast

    func show(_ toast: MacToast) {
        toastTask?.cancel()
        self.toast = toast
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: toast.file == nil ? 4_000_000_000 : 8_000_000_000)
            guard !Task.isCancelled else { return }
            if self?.toast?.id == toast.id { self?.toast = nil }
        }
    }

    // MARK: Messages

    fileprivate func received(_ message: WKScriptMessage) {
        switch message.name {
        case MacWeb.shellHandler:
            // Only the window's own page speaks for the shell: never a frame, never a pop-up.
            guard message.frameInfo.isMainFrame, message.webView === view else { return }
            onShellMessage?(message.body)
        case MacWeb.printHandler:
            printRequested(message)
        default:
            break
        }
    }
}

/// The content controller keeps its handlers alive; this keeps it from keeping the model alive too.
private final class MacMessageProxy: NSObject, WKScriptMessageHandler {
    weak var owner: MacWeb?
    init(_ owner: MacWeb) { self.owner = owner }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated { owner?.received(message) }
    }
}

// MARK: - Navigation

extension MacWeb: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        if action.shouldPerformDownload { return (.download, preferences) }
        let url = action.request.url
        guard let target = action.targetFrame else {
            // A new window: `createWebViewWith` decides between a sheet in this window and the browser.
            return (MacPolicy.popup(for: url) == .cancel ? .cancel : .allow, preferences)
        }
        switch MacPolicy.navigation(to: url, isMainFrame: target.isMainFrame) {
        case .allow:
            return (.allow, preferences)
        case .external:
            if let url { NSWorkspace.shared.open(url) }
            return (.cancel, preferences)
        case .cancel:
            return (.cancel, preferences)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        if MacPolicy.isAttachment(contentDisposition: disposition) || !response.canShowMIMEType { return .download }
        return .allow
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        committed = true
        failure = nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        failure = nil
        // A reload starts bare again: tell the new document where it sits.
        if !placement.isEmpty { place(placement) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        committed = false
        loadHome()
    }

    private func failed(_ error: Error) {
        let ns = error as NSError
        // Not failures: a navigation we cancelled ourselves, or one that became a download (WebKit 102).
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        if ns.domain == "WebKitErrorDomain" && ns.code == 102 { return }
        // Only when there is no page on screen to keep: a failed step inside a working page is the page's to report.
        if !committed { failure = KitAPI.classify(error) }
    }
}

// MARK: - Dialogs, file pickers, pop-ups, capture

extension MacWeb: WKUIDelegate {
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await MacDialogs.alert(message, for: webView)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await MacDialogs.confirm(message, for: webView)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        await MacDialogs.prompt(prompt, defaultText: defaultText, for: webView)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        await MacDialogs.open(parameters, for: webView)
    }

    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        // The site's own pages only. macOS still asks the person itself the first time (microphone / camera privacy).
        MacPolicy.allowsCapture(scheme: origin.protocol, host: origin.host, isMainFrame: frame.isMainFrame) ? .grant : .deny
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        switch MacPolicy.popup(for: action.request.url) {
        case .sheet:
            // A real child web view (the page keeps its `window.opener` link to it), shown as a sheet of this window.
            let child = MacPopup(configuration: configuration, owner: self)
            popup?.close()
            popup = child
            return child.webView
        case .external:
            if let url = action.request.url { NSWorkspace.shared.open(url) }
            return nil
        case .cancel:
            return nil
        }
    }
}

// MARK: - Downloads (to the place the person picks; Downloads by default)

extension MacWeb: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let panel = NSSavePanel()
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.nameFieldStringValue = MacPolicy.safeFilename(suggestedFilename)
        panel.canCreateDirectories = true
        panel.title = KitConfig.say("حفظ الملف", "Save File")
        panel.prompt = KitConfig.say("حفظ", "Save")
        let answer: NSApplication.ModalResponse
        if let window = view.window ?? NSApp.keyWindow { answer = await panel.beginSheetModal(for: window) } else { answer = await panel.begin() }
        guard answer == .OK, let url = panel.url else { return nil }
        // The panel already asked before replacing; WebKit refuses to write over an existing file.
        try? FileManager.default.removeItem(at: url)
        saveTargets[ObjectIdentifier(download)] = url
        return url
    }

    func downloadDidFinish(_ download: WKDownload) {
        let url = saveTargets.removeValue(forKey: ObjectIdentifier(download))
        show(MacToast(message: KitConfig.say("تم التنزيل", "Downloaded") + (url.map { " — " + $0.lastPathComponent } ?? ""),
                      symbol: "arrow.down.circle.fill", file: url))
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        saveTargets.removeValue(forKey: ObjectIdentifier(download))
        if (error as NSError).code == NSURLErrorCancelled { return }
        show(MacToast(message: KitConfig.say("تعذّر تنزيل الملف. أعد المحاولة.", "The file could not be downloaded. Try again."),
                      symbol: "exclamationmark.triangle.fill", isError: true))
    }
}

// MARK: - JavaScript dialogs and file pickers, as sheets of the window

@MainActor
enum MacDialogs {
    private static func window(of webView: WKWebView) -> NSWindow? { webView.window ?? NSApp.keyWindow ?? NSApp.mainWindow }

    private static func run(_ alert: NSAlert, for webView: WKWebView) async -> NSApplication.ModalResponse {
        // A sheet already up on the window (a second dialog in a row) would make this one wait: fall back to app-modal.
        if let window = window(of: webView), window.attachedSheet == nil { return await alert.beginSheetModal(for: window) }
        return alert.runModal()
    }

    private static func make(_ message: String) -> NSAlert {
        let alert = NSAlert()
        alert.messageText = KitConfig.current.appName
        alert.informativeText = message
        alert.icon = NSApp.applicationIconImage
        return alert
    }

    static func alert(_ message: String, for webView: WKWebView) async {
        let alert = make(message)
        alert.addButton(withTitle: KitConfig.say("حسنًا", "OK"))
        _ = await run(alert, for: webView)
    }

    static func confirm(_ message: String, for webView: WKWebView) async -> Bool {
        let alert = make(message)
        alert.addButton(withTitle: KitConfig.say("موافق", "OK"))
        alert.addButton(withTitle: KitConfig.say("إلغاء", "Cancel"))
        return await run(alert, for: webView) == .alertFirstButtonReturn
    }

    static func prompt(_ message: String, defaultText: String?, for webView: WKWebView) async -> String? {
        let alert = make(message)
        let field = NSTextField(string: defaultText ?? "")
        field.frame = NSRect(x: 0, y: 0, width: 320, height: 24)
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle: KitConfig.say("موافق", "OK"))
        alert.addButton(withTitle: KitConfig.say("إلغاء", "Cancel"))
        return await run(alert, for: webView) == .alertFirstButtonReturn ? field.stringValue : nil
    }

    static func open(_ parameters: WKOpenPanelParameters, for webView: WKWebView) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        panel.prompt = KitConfig.say("اختيار", "Choose")
        let answer: NSApplication.ModalResponse
        if let window = window(of: webView), window.attachedSheet == nil { answer = await panel.beginSheetModal(for: window) } else { answer = await panel.begin() }
        return answer == .OK ? panel.urls : nil
    }
}

// MARK: - A pop-up window of the page, as a sheet

/// `window.open` of one of the site's own pages (a print preview, a verification page, the organization sign-in
/// round trip). The page gets a real window object back, and the sheet closes when the page closes it.
@MainActor
final class MacPopup: NSObject, ObservableObject, Identifiable, WKNavigationDelegate, WKUIDelegate {
    let id = UUID()
    let webView: WKWebView
    @Published private(set) var title = ""
    @Published private(set) var host = ""
    @Published private(set) var secure = true
    @Published private(set) var loading = true
    private weak var owner: MacWeb?
    private var observers: [NSKeyValueObservation] = []

    init(configuration: WKWebViewConfiguration, owner: MacWeb) {
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 900, height: 660), configuration: configuration)
        self.owner = owner
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        observers = [
            webView.observe(\.title, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.title = v.title ?? "" } },
            webView.observe(\.isLoading, options: [.new]) { [weak self] v, _ in Task { @MainActor in self?.loading = v.isLoading } },
            webView.observe(\.url, options: [.new]) { [weak self] v, _ in
                Task { @MainActor in self?.host = v.url?.host ?? ""; self?.secure = v.url?.scheme != "http" }
            },
        ]
    }

    func close() {
        webView.stopLoading()
        if owner?.popup === self { owner?.popup = nil }
    }

    func openInBrowser() {
        if let url = webView.url, url.scheme == "https" { NSWorkspace.shared.open(url) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        if action.shouldPerformDownload { return (.download, preferences) }
        guard let target = action.targetFrame else { return (.allow, preferences) }
        if !target.isMainFrame { return (.allow, preferences) }
        switch MacPolicy.popupNavigation(to: action.request.url) {
        case .allow: return (.allow, preferences)
        case .external:
            if let url = action.request.url { NSWorkspace.shared.open(url) }
            return (.cancel, preferences)
        case .cancel: return (.cancel, preferences)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        return MacPolicy.isAttachment(contentDisposition: disposition) || !response.canShowMIMEType ? .download : .allow
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = owner }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = owner }

    /// A window opened from the sheet stays in the sheet (one level is enough for a sign-in round trip).
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if MacPolicy.popupNavigation(to: action.request.url) == .allow, action.request.url != nil { webView.load(action.request) }
        return nil
    }

    func webViewDidClose(_ webView: WKWebView) { close() }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await MacDialogs.alert(message, for: webView)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await MacDialogs.confirm(message, for: webView)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        await MacDialogs.prompt(prompt, defaultText: defaultText, for: webView)
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        await MacDialogs.open(parameters, for: webView)
    }
    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        MacPolicy.allowsCapture(scheme: origin.protocol, host: origin.host, isMainFrame: frame.isMainFrame) ? .grant : .deny
    }
}

// MARK: - Printing

@MainActor
enum MacPrinter {
    /// Kept until the next job: an off-screen document being printed must outlive the call that started it.
    private static var job: HTMLJob?

    static func info() -> NSPrintInfo {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.horizontalPagination = .fit
        info.verticalPagination = .automatic
        info.isHorizontallyCentered = true
        info.isVerticallyCentered = false
        info.topMargin = 28; info.bottomMargin = 28; info.leftMargin = 28; info.rightMargin = 28
        return info
    }

    static func print(_ webView: WKWebView, window: NSWindow? = nil) {
        let operation = webView.printOperation(with: info())
        operation.showsPrintPanel = true
        operation.showsProgressPanel = true
        // Without a frame the operation's view has no size and the panel shows an empty page.
        operation.view?.frame = webView.bounds.isEmpty ? NSRect(x: 0, y: 0, width: 794, height: 1123) : webView.bounds
        if let window = window ?? webView.window ?? NSApp.keyWindow {
            operation.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
        } else {
            operation.run()
        }
    }

    /// A document the page handed over as HTML (a hidden print frame): rendered off screen with JavaScript off, then printed.
    static func print(html: String, baseURL: URL, window: NSWindow?) {
        job = HTMLJob(html: html, baseURL: baseURL, window: window)
    }

    private final class HTMLJob: NSObject, WKNavigationDelegate {
        let webView: WKWebView
        weak var window: NSWindow?
        init(html: String, baseURL: URL, window: NSWindow?) {
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.defaultWebpagePreferences.allowsContentJavaScript = false
            webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 794, height: 1123), configuration: config)
            self.window = window
            super.init()
            webView.navigationDelegate = self
            webView.loadHTMLString(html, baseURL: baseURL)
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // A breath for web fonts to settle before the pages are laid out.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [self] in MacPrinter.print(webView, window: window) }
        }
    }
}
