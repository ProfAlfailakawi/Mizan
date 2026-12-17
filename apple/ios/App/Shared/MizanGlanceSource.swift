import Foundation

extension GlanceSource where Reading == MizanGlance {
    /// The app and its widgets open the same drawer of the shared keychain group.
    static var mizan: GlanceSource<MizanGlance> {
        GlanceSource(vault: GlanceVault(service: MizanShared.service, accessGroup: MizanShared.accessGroup),
                     baseURL: URL(string: "https://mizan-quran.web.app")!, path: "/api/widget")
    }
}

/// The manager's competitions for the selectable widget, beside the reading in the same drawer.
enum MizanCompetitionStore {
    static var vault: GlanceVault { GlanceVault(service: MizanShared.service + ".competitions", accessGroup: MizanShared.accessGroup) }
    static func load() -> (list: [MizanCompetitionCard], savedAt: Date, english: Bool)? {
        guard let data = vault.data(.reading), let saved = try? decoder.decode(Saved.self, from: data) else { return nil }
        return (saved.list, saved.savedAt, saved.english)
    }
    /// True when the widget should draw again.
    @discardableResult static func save(_ list: [MizanCompetitionCard], english: Bool, now: Date = Date()) -> Bool {
        let before = load()
        if list.isEmpty { vault.set(.reading, nil); return before != nil }
        vault.set(.reading, try? encoder.encode(Saved(list: list, savedAt: now, english: english)))
        return before?.list != list || before?.english != english
    }
    private struct Saved: Codable { var list: [MizanCompetitionCard]; var savedAt: Date; var english: Bool }
    private static var decoder: JSONDecoder { let d = JSONDecoder(); d.dateDecodingStrategy = .secondsSince1970; return d }
    private static var encoder: JSONEncoder { let e = JSONEncoder(); e.dateEncodingStrategy = .secondsSince1970; return e }
}
