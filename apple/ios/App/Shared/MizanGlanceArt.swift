import SwiftUI

// MARK: - The competition hall's own signature (drawn here: no logo, no image file, no Quran text)
//
// A mihrab arch in gold hairlines, a small hanging lamp that is lit only while something is running, a queue of quiet beads
// climbing the arch towards it, and a closed reading stand for the quiet days. Every state also has its words, so none of
// this carries a meaning alone.

struct MizanInk: Equatable {
    var ground: [Color]
    var text: Color
    var quiet: Color
    var gold: Color
    var line: Color

    /// Ivory and palm ink by day, deep green and gold by night; `plain` for tinted and clear Home Screens, the Lock Screen and the car's tint.
    static func of(_ scheme: ColorScheme, plain: Bool) -> MizanInk {
        if plain { return MizanInk(ground: [.clear, .clear], text: .white, quiet: .white.opacity(0.85), gold: .white, line: .white.opacity(0.45)) }
        // DESIGN.md: «المحراب» by night (surface, canvas, ink, muted, brass-text); paper, deep emerald and brass by day.
        if scheme == .dark {
            return MizanInk(ground: [rgb(22, 36, 31), rgb(16, 26, 22)], text: rgb(244, 241, 232), quiet: rgb(169, 182, 174),
                            gold: rgb(232, 203, 147), line: rgb(232, 203, 147).opacity(0.5))
        }
        return MizanInk(ground: [rgb(250, 248, 242), rgb(242, 241, 233)], text: rgb(18, 63, 53), quiet: rgb(79, 86, 81),
                        gold: rgb(123, 90, 28), line: rgb(166, 122, 45).opacity(0.6))
    }
    private static func rgb(_ r: Double, _ g: Double, _ b: Double) -> Color { Color(red: r / 255, green: g / 255, blue: b / 255) }
}

/// A pointed arch on straight jambs, drawn from the right foot over the apex to the left foot (so a trim climbs the way Arabic reads).
struct MizanArch: Shape {
    func point(_ t: CGFloat, in r: CGRect) -> CGPoint {
        // 0…0.5 climbs the right side, 0.5…1 descends the left.
        let right = t <= 0.5
        let u = right ? t * 2 : (1 - t) * 2
        let spring = r.minY + r.height * 0.52
        let p: CGPoint
        if u < 0.35 {
            p = CGPoint(x: r.maxX, y: r.maxY + (spring - r.maxY) * (u / 0.35))
        } else {
            let s = (u - 0.35) / 0.65
            let a = CGPoint(x: r.maxX, y: spring), c1 = CGPoint(x: r.maxX, y: r.minY + r.height * 0.24)
            let c2 = CGPoint(x: r.midX + r.width * 0.2, y: r.minY + r.height * 0.12), b = CGPoint(x: r.midX, y: r.minY)
            let v = 1 - s
            p = CGPoint(x: v * v * v * a.x + 3 * v * v * s * c1.x + 3 * v * s * s * c2.x + s * s * s * b.x,
                        y: v * v * v * a.y + 3 * v * v * s * c1.y + 3 * v * s * s * c2.y + s * s * s * b.y)
        }
        return right ? p : CGPoint(x: r.midX * 2 - p.x, y: p.y)
    }
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: point(0, in: r))
        for i in 1...64 { p.addLine(to: point(CGFloat(i) / 64, in: r)) }
        return p
    }
}

/// The lamp under the apex: two chains, the glass, a foot. Filled with light while something is running.
struct MizanLamp: View {
    var lit: Bool
    var ink: MizanInk
    var body: some View {
        Canvas { context, size in
            let u = min(size.width / 20, size.height / 30)
            var g = context
            g.translateBy(x: (size.width - 20 * u) / 2, y: 0)
            g.scaleBy(x: u, y: u)
            var chains = Path()
            chains.move(to: CGPoint(x: 10, y: 0)); chains.addLine(to: CGPoint(x: 5, y: 12))
            chains.move(to: CGPoint(x: 10, y: 0)); chains.addLine(to: CGPoint(x: 15, y: 12))
            g.stroke(chains, with: .color(ink.line), lineWidth: 0.8)
            var glass = Path()
            glass.move(to: CGPoint(x: 4, y: 12))
            glass.addLine(to: CGPoint(x: 16, y: 12))
            glass.addQuadCurve(to: CGPoint(x: 12, y: 24), control: CGPoint(x: 18, y: 20))
            glass.addLine(to: CGPoint(x: 8, y: 24))
            glass.addQuadCurve(to: CGPoint(x: 4, y: 12), control: CGPoint(x: 2, y: 20))
            if lit {
                g.fill(Path(ellipseIn: CGRect(x: -1, y: 7, width: 22, height: 22)), with: .color(ink.gold.opacity(0.18)))
                g.fill(glass, with: .color(ink.gold))
            }
            g.stroke(glass, with: .color(ink.gold), lineWidth: 1.2)
            g.fill(Path(CGRect(x: 8.5, y: 25, width: 3, height: 3)), with: .color(ink.gold))
        }
        .accessibilityHidden(true)
    }
}

/// The closed book resting on its crossed stand: the quiet days.
struct MizanRihal: View {
    var ink: MizanInk
    var body: some View {
        Canvas { context, size in
            let u = min(size.width / 100, size.height / 62)
            var g = context
            g.translateBy(x: (size.width - 100 * u) / 2, y: (size.height - 62 * u) / 2)
            g.scaleBy(x: u, y: u)
            var cover = Path()
            cover.move(to: CGPoint(x: 22, y: 8)); cover.addLine(to: CGPoint(x: 78, y: 8))
            cover.addLine(to: CGPoint(x: 72, y: 24)); cover.addLine(to: CGPoint(x: 28, y: 24)); cover.closeSubpath()
            g.fill(cover, with: .color(ink.gold.opacity(0.28)))
            g.stroke(cover, with: .color(ink.gold), style: StrokeStyle(lineWidth: 2, lineJoin: .round))
            g.stroke(Path(ellipseIn: CGRect(x: 45, y: 11, width: 10, height: 10)), with: .color(ink.gold), lineWidth: 1.4)
            var stand = Path()
            stand.move(to: CGPoint(x: 14, y: 16)); stand.addLine(to: CGPoint(x: 70, y: 58))
            stand.move(to: CGPoint(x: 86, y: 16)); stand.addLine(to: CGPoint(x: 30, y: 58))
            g.stroke(stand, with: .color(ink.gold), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
        }
        .accessibilityHidden(true)
    }
}

/// The frame every face stands in. `beads`: how many are before you (nil: no queue). `progress`: a committee's share done.
struct MizanNiche: View {
    var ink: MizanInk
    var lit = false
    var beads: Int? = nil
    var progress: Double? = nil
    var lamp = true
    @Environment(\.layoutDirection) private var direction

    /// Where your bead stands: nearer the apex as fewer are before you.
    static func climb(_ ahead: Int) -> CGFloat { 0.40 - CGFloat(min(max(ahead, 0), 6)) * 0.055 }

    var body: some View {
        GeometryReader { geo in
            let outer = CGRect(origin: .zero, size: geo.size).insetBy(dx: 5, dy: 3)
            let inner = outer.insetBy(dx: 5, dy: 5)
            let arch = MizanArch()
            ZStack(alignment: .topLeading) {
                arch.path(in: outer).stroke(ink.line, style: StrokeStyle(lineWidth: 1, lineCap: .round))
                arch.path(in: inner).stroke(ink.line.opacity(0.5), style: StrokeStyle(lineWidth: 0.7, lineCap: .round))
                if let progress {
                    arch.path(in: outer).trimmedPath(from: 0, to: max(0.001, min(1, progress)))
                        .stroke(ink.gold, style: StrokeStyle(lineWidth: 4, lineCap: .round)).widgetAccentable()
                }
                if let beads {
                    // Those before you, hollow, between your bead and the door; more than six read as six.
                    let mine = Self.climb(beads), shown = min(max(beads, 0), 6)
                    ForEach(0..<shown, id: \.self) { i in
                        let t = mine + (0.47 - mine) * CGFloat(i + 1) / CGFloat(shown + 1)
                        Circle().fill(ink.ground[0] == .clear ? Color.black.opacity(0.001) : ink.ground[0])
                            .overlay(Circle().strokeBorder(ink.gold, lineWidth: 1.2))
                            .frame(width: 6, height: 6).position(arch.point(t, in: outer))
                    }
                    Circle().fill(ink.gold).frame(width: 11, height: 11)
                        .overlay(Circle().stroke(ink.gold.opacity(0.4), lineWidth: 3).frame(width: 16, height: 16))
                        .position(arch.point(mine, in: outer)).widgetAccentable()
                }
                if lamp {
                    MizanLamp(lit: lit, ink: ink)
                        .frame(width: 16, height: min(26, geo.size.height * 0.18))
                        .position(x: geo.size.width / 2, y: outer.minY + min(26, geo.size.height * 0.18) / 2 + 1)
                        .widgetAccentable()
                }
            }
        }
        // Paths mirror with the language, so it is flipped once: the climb starts where reading starts.
        .environment(\.layoutDirection, direction == .rightToLeft ? .leftToRight : .rightToLeft)
        .accessibilityHidden(true)
    }
}
