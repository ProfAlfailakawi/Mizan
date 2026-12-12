import SwiftUI

// MARK: - MIZAN's identity on the watch
//
// The shell's own tokens (`MizanPalette` in apple/ios/App/Shared/MizanShared.swift, the widgets and the Live Activity): the green
// field, the gold and the night-time jade that DESIGN.md gives text on dark. The wrist keeps a black ground; the colours are for a touch only.

enum MizanWatchStyle {
    /// The emerald as text on dark (`--emerald` becomes #86c6a8 at night, DESIGN.md).
    static let jade = Color(red: 0x86 / 255, green: 0xc6 / 255, blue: 0xa8 / 255)
    /// `--gold-light`.
    static let gold = Color(red: 0xe8 / 255, green: 0xcb / 255, blue: 0x93 / 255)
    /// The shell's deep green, for a card's fill.
    static let deep = Color(red: 11 / 255, green: 42 / 255, blue: 34 / 255)
    static let green = Color(red: 15 / 255, green: 92 / 255, blue: 74 / 255)

    static let theme = WatchKitTheme(accent: jade, highlight: gold, card: deep.opacity(0.7))

    static func color(_ tone: MizanWristFace.Tone) -> Color {
        switch tone {
        case .calm: return theme.accent
        case .near: return theme.near
        case .call: return theme.highlight
        }
    }
}

/// The widget kinds, shared by the app (which reloads them) and the widget extension (which draws them).
enum MizanWatchKinds {
    static let face = "MizanWatchFace"
    static let stack = "MizanWatchStack"
}

extension View {
    func watchLanguage(_ text: MizanWatchText) -> some View { watchLanguage(arabic: text.arabic) }
}
