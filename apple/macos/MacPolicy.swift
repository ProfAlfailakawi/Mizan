import Foundation

// MARK: - What the Mac window lets its web view do (pure rules; tested in apple/NativeTests)
//
// Foundation only. The web view's delegates (MacWeb.swift) ask these functions and do what they answer, so the
// rules that matter for safety (where the main frame may go, who may use the microphone, what a file is called)
// are decided in one small, tested place.

enum MacPolicy {
    /// The site itself.
    static let appHost = "mizan-quran.web.app"
    /// Hosts the MAIN FRAME may show inside the window: the site, and the Firebase Auth handler it uses for the
    /// organization sign-in round trip. Sub-resources, XHR and frames are governed by the site's own CSP, not here.
    static let mainFrameHosts: Set<String> = [appHost, "mizan-f2ce3.firebaseapp.com"]
    /// Schemes handed to the system (Mail, FaceTime, Messages, Maps…).
    static let systemSchemes: Set<String> = ["mailto", "tel", "sms", "facetime", "facetime-audio", "maps"]

    enum Navigation: Equatable {
        /// Load it in this web view.
        case allow
        /// Not ours: open in the person's default browser (or the system app for the scheme).
        case external
        /// Neither shown nor handed over.
        case cancel
    }

    static func isAppHost(_ url: URL?) -> Bool {
        guard let url, url.scheme?.lowercased() == "https", let host = url.host?.lowercased() else { return false }
        return mainFrameHosts.contains(host)
    }

    /// The allowlist is for main-frame navigations only. A frame inside the page (the Firebase auth iframe, an
    /// embedded document) is the site's own business and its CSP's; blocking those here broke sign-in before.
    static func navigation(to url: URL?, isMainFrame: Bool) -> Navigation {
        guard let url, let scheme = url.scheme?.lowercased() else { return .cancel }
        switch scheme {
        case "about":
            return .allow
        case "blob", "data":
            // The page's own generated documents; never a place to navigate the window to from outside.
            return isMainFrame ? .cancel : .allow
        case "https":
            if !isMainFrame { return .allow }
            return isAppHost(url) ? .allow : .external
        case "http":
            // No ATS exception: plain http never loads here. A link the person followed goes to their browser.
            return isMainFrame ? .external : .cancel
        default:
            return systemSchemes.contains(scheme) && isMainFrame ? .external : .cancel
        }
    }

    enum Popup: Equatable {
        /// A real child web view in a sheet of the same window (print previews, the sign-in round trip).
        case sheet
        case external
        case cancel
    }

    /// `window.open` / `target=_blank`. The site's own pages (and the blank window it writes a document into) open
    /// in a sheet; anything else is somebody else's site and belongs in the browser.
    static func popup(for url: URL?) -> Popup {
        guard let url, !url.absoluteString.isEmpty else { return .sheet }
        guard let scheme = url.scheme?.lowercased() else { return .cancel }
        switch scheme {
        case "about": return .sheet
        case "blob": return .sheet
        case "https": return isAppHost(url) ? .sheet : .external
        case "http": return .external
        default: return systemSchemes.contains(scheme) ? .external : .cancel
        }
    }

    /// A popup sheet shares the window's web configuration (its message handlers included), so its main frame is
    /// held to the same list as the window: the site and its Firebase Auth handler. Any other site, an identity
    /// provider included, opens in the person's default browser instead, never inside the app.
    static func popupNavigation(to url: URL?) -> Navigation {
        guard let url, let scheme = url.scheme?.lowercased() else { return .cancel }
        switch scheme {
        case "about", "blob": return .allow
        case "https": return isAppHost(url) ? .allow : .external
        case "http": return .external
        default: return systemSchemes.contains(scheme) ? .external : .cancel
        }
    }

    /// The microphone (recitation practice) and the camera (the gate's QR scan) are for the site's own pages only.
    static func allowsCapture(scheme: String, host: String, isMainFrame: Bool) -> Bool {
        isMainFrame && scheme.lowercased() == "https" && host.lowercased() == appHost
    }

    /// A page message (print) is answered only from the main frame of the window's own web view, on the site
    /// itself over https: never from a frame inside the page, a popup sheet, or another origin.
    static func acceptsMessage(isMainFrame: Bool, fromMainView: Bool, scheme: String, host: String) -> Bool {
        isMainFrame && fromMainView && scheme.lowercased() == "https" && host.lowercased() == appHost
    }

    /// A file name that is safe to offer in the save panel: no path, no hidden file, never empty.
    static func safeFilename(_ suggested: String, fallback: String = "mizan-download") -> String {
        var name = suggested.replacingOccurrences(of: "\\", with: "/")
        name = name.split(separator: "/").last.map(String.init) ?? ""
        name = name.components(separatedBy: CharacterSet.controlCharacters).joined()
        name = name.replacingOccurrences(of: ":", with: "-").trimmingCharacters(in: .whitespacesAndNewlines)
        while name.hasPrefix(".") { name.removeFirst() }
        if name.isEmpty { return fallback }
        if name.count > 200 {
            let ext = (name as NSString).pathExtension
            let stem = String((name as NSString).deletingPathExtension.prefix(180))
            name = ext.isEmpty || ext.count > 12 ? stem : stem + "." + ext
        }
        return name
    }

    /// `Content-Disposition: attachment` means «save», whatever the type.
    static func isAttachment(contentDisposition: String?) -> Bool {
        guard let v = contentDisposition?.trimmingCharacters(in: .whitespaces).lowercased() else { return false }
        return v.hasPrefix("attachment")
    }
}

// MARK: - The sidebar (pure)

/// One row of the Mac sidebar: a destination the page published, or one of the shell's read-only screens (`n.*`).
struct ShellNavItem: Identifiable, Hashable {
    let id: String
    let label: String
    let badge: Int
    var symbol: String = "square.grid.2x2"
    var group: String = ""
}

enum MacSidebar {
    static let accountID = "__account"

    /// The page's destinations in the page's order, then the role's read-only native screens, grouped as on iPad.
    /// Signed out (the page published nothing) there is nothing to list: no invented sections.
    static func merge(web: [ShellNavItem], role: String?, unread: Int) -> [ShellNavItem] {
        guard !web.isEmpty else { return [] }
        var merged = web
        for screen in MizanScreen.extras(for: role) where !merged.contains(where: { $0.id == screen.destination }) {
            merged.append(ShellNavItem(id: screen.destination, label: screen.title,
                                       badge: screen == .alerts ? unread : 0, symbol: screen.symbol,
                                       group: screen == .judgePanel ? "التحكيم"
                                            : [.orgOverview, .orgParticipants, .orgResults].contains(screen) ? "المسابقة" : "الأدوات"))
        }
        return merged
    }

    static func grouped(_ list: [ShellNavItem]) -> [(title: String, items: [ShellNavItem])] {
        var out: [(title: String, items: [ShellNavItem])] = []
        for item in list {
            if let i = out.firstIndex(where: { $0.title == item.group }) { out[i].items.append(item) }
            else { out.append((item.group, [item])) }
        }
        return out
    }

    /// What the page posts (`dock`): rows without an id (or repeating one) are dropped, everything else has a default.
    static func items(fromDock dock: Any?) -> [ShellNavItem] {
        var seen = Set<String>()
        return (dock as? [[String: Any]] ?? []).compactMap { d in
            guard let id = d["id"] as? String, !id.isEmpty, seen.insert(id).inserted else { return nil }
            return ShellNavItem(id: id, label: (d["label"] as? String) ?? id, badge: (d["badge"] as? Int) ?? 0,
                                symbol: (d["symbol"] as? String) ?? "square.grid.2x2", group: (d["group"] as? String) ?? "")
        }
    }

    /// The section to come back to at the next launch: only one that still exists for this account.
    static func restorable(_ saved: String?, among list: [ShellNavItem]) -> String? {
        guard let saved, !saved.isEmpty, saved != accountID, list.contains(where: { $0.id == saved }) else { return nil }
        return saved
    }

    /// ⌘1…⌘9.
    static func shortcuts(_ list: [ShellNavItem]) -> [(key: Character, item: ShellNavItem)] {
        Array(list.prefix(9)).enumerated().map { (Character("\($0.offset + 1)"), $0.element) }
    }
}
