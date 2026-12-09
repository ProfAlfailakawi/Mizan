import UIKit
import WebKit

/// Handoff: the page the person is on can be continued on their other device (or in Safari on the Mac).
/// Only the address travels (see KitContinuity.safeURL: same host, https, no query, route-like fragment).
/// Signed out, or on a page whose address names a secret: nothing is offered. No server, no App Group.
@MainActor
final class ShellContinuity {
    static let shared = ShellContinuity()
    private var observation: NSKeyValueObservation?
    private weak var watched: WKWebView?
    private var current: NSUserActivity?

    private var bundleID: String { Bundle.main.bundleIdentifier ?? "app" }

    /// Called whenever the page publishes to the shell (the web view exists by then).
    func pageChanged() {
        if let link = pendingLink, ShellModel.shared.bridge.webView != nil { pendingLink = nil; Self.assign(link) }
        if let web = ShellModel.shared.bridge.webView, web !== watched {
            watched = web
            observation = web.observe(\.url, options: [.new]) { [weak self] _, _ in
                Task { @MainActor in self?.refresh() }
            }
        }
        refresh()
    }

    func refresh() {
        let model = ShellModel.shared
        guard model.signedIn, let web = model.bridge.webView else { stop(); return }
        let title = model.active.map { model.label(for: $0) } ?? KitConfig.current.appName
        guard let next = KitContinuity.activity(bundleID: bundleID, title: title, page: web.url, base: KitConfig.current.baseURL) else { stop(); return }
        if current?.webpageURL == next.webpageURL, current?.title == next.title { return }
        current?.invalidate()
        current = next
        model.bridge.userActivity = next
        next.becomeCurrent()
    }

    func stop() {
        guard current != nil else { return }
        current?.invalidate()
        current = nil
        ShellModel.shared.bridge.userActivity = nil
    }

    /// The person continued this app's page from another device: open the same page once signed in.
    /// A link to the site tapped elsewhere (universal link, see firebase-hosting/.well-known/apple-app-site-association) opens
    /// in the web view as soon as the page is there, signed in or not: a certificate check (#verify) or a registration link is
    /// public, and the page itself decides what a signed-out visitor may see.
    func continueActivity(_ activity: NSUserActivity) -> Bool {
        let base = KitConfig.current.baseURL
        if let url = KitContinuity.incoming(activity, bundleID: bundleID, base: base) {
            ShellModel.shared.whenSignedIn { Self.assign(url) }
            return true
        }
        guard let url = KitContinuity.universalLink(activity, base: base) else { return false }
        if ShellModel.shared.bridge.webView != nil { Self.assign(url) } else { pendingLink = url }
        return true
    }

    /// A universal link that arrived before the web view existed (cold launch): opened on the page's first word to the shell.
    private var pendingLink: URL?

    private static func assign(_ url: URL) {
        // `literal` is a one-element JSON array holding the validated address.
        let literal = (try? JSONSerialization.data(withJSONObject: [url.absoluteString])).map { String(decoding: $0, as: UTF8.self) } ?? "[]"
        ShellModel.shared.bridge.webView?.evaluateJavaScript("window.location.assign(\(literal)[0])", completionHandler: nil)
    }
}
