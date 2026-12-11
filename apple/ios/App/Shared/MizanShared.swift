import Foundation
import Security
import SwiftUI

// MARK: - Shared between the app and its widget extension
//
// No App Group: that capability cannot be registered through the App Store Connect API. The app and the widget
// extension share one keychain access group instead; its `$(AppIdentifierPrefix)` form is covered by the team
// wildcard that every automatic profile already carries, so no portal registration is needed.

enum MizanShared {
    static let account = "briefing"
    static let service = "com.dralfailakawi.mizan.shared"

    /// Resolved from Info.plist (`$(AppIdentifierPrefix)` is expanded at build time). Nil in unsigned builds.
    static var accessGroup: String? {
        guard let g = Bundle.main.object(forInfoDictionaryKey: "MizanSharedKeychainGroup") as? String,
              !g.isEmpty, !g.contains("$(") else { return nil }
        return g
    }

    private static func query() -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: account]
        if let g = accessGroup { q[kSecAttrAccessGroup as String] = g }
        return q
    }

    static func readBriefing() -> MizanBriefing? {
        var q = query()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        let d = JSONDecoder(); d.dateDecodingStrategy = .secondsSince1970
        return try? d.decode(MizanBriefing.self, from: data)
    }

    static func writeBriefing(_ b: MizanBriefing) {
        let e = JSONEncoder(); e.dateEncodingStrategy = .secondsSince1970
        guard let data = try? e.encode(b) else { return }
        let update: [String: Any] = [kSecValueData as String: data]
        if SecItemUpdate(query() as CFDictionary, update as CFDictionary) == errSecItemNotFound {
            var add = query()
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(add as CFDictionary, nil)
        }
    }

    static func clear() { SecItemDelete(query() as CFDictionary) }
}

#if canImport(ActivityKit) && os(iOS)
import ActivityKit

/// Shared by the app (which starts it) and the widget extension (which draws it).
@available(iOS 16.1, *)
struct MizanLiveAttributes: ActivityAttributes {
    typealias ContentState = MizanLiveState
    /// "participant" or "judge": only for telling the two kinds of card apart.
    var role: String
    /// One live card per key (`participant:<id>` or `judge`). Optional: a card of an older build has none.
    var key: String? = nil
    /// Only on a card the server started: the one-time code the app registers its token with.
    var claim: String? = nil
}
#endif

/// The shell's own colours (Assets ShellAccent / ShellBackground), not new ones.
enum MizanPalette {
    static let green = Color(red: 15 / 255, green: 92 / 255, blue: 74 / 255)
    static let deep = Color(red: 11 / 255, green: 42 / 255, blue: 34 / 255)
    static let gold = Color(red: 201 / 255, green: 169 / 255, blue: 97 / 255)
    static let ground = Color(red: 15 / 255, green: 26 / 255, blue: 22 / 255)

    static var field: LinearGradient {
        LinearGradient(colors: [green, deep], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}
