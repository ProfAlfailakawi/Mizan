import AppKit
import SwiftUI

// MARK: - ميزان on the Mac: its own palette and motifs (nothing generic, nothing new invented for the logo)
//
// Colours are the site's tokens (index.css / the shell's ShellAccent): the deep green of the mark, the gold of the
// «محراب» theme, parchment by day and the venue's night green in the dark. Two motifs carry the identity in the
// chrome: the eight-point star lattice of the site's ornament, and the pointed arch of the mihrab the dark theme is
// named after. The app icon is used as it is; it is never redrawn.

enum MizanMacBrand {
    static let backgroundLight = "#F7F5EF"
    static let backgroundDark = "#0F1A16"
    static let green = Color(kitHex: "#0F5C4A")
    static let deepGreen = Color(kitHex: "#0B2A22")
    static let gold = Color.kitDynamic(light: "#A8834A", dark: "#C9A961")
    static let sidebarTop = Color.kitDynamic(light: "#F1EEE4", dark: "#12211B")
    static let sidebarBottom = Color.kitDynamic(light: "#E9E5D8", dark: "#0C1612")
    static let ink = Color.kitDynamic(light: "#17352D", dark: "#ECE6D6")
}

/// The eight-point star (two squares, one turned an eighth) repeated as a quiet lattice. Decoration only.
struct MizanStarLattice: View {
    var cell: CGFloat = 44
    var color: Color = MizanMacBrand.gold
    var lineWidth: CGFloat = 0.7

    var body: some View {
        Canvas { context, size in
            let r = cell * 0.36
            var path = Path()
            var y = cell / 2
            var row = 0
            while y < size.height + cell {
                var x = (row % 2 == 0 ? cell / 2 : cell)
                while x < size.width + cell {
                    for turn in [0.0, Double.pi / 4] {
                        for i in 0..<4 {
                            let a = turn + Double(i) * .pi / 2
                            let p = CGPoint(x: x + CGFloat(cos(a)) * r, y: y + CGFloat(sin(a)) * r)
                            if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
                        }
                        path.closeSubpath()
                    }
                    x += cell
                }
                y += cell * 0.86
                row += 1
            }
            context.stroke(path, with: .color(color), lineWidth: lineWidth)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// The pointed arch of a mihrab.
struct MihrabArch: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let spring = rect.minY + rect.height * 0.46
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: spring))
        p.addQuadCurve(to: CGPoint(x: rect.midX, y: rect.minY), control: CGPoint(x: rect.minX, y: rect.minY + rect.height * 0.12))
        p.addQuadCurve(to: CGPoint(x: rect.maxX, y: spring), control: CGPoint(x: rect.maxX, y: rect.minY + rect.height * 0.12))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// The app's own icon inside a mihrab arch, on the lattice: the launch curtain, the signed-out panel, the error state.
struct MizanEmblem: View {
    var size: CGFloat = 132
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        ZStack {
            MihrabArch()
                .fill(LinearGradient(colors: [MizanMacBrand.green.opacity(scheme == .dark ? 0.55 : 0.92), MizanMacBrand.deepGreen],
                                     startPoint: .top, endPoint: .bottom))
                .overlay(MizanStarLattice(cell: size * 0.26, color: .white.opacity(0.13)).clipShape(MihrabArch()))
                .overlay(MihrabArch().strokeBorder(MizanMacBrand.gold.opacity(0.9), lineWidth: 1.2))
                .overlay(MihrabArch().inset(by: 5).strokeBorder(MizanMacBrand.gold.opacity(0.35), lineWidth: 0.6))
                .shadow(color: .black.opacity(scheme == .dark ? 0.5 : 0.18), radius: 22, y: 12)
            Image(nsImage: NSApplication.shared.applicationIconImage)
                .resizable().interpolation(.high).scaledToFit()
                .frame(width: size * 0.5, height: size * 0.5)
                .offset(y: size * 0.12)
                .shadow(color: .black.opacity(0.25), radius: 8, y: 4)
        }
        .frame(width: size, height: size * 1.28)
        .accessibilityHidden(true)
    }
}

extension MihrabArch: InsettableShape {
    func inset(by amount: CGFloat) -> some InsettableShape { MihrabArchInset(amount: amount) }
}

struct MihrabArchInset: InsettableShape {
    var amount: CGFloat
    func path(in rect: CGRect) -> Path { MihrabArch().path(in: rect.insetBy(dx: amount, dy: amount)) }
    func inset(by more: CGFloat) -> MihrabArchInset { MihrabArchInset(amount: amount + more) }
}

/// The window's backdrop where no page and no screen is on show: parchment (or the venue's night), a wash of the
/// brand green from above, and the lattice fading out toward the bottom.
struct MizanStage: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            KitTheme.background
            RadialGradient(colors: [MizanMacBrand.green.opacity(scheme == .dark ? 0.32 : 0.13), .clear],
                           center: .top, startRadius: 0, endRadius: 620)
            MizanStarLattice(cell: 56, color: MizanMacBrand.gold.opacity(scheme == .dark ? 0.16 : 0.22))
                .mask(LinearGradient(colors: [.black, .black.opacity(0.15), .clear], startPoint: .top, endPoint: .bottom))
        }
        .ignoresSafeArea()
    }
}

/// One tile per destination in the sidebar: the brand green, lit from above.
struct MacIconTile: View {
    let symbol: String
    var selected = false
    var neutral = false
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: 24, height: 24)
            .background(
                RoundedRectangle(cornerRadius: 6.5, style: .continuous)
                    .fill(LinearGradient(colors: neutral ? [Color.gray.opacity(0.75), Color.gray] : [MizanMacBrand.green.opacity(0.82), MizanMacBrand.deepGreen],
                                         startPoint: .top, endPoint: .bottom))
            )
            .overlay(RoundedRectangle(cornerRadius: 6.5, style: .continuous).strokeBorder(.white.opacity(0.18), lineWidth: 0.5))
            .shadow(color: .black.opacity(selected ? 0.22 : 0.10), radius: selected ? 3 : 1.5, y: 1)
            .accessibilityHidden(true)
    }
}

/// A calm hover: the control lifts a shade under the pointer (no movement with Reduce Motion).
struct MacHover: ViewModifier {
    var radius: CGFloat = 8
    @State private var hovering = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func body(content: Content) -> some View {
        content
            .background(RoundedRectangle(cornerRadius: radius, style: .continuous).fill(Color.primary.opacity(hovering ? 0.07 : 0)))
            .onHover { inside in
                withAnimation(KitMotion.animation(KitMotion.quick, reduce: reduceMotion)) { hovering = inside }
            }
    }
}

extension View {
    func macHover(radius: CGFloat = 8) -> some View { modifier(MacHover(radius: radius)) }
}
