import SwiftUI
import CoreImage
import CoreImage.CIFilterBuiltins
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

#if os(iOS)
/// Set by the split view only while its sidebar is away: the screen in the detail offers the way back in its own bar.
struct ShellShowSidebar { let action: () -> Void }
private struct ShellShowSidebarKey: EnvironmentKey { static let defaultValue: ShellShowSidebar? = nil }
extension EnvironmentValues {
    var shellShowSidebar: ShellShowSidebar? {
        get { self[ShellShowSidebarKey.self] }
        set { self[ShellShowSidebarKey.self] = newValue }
    }
}

/// The sidebar button of a native screen's navigation bar.
private struct ShellSidebarItem: ViewModifier {
    @Environment(\.shellShowSidebar) private var sidebar
    func body(content: Content) -> some View {
        content.toolbar {
            if let sidebar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(action: sidebar.action) { Image(systemName: "sidebar.leading") }
                        .accessibilityLabel("القائمة")
                }
            }
        }
    }
}

// MARK: - A native screen laid over the web view that stays underneath it

/// The web view is never taken out of the window (sign-in, MFA, live judging, the Mushaf, print and the shell's
/// own navigation all live in it). A native screen is drawn above the very slot the page would have filled;
/// «افتح في الويب» lifts the native layer and the same destination is there. Screens that exist only natively
/// (alerts, search, panel, competitions: ids `n.*`) have no page of their own and no slot underneath.
struct MizanHost<Content: View>: View {
    let placement: ShellPlacement
    var stopsAtBottomBar = false
    var ignoredEdges: Edge.Set = [.top, .bottom]
    var webUnderneath = true
    @ViewBuilder var native: (_ openWeb: @escaping () -> Void) -> Content
    @State private var showWeb = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.shellShowSidebar) private var sidebar

    var body: some View {
        ZStack {
            if webUnderneath {
                WebSlot(placement: placement, stopsAtBottomBar: stopsAtBottomBar)
                    .ignoresSafeArea(edges: ignoredEdges)
                    .accessibilityHidden(!showWeb)
                    .allowsHitTesting(showWeb)
            }
            if !showWeb {
                native { toggle(true) }
                    .background(KitTheme.background.ignoresSafeArea())
                    .transition(KitMotion.page(reduce: reduceMotion))
            }
        }
        .overlay(alignment: .bottomLeading) {
            if showWeb && sidebar == nil {
                Button { toggle(false) } label: {
                    Label("الشاشة الأصلية", systemImage: "rectangle.on.rectangle.angled")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(.regularMaterial, in: Capsule())
                        .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.5))
                }
                .buttonStyle(KitPress())
                .foregroundStyle(KitTheme.accent)
                .padding(14)
                .transition(.scale.combined(with: .opacity))
            }
        }
        // Split with the sidebar away: the web page gets the title bar, and the way back to the native screen sits in it.
        .duoMenuBar(shown: showWeb && sidebar != nil, title: ShellBrand.name, open: { sidebar?.action() }) {
            Button { toggle(false) } label: { Image(systemName: "rectangle.on.rectangle.angled") }
                .accessibilityLabel("الشاشة الأصلية")
        }
    }

    private func toggle(_ web: Bool) {
        KitHaptics.select()
        withAnimation(KitMotion.animation(KitMotion.quick, reduce: reduceMotion)) { showWeb = web }
        // Back from the page: what the person did there (a check-in, an appeal, a seal) may have changed the reading.
        if !web { MizanNative.shared.pull() }
    }
}

/// What a destination shows: the native screen when the signed-in role has one, else the page as before.
struct MizanContent: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var native = MizanNative.shared
    let id: String
    let placement: ShellPlacement
    var stopsAtBottomBar = false
    var ignoredEdges: Edge.Set = [.top, .bottom]
    var embedded = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        // A calm change between native and web (and between screens): a soft fade, none when Reduce Motion is on.
        Group {
            if let screen = MizanScreen.screen(for: id, role: native.role) {
                MizanHost(placement: placement, stopsAtBottomBar: stopsAtBottomBar, ignoredEdges: ignoredEdges,
                          webUnderneath: !screen.destination.hasPrefix("n.")) { openWeb in
                    MizanScreens.view(screen, model: model, openWeb: openWeb, embedded: embedded)
                }
                .id(screen)
                .transition(KitMotion.page(reduce: reduceMotion))
            } else {
                WebSlot(placement: placement, stopsAtBottomBar: stopsAtBottomBar, railed: placement == .tabs)
                    .modifier(WebSlotEdges(edges: ignoredEdges))
                    // Web-first tab root: the Duo-closed rail keeps its capsule (search, bell), as the native screens had it.
                    .modifier(WebTabRail(active: placement == .tabs, hasButtons: { ShellRailButtons.drawsAny() }) { ShellRailButtons() })
                    .duoTabLoading()
                    .transition(KitMotion.page(reduce: reduceMotion))
            }
        }
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: native.role)
    }
}

#endif

@MainActor
enum MizanScreens {
    @ViewBuilder
    static func view(_ screen: MizanScreen, model: ShellModel, openWeb: @escaping () -> Void, embedded: Bool) -> some View {
        switch screen {
        case .participantJourney: ParticipantJourneyScreen(openWeb: openWeb, embedded: embedded)
        case .participantRecord: ParticipantRecordScreen(openWeb: openWeb, embedded: embedded)
        case .judgePanel: JudgePanelScreen(model: model, embedded: embedded)
        case .adminOverview, .orgOverview: AdminOverviewScreen(openWeb: openWeb, embedded: embedded)
        case .adminParticipants, .orgParticipants: AdminParticipantsScreen(openWeb: openWeb, embedded: embedded)
        case .adminResults, .orgResults: AdminResultsScreen(openWeb: openWeb, embedded: embedded)
        case .competitions: CompetitionsScreen(embedded: embedded)
        case .alerts: AlertsScreen(model: model, embedded: embedded)
        case .search: SearchScreen(model: model, embedded: embedded)
        }
    }
}

/// A navigation stack of its own on a tab or in the split view's detail; none when pushed inside «المزيد».
struct MizanNav<Content: View>: View {
    var embedded: Bool
    @ViewBuilder var content: Content
    var body: some View {
        // The bar takes the screen's own colour: not the system's white or black, which showed as a band above and below.
        #if os(iOS)
        if embedded { content.toolbarBackground(KitTheme.background, for: .navigationBar) }
        else { NavigationStack { content.modifier(ShellSidebarItem()).toolbarBackground(KitTheme.background, for: .navigationBar) } }
        #else
        // The Mac window has no navigation bar of its own to colour: the screen's toolbar items join the window's toolbar.
        if embedded { content } else { NavigationStack { content } }
        #endif
    }
}

/// «افتح في الويب» and refresh in every native screen's navigation bar.
///
/// On iPhone one group, in الجدول's order: «المزيد من الخيارات» first, then search, then the bell. On iPhone Duo closed the system
/// stacks that group as one glass capsule at the top of the side bar, above the tabs, exactly as الجدول does. ميزان has no
/// guide page, so there is no «؟» button.
struct MizanToolbar: ToolbarContent {
    var openWeb: (() -> Void)?
    var refresh: (() -> Void)?
    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .primaryAction) {
            #if os(iOS)
            Menu {
                if let refresh { Button { refresh() } label: { Label("تحديث", systemImage: "arrow.clockwise") } }
                if let openWeb { Button { openWeb() } label: { Label("افتح هذه الشاشة في الويب", systemImage: "safari") } }
            } label: { Image(systemName: "ellipsis.circle") }
                .accessibilityLabel("المزيد من الخيارات")
            ShellRailButtons()
            #else
            // Mac density: the two actions sit in the window toolbar themselves (refresh is also ⌘R in the menu bar).
            if let refresh { Button { refresh() } label: { Label("تحديث", systemImage: "arrow.clockwise") }.help("تحديث") }
            if let openWeb { Button { openWeb() } label: { Label("افتح في الويب", systemImage: "globe") }.help("افتح هذه الشاشة في الويب") }
            #endif
        }
    }
}

/// Reads the shared resource with the kit's states: skeleton, error with retry, offline line, then the content.
struct MizanBody<Content: View>: View {
    @ObservedObject private var native = MizanNative.shared
    @ViewBuilder var content: (MizanData) -> Content
    var body: some View {
        KitResourceView(resource: native.resource, retry: { native.pull() }) { data in
            content(data)
        }
    }
}

extension View {
    /// A screen's scrolling column: kit backdrop, pull to refresh, comfortable reading width on iPad and Mac.
    func mizanColumn() -> some View {
        self.frame(maxWidth: MizanMetrics.column).frame(maxWidth: .infinity).kitBackdrop()
    }

    /// The compact title in the navigation bar (iOS). A Mac window titles itself; nothing to set there.
    @ViewBuilder func mizanInlineTitle() -> some View {
        #if os(iOS)
        navigationBarTitleDisplayMode(.inline)
        #else
        self
        #endif
    }

    /// Grouped cards on iOS; the Mac's own inset list (grouped-inset does not exist on macOS).
    @ViewBuilder func mizanListStyle() -> some View {
        #if os(iOS)
        listStyle(.insetGrouped)
        #else
        listStyle(.inset)
        #endif
    }

    /// A Mac sheet is as large as its content asks; an iOS sheet takes its detents. No change on iOS.
    @ViewBuilder func mizanSheetSize() -> some View {
        #if os(macOS)
        frame(minWidth: 440, idealWidth: 480, minHeight: 360, idealHeight: 420)
        #else
        self
        #endif
    }
}

enum MizanMetrics {
    /// Comfortable reading width: iPad as before; a little wider on a Mac window.
    #if os(macOS)
    static let column: CGFloat = 860
    #else
    static let column: CGFloat = 720
    #endif
}

// MARK: - Small building blocks
struct MizanHeader: View {
    let title: String
    var detail: String?
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(KitTheme.headline()).foregroundStyle(KitTheme.textPrimary)
            Spacer()
            if let detail { Text(detail).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
        }
        .accessibilityAddTraits(.isHeader)
    }
}

/// Stat cards side by side; stacked one under the other at accessibility text sizes, where three columns cannot hold a word.
struct MizanStatRow<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var type
    @ViewBuilder var content: Content
    var body: some View {
        let layout = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: KitTheme.Space.m)) : AnyLayout(HStackLayout(spacing: KitTheme.Space.m))
        layout { content }
    }
}

struct MizanStat: View {
    let title: String
    let value: String
    var symbol: String
    var tint: Color = KitTheme.accent
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: symbol).foregroundStyle(tint)
            Text(value).font(KitTheme.number(.title)).foregroundStyle(KitTheme.textPrimary).contentTransition(.numericText())
            Text(title).font(.footnote).foregroundStyle(KitTheme.textSecondary).lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard(padding: KitTheme.Space.m)
        .accessibilityElement(children: .combine)
    }
}

struct MizanRing: View {
    let percent: Int
    var tint: Color = KitTheme.accent
    var body: some View {
        ZStack {
            Circle().stroke(KitTheme.separator.opacity(0.7), lineWidth: 8)
            Circle().trim(from: 0, to: CGFloat(min(100, max(0, percent))) / 100)
                .stroke(tint, style: StrokeStyle(lineWidth: 8, lineCap: .round)).rotationEffect(.degrees(-90))
            Text("\(percent)٪").font(.system(.subheadline, design: .rounded).weight(.bold)).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 10)
        }
        .frame(width: 64, height: 64)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(percent) بالمئة")
    }
}

struct MizanBar: View {
    @ScaledMetric(relativeTo: .footnote) private var labelWidth: CGFloat = 78
    let label: String
    let value: Int
    let maximum: Int
    var tint: Color = KitTheme.accent
    var body: some View {
        HStack(spacing: 10) {
            Text(label).font(.footnote).foregroundStyle(KitTheme.textSecondary).frame(width: labelWidth, alignment: .leading).lineLimit(2).minimumScaleFactor(0.8)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(KitTheme.separator.opacity(0.6))
                    Capsule().fill(tint).frame(width: max(4, g.size.width * CGFloat(value) / CGFloat(max(1, maximum))))
                }
            }
            .frame(height: 8)
            Text("\(value)").font(.footnote.weight(.semibold).monospacedDigit()).frame(minWidth: 30, alignment: .trailing)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label): \(value)")
    }
}

/// An inline banner for a failed or finished action (the screen stays as it was).
struct MizanBanner: View {
    let message: String
    var tone: Color = KitTheme.danger
    var symbol = "exclamationmark.circle.fill"
    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Image(systemName: symbol)
            Text(message).font(.footnote).fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(tone)
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.opacity(0.1), in: RoundedRectangle(cornerRadius: KitTheme.Radius.s, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// A line of a list: title, quiet second line, a chip or two on the trailing side.
struct MizanRowView<Trailing: View>: View {
    @Environment(\.dynamicTypeSize) private var type
    let title: String
    var subtitle: String?
    var symbol: String?
    var tint: Color = KitTheme.accent
    @ViewBuilder var trailing: Trailing
    var body: some View {
        // At accessibility sizes the chip goes under the text instead of squeezing the title to one broken word.
        let big = type.isAccessibilitySize
        HStack(alignment: .center, spacing: 12) {
            if let symbol {
                Image(systemName: symbol).font(.system(size: 15, weight: .semibold)).foregroundStyle(tint)
                    .frame(width: 32, height: 32).background(tint.opacity(0.12), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.body.weight(.medium)).foregroundStyle(KitTheme.textPrimary).lineLimit(big ? nil : 2)
                if let subtitle, !subtitle.isEmpty { Text(subtitle).font(.footnote).foregroundStyle(KitTheme.textSecondary).lineLimit(big ? nil : 2) }
                if big { trailing }
            }
            if !big {
                Spacer(minLength: 6)
                trailing
            } else {
                Spacer(minLength: 0)
            }
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
    }
}
extension MizanRowView where Trailing == EmptyView {
    init(title: String, subtitle: String? = nil, symbol: String? = nil, tint: Color = KitTheme.accent) {
        self.init(title: title, subtitle: subtitle, symbol: symbol, tint: tint) { EmptyView() }
    }
}

struct MizanLabeled: View {
    let label: String
    let value: String
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label).font(.subheadline).foregroundStyle(KitTheme.textSecondary)
            Spacer(minLength: 12)
            Text(value.isEmpty ? "—" : value).font(.subheadline.weight(.medium)).foregroundStyle(KitTheme.textPrimary).multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }
}


// MARK: - QR (drawn on the device from the same payload the page draws: no image travels)

enum MizanQR {
    private static let context = CIContext()
    static func image(_ text: String) -> CGImage? {
        guard !text.isEmpty else { return nil }
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "M"
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)) else { return nil }
        return context.createCGImage(out, from: out.extent)
    }
}

/// Dark modules on white in light and dark mode alike, so every gate scanner reads it.
struct MizanQRCode: View {
    let text: String
    var size: CGFloat = 168
    var label: String
    var body: some View {
        Group {
            if let cg = MizanQR.image(text) {
                Image(decorative: cg, scale: 1).interpolation(.none).resizable().scaledToFit()
            } else {
                Image(systemName: "qrcode").resizable().scaledToFit().foregroundStyle(.black.opacity(0.25))
            }
        }
        .frame(width: size, height: size)
        .padding(12)
        .background(Color.white, in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous).strokeBorder(Color.black.opacity(0.08), lineWidth: 1))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityAddTraits(.isImage)
    }
}

enum MizanPasteboard {
    static func copy(_ text: String) {
        #if canImport(UIKit)
        UIPasteboard.general.string = text
        #elseif canImport(AppKit)
        NSPasteboard.general.clearContents(); NSPasteboard.general.setString(text, forType: .string)
        #endif
    }
}

/// A small kicker over a card's title, as the page's `mizan-kicker`.
struct MizanKicker: View {
    let text: String
    var body: some View {
        Text(text).font(.caption.weight(.bold)).foregroundStyle(KitTheme.textSecondary).textCase(nil)
            .accessibilityHidden(true)
    }
}

/// A full-width secondary action that hands one step to the page (the page does it and records it).
struct MizanHandoffButton: View {
    let title: String
    var symbol = "safari"
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Label(title, systemImage: symbol).font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).multilineTextAlignment(.center)
        }
        .buttonStyle(.bordered).tint(KitTheme.accent).controlSize(.large)
    }
}
