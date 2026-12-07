import Foundation

// MARK: - What the widgets show (a reading of what the person's own screens already show)
//
// Written by the app, read by the widget extension. It holds no token, cookie or password, and no score:
// not even a published one (a Lock Screen is a poor place for a result), and no name and no access code. Foundation only, so tests run it.

struct MizanBriefing: Codable, Equatable {
    var account: String
    var role: String
    var updatedAt: Date
    /// The one line that matters now, and the quieter line under it.
    var headline: String
    var detail: String
    /// Up to two numbers with their labels («2 قبلك»، «3 تنبيهات»).
    var primary: Int
    var primaryLabel: String
    var secondary: Int
    var secondaryLabel: String
    /// Destination the widget opens (`mizan://open/<id>`).
    var destination: String
}

enum MizanLink {
    static let scheme = "mizan"
    static func url(_ destination: String) -> URL { URL(string: "\(scheme)://open/\(destination)")! }
    /// `mizan://open/<id>` → `<id>`; nothing for any other shape.
    static func destination(from url: URL) -> String? {
        guard url.scheme == scheme, url.host == "open" else { return nil }
        let id = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return id.isEmpty ? nil : id
    }
    /// Only destinations this app knows; a link can never name anything else.
    static func allowed(_ id: String, among known: [String]) -> String? { known.contains(id) ? id : nil }
}
