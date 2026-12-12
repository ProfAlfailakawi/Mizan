#if canImport(SwiftUI)
import SwiftUI
import XCTest
import ImageIO
import UniformTypeIdentifiers
@testable import MizanLogic

// Mizan's screenshot gallery (charter 4.7). The kit's catalog is not edited for one app: this file holds Mizan's own states and the
// same picture frame, and writes PNGs only when LIVE_GALLERY_DIR names a folder (never committed). Timers are frozen at
// `mizanGalleryNow`, so the pictures are the same on every run. See apple/LiveActivityKit/GALLERY.md and apple/LIVE_ACTIVITY.md.

let mizanGalleryNow = Date(timeIntervalSince1970: 1_800_000_000)

enum MizanGalleryCatalog {
    private static let now = mizanGalleryNow
    private static func q(_ count: Int, _ en: Bool, expected: Double? = 1500) -> MizanLiveState {
        MizanLiveState(kind: .queue, english: en, place: en ? "Hall 1" : "قاعة 1", count: count, done: 0, expected: expected.map { now.addingTimeInterval($0) }, asOf: now, committee: en ? "First committee" : "اللجنة الأولى")
    }
    private static func panel(_ en: Bool, done: Int = 7, total: Int = 10, waiting: Int = 2, since: Double? = -300, overrun: Bool? = nil, rest: Bool? = nil) -> MizanLiveState {
        MizanLiveState(kind: .panel, english: en, place: en ? "First committee" : "اللجنة الأولى", count: waiting, done: done, expected: nil, asOf: now, total: total,
                       startedAt: since.map { now.addingTimeInterval($0) }, overrun: overrun, rest: rest)
    }

    static let entries: [(id: String, stale: Bool, make: (Bool) -> MizanLiveState, at: Double)] = [
        ("queue-far", false, { q(5, $0) }, 60),
        ("queue-near", false, { q(1, $0) }, 60),
        ("queue-next", false, { q(0, $0) }, 60),
        ("session", false, { MizanLiveState(kind: .session, english: $0, place: $0 ? "Hall 1" : "قاعة 1", count: 0, done: 0, asOf: now, committee: $0 ? "First committee" : "اللجنة الأولى") }, 60),
        ("done", false, { MizanLiveState(kind: .done, english: $0, place: "", count: 0, done: 0, asOf: now) }, 60),
        ("panel-calm", false, { panel($0) }, 60),
        ("panel-overrun", false, { panel($0, since: -960, overrun: true) }, 60),
        ("panel-rest", false, { panel($0, done: 10, total: 13, waiting: 3, since: nil, rest: true) }, 60),
        ("queue-stale-offline", true, { q(3, $0) }, 60),
        ("queue-static-2h", false, { q(3, $0) }, 7200),
    ]

    @MainActor
    static func card(_ entry: (id: String, stale: Bool, make: (Bool) -> MizanLiveState, at: Double), surface: LiveSurface, english: Bool) -> AnyView {
        let s = entry.make(english)
        let t = now.addingTimeInterval(entry.at)
        if surface == .compact {
            return AnyView(HStack(spacing: 0) {
                MizanLiveCompactLeading(state: s, stale: entry.stale, now: t)
                Spacer(minLength: 70)
                MizanLiveCompactTrailing(state: s, stale: entry.stale, now: t)
            }.padding(.horizontal, 14))
        }
        if surface == .minimal { return AnyView(MizanLiveMinimal(state: s, stale: entry.stale, now: t)) }
        if [.lockScreen, .expanded, .alwaysOn, .stand].contains(surface) {
            return AnyView(MizanLiveCard(state: s, stale: entry.stale, surface: surface, now: t) {
                HStack(spacing: 8) {
                    MizanLiveClockRow(state: s, now: t, stale: entry.stale, frozenAt: t)
                    Spacer(minLength: 0)
                    if s.kind != .done {
                        Label(s.english ? "Hide" : "إخفاء", systemImage: "eye.slash").font(.caption2.weight(.semibold))
                            .padding(.horizontal, 8).padding(.vertical, 4).background(Capsule().stroke(MizanLiveColors.gold, lineWidth: 1))
                            .foregroundStyle(MizanLiveColors.gold).opacity(surface == .alwaysOn ? 0.55 : 1)
                    }
                }
            })
        }
        return AnyView(MizanLiveCard(state: s, stale: entry.stale, surface: surface, now: t))
    }
}

enum MizanGalleryChrome {
    static let accessibilitySizes: [(name: String, size: DynamicTypeSize)] = [("ax1", .accessibility1), ("ax3", .accessibility3)]
    static let accessibilitySurfaces: [LiveSurface] = [.lockScreen, .expanded, .small, .stand]

    @MainActor
    static func framed(_ card: AnyView, surface: LiveSurface, english: Bool, scheme: ColorScheme, typeSize: DynamicTypeSize = .large) -> AnyView {
        let size = surface.designSize
        let height = [.lockScreen, .expanded, .alwaysOn].contains(surface) ? 160 : size.height
        // The card keeps its own dark ground in light and dark appearance alike (as the widget does); the island and Always-On are black.
        let ground: AnyView = surface == .alwaysOn || surface == .compact || surface == .minimal ? AnyView(Color.black)
            : AnyView(Rectangle().fill(MizanLiveColors.ground))
        return AnyView(card.frame(width: size.width, height: height).background(ground)
            .liveCardLanguage(english: english)
            .environment(\.colorScheme, scheme)
            .environment(\.dynamicTypeSize, typeSize))
    }
}

enum MizanGalleryRenderer {
    @MainActor
    static func png(_ view: some View, scale: CGFloat = 2) -> Data? {
        let renderer = ImageRenderer(content: view)
        renderer.scale = scale
        guard let image = renderer.cgImage else { return nil }
        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, image, nil)
        return CGImageDestinationFinalize(dest) ? data as Data : nil
    }

    @MainActor
    static func writeAll(to dir: URL) throws -> Int {
        let fm = FileManager.default
        var count = 0
        var html = "<!doctype html><meta charset=utf-8><title>Mizan Live Activity gallery</title><style>body{font:13px system-ui;margin:16px;background:#888}h2{margin:24px 0 4px}table{border-collapse:collapse}td,th{padding:4px;vertical-align:top}img{display:block;max-width:420px}</style><h1>Mizan Live Activity gallery</h1>"
        for entry in MizanGalleryCatalog.entries {
            let folder = dir.appendingPathComponent(entry.id)
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
            html += "<h2>\(entry.id)</h2><table><tr><th>surface</th><th>light ar</th><th>light en</th><th>dark ar</th><th>dark en</th></tr>"
            for surface in LiveSurface.allCases {
                html += "<tr><th>\(surface.rawValue)</th>"
                for scheme in [ColorScheme.light, .dark] {
                    for english in [false, true] {
                        let name = "\(surface.rawValue)-\(scheme == .dark ? "dark" : "light")-\(english ? "en" : "ar").png"
                        let view = MizanGalleryChrome.framed(MizanGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: scheme)
                        guard let data = png(view) else { throw CocoaError(.fileWriteUnknown) }
                        try data.write(to: folder.appendingPathComponent(name))
                        html += "<td><img src=\"\(entry.id)/\(name)\"></td>"
                        count += 1
                    }
                }
                html += "</tr>"
            }
            for (name, size) in MizanGalleryChrome.accessibilitySizes {
                for surface in MizanGalleryChrome.accessibilitySurfaces {
                    html += "<tr><th>\(surface.rawValue) \(name)</th>"
                    for english in [false, true] {
                        let file = "\(surface.rawValue)-light-\(english ? "en" : "ar")-\(name).png"
                        let view = MizanGalleryChrome.framed(MizanGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: .light, typeSize: size)
                        guard let data = png(view) else { throw CocoaError(.fileWriteUnknown) }
                        try data.write(to: folder.appendingPathComponent(file))
                        html += "<td><img src=\"\(entry.id)/\(file)\"></td>"
                        count += 1
                    }
                    html += "</tr>"
                }
            }
            html += "</table>"
        }
        try html.write(to: dir.appendingPathComponent("index.html"), atomically: true, encoding: .utf8)
        return count
    }
}

final class MizanLiveGalleryTests: XCTestCase {
    @MainActor
    func testWriteTheMizanGallery() throws {
        guard let path = ProcessInfo.processInfo.environment["LIVE_GALLERY_DIR"], !path.isEmpty else {
            throw XCTSkip("Set LIVE_GALLERY_DIR to a scratch folder to write Mizan's gallery.")
        }
        let n = try MizanGalleryRenderer.writeAll(to: URL(fileURLWithPath: path, isDirectory: true))
        let perEntry = LiveSurface.allCases.count * 4 + MizanGalleryChrome.accessibilitySizes.count * MizanGalleryChrome.accessibilitySurfaces.count * 2
        XCTAssertEqual(n, MizanGalleryCatalog.entries.count * perEntry)
    }

    /// Every state renders on every surface in both languages, each picture a real, non-blank PNG.
    @MainActor
    func testEveryMizanStateRendersOnEverySurfaceInBothLanguages() throws {
        XCTAssertEqual(Set(MizanGalleryCatalog.entries.map(\.id)).count, MizanGalleryCatalog.entries.count)
        for entry in MizanGalleryCatalog.entries {
            for surface in LiveSurface.allCases {
                var seen: [Bool: Data] = [:]
                for english in [false, true] {
                    let view = MizanGalleryChrome.framed(MizanGalleryCatalog.card(entry, surface: surface, english: english), surface: surface, english: english, scheme: .light)
                    let data = try XCTUnwrap(MizanGalleryRenderer.png(view, scale: 1), "\(entry.id) \(surface) \(english)")
                    XCTAssertEqual(Array(data.prefix(4)), [0x89, 0x50, 0x4E, 0x47])
                    XCTAssertGreaterThan(Self.distinctColours(data), 2, "blank: \(entry.id) \(surface) english=\(english)")
                    seen[english] = data
                }
                if surface == .lockScreen { XCTAssertNotEqual(seen[true], seen[false], "\(entry.id): Arabic and English look the same") }
            }
        }
    }

    private static func distinctColours(_ png: Data) -> Int {
        guard let src = CGImageSourceCreateWithData(png as CFData, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil),
              let bytes = img.dataProvider?.data as Data? else { return 0 }
        var seen = Set<UInt32>()
        let step = max(4, (bytes.count / 4000) * 4)
        var i = 0
        while i + 3 < bytes.count {
            seen.insert(UInt32(bytes[i]) << 16 | UInt32(bytes[i + 1]) << 8 | UInt32(bytes[i + 2]))
            i += step
            if seen.count > 8 { break }
        }
        return seen.count
    }
}
#endif
