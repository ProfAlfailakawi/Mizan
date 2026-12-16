#if canImport(SwiftUI) && canImport(AppKit)
import SwiftUI
import AppKit
import XCTest
@testable import MizanLogic

/// Render the shipping Mizan faces with synthetic, non-identifying data.
final class MizanLiveGalleryTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    @MainActor
    func testManagerGallery() throws {
        let output = ProcessInfo.processInfo.environment["LIVE_GALLERY_DIR"]
        for scheme in [ColorScheme.light, .dark] {
            for large in [false, true] {
                let state = MizanLiveState(kind: .manager, english: false, place: "", count: 3, done: 17,
                                           expected: nil, asOf: now, total: 28, activePanels: 4, pausedPanels: 1)
                let renderer = ImageRenderer(content: MizanLiveCard(state: state, stale: false, surface: .lockScreen,
                    now: now, seasonsOn: false) { MizanLiveClockRow(state: state, now: now, stale: false, frozenAt: now) }
                    .environment(\.locale, Locale(identifier: "ar"))
                    .environment(\.layoutDirection, .rightToLeft)
                    .environment(\.colorScheme, scheme)
                    .dynamicTypeSize(large ? .accessibility2 : .large)
                    .frame(width: 340).padding(8).background(Color.black))
                renderer.scale = 2
                let image = try XCTUnwrap(renderer.cgImage)
                XCTAssertGreaterThan(image.width, 0)
                if let output, !output.isEmpty {
                    let dir = URL(fileURLWithPath: output).appendingPathComponent("manager")
                    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                    let png = try XCTUnwrap(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]))
                    try png.write(to: dir.appendingPathComponent("\(scheme == .dark ? "dark" : "light")-\(large ? "large" : "normal").png"))
                }
            }
        }
    }

    private func states(english: Bool) -> [(String, MizanLiveState, Bool)] {
        func state(_ kind: MizanLiveState.Kind, count: Int = 0, done: Int = 0, total: Int? = nil,
                   old: Bool = false) -> MizanLiveState {
            MizanLiveState(kind: kind, english: english, place: "قاعة 3", count: count, done: done,
                           expected: now.addingTimeInterval(900), asOf: old ? now.addingTimeInterval(-7200) : now,
                           committee: "اللجنة الأولى", total: total, startedAt: now.addingTimeInterval(-900))
        }
        return [
            ("queue", state(.queue, count: 3), false),
            ("next", state(.queue), false),
            ("session", state(.session), false),
            ("done", state(.done), false),
            ("panel", state(.panel, count: 2, done: 7, total: 10), false),
            ("old", state(.queue, count: 3, old: true), true)
        ]
    }

    @MainActor
    func testMizanGallery() throws {
        let output = ProcessInfo.processInfo.environment["LIVE_GALLERY_DIR"]
        for english in [false, true] {
            for (name, state, stale) in states(english: english) {
                for surface in LiveSurface.allCases {
                    let view: AnyView
                    switch surface {
                    case .compact:
                        view = AnyView(HStack {
                            MizanLiveCompactLeading(state: state, stale: stale, now: now)
                            Spacer(minLength: 70)
                            MizanLiveCompactTrailing(state: state, stale: stale, now: now)
                        })
                    case .minimal:
                        view = AnyView(MizanLiveMinimal(state: state, stale: stale, now: now))
                    default:
                        view = AnyView(MizanLiveCard(state: state, stale: stale, surface: surface, now: now,
                                                      seasonsOn: false) {
                            MizanLiveClockRow(state: state, now: now, stale: stale, frozenAt: now)
                        })
                    }
                    let renderer = ImageRenderer(content: view
                        .environment(\.locale, Locale(identifier: english ? "en" : "ar"))
                        .environment(\.layoutDirection, english ? .leftToRight : .rightToLeft)
                        .frame(width: surface == .minimal ? 48 : 340)
                        .padding(8).background(Color.black))
                    renderer.scale = 2
                    let image = try XCTUnwrap(renderer.cgImage)
                    XCTAssertGreaterThan(image.width, 0)
                    if let output, !output.isEmpty {
                        let dir = URL(fileURLWithPath: output).appendingPathComponent(name)
                        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                        let png = try XCTUnwrap(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]))
                        try png.write(to: dir.appendingPathComponent("\(surface.rawValue)-\(english ? "en" : "ar").png"))
                    }
                }
            }
        }
    }
}
#endif
