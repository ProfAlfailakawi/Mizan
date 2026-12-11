import WidgetKit
import SwiftUI
import AppIntents
#if canImport(ActivityKit) && os(iOS)
import ActivityKit
#endif

@main
struct MizanWidgetsBundle: WidgetBundle {
    var body: some Widget {
        MizanNowWidget()
        if #available(iOS 16.2, *) { MizanCompetitionLiveActivity() }
        if #available(iOS 18.0, *) {
            MizanNowControl()
            MizanAlertsControl()
        }
    }
}

struct MizanEntry: TimelineEntry {
    let date: Date
    let briefing: MizanBriefing?
}

struct MizanProvider: TimelineProvider {
    func placeholder(in context: Context) -> MizanEntry { MizanEntry(date: Date(), briefing: Self.sample) }
    func getSnapshot(in context: Context, completion: @escaping (MizanEntry) -> Void) {
        completion(MizanEntry(date: Date(), briefing: MizanShared.readBriefing() ?? (context.isPreview ? Self.sample : nil)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MizanEntry>) -> Void) {
        let now = Date()
        completion(Timeline(entries: [MizanEntry(date: now, briefing: MizanShared.readBriefing())], policy: .after(now.addingTimeInterval(30 * 60))))
    }
    static let sample = MizanBriefing(account: "", role: "participant", updatedAt: Date(), headline: "قبلك 3 في الطابور",
                                      detail: "انتظار تقريبي 24 دقيقة", primary: 1, primaryLabel: "تنبيه جديد", secondary: 3, secondaryLabel: "قبلك", destination: "journey")
}

struct MizanNowWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MizanNow", provider: MizanProvider()) { entry in
            MizanNowView(entry: entry).widgetURL(MizanLink.url(entry.briefing?.destination ?? "n.alerts"))
        }
        .configurationDisplayName("ميزان")
        .description("أين وصلتَ الآن: دورك أو لجنتك أو مسابقتك.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    }
}

private extension View {
    /// iOS 17+: containerBackground لكل الأحجام (شفاف لشاشة القفل). iOS 16: خلفية مع حشوة للأحجام الرئيسية فقط.
    @ViewBuilder func fieldBackground(_ family: WidgetFamily) -> some View {
        let isAccessory = family == .accessoryRectangular || family == .accessoryInline || family == .accessoryCircular
        if #available(iOS 17.0, *) {
            if isAccessory { self.containerBackground(for: .widget) { Color.clear } }
            else { self.containerBackground(for: .widget) { MizanPalette.field } }
        } else {
            if isAccessory { self } else { self.padding(14).background(MizanPalette.field) }
        }
    }
}

struct MizanNowView: View {
    let entry: MizanEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            switch family {
            case .accessoryInline: inline
            case .accessoryCircular: circular
            case .accessoryRectangular: rectangular
            case .systemMedium: medium
            default: small
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
        // Queue position and status are about one person: redacted when the widget sits on the Lock Screen.
        .privacySensitive()
        .fieldBackground(family)
    }

    private var inline: some View {
        if let b = entry.briefing { Text(b.headline) } else { Text("ميزان") }
    }

    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Text("\(entry.briefing?.primary ?? 0)").font(.title3.weight(.bold).monospacedDigit())
                Image(systemName: "bell").font(.caption2)
            }
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let b = entry.briefing {
                Text("ميزان").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
                Text(b.headline).font(.headline).lineLimit(2)
                if !b.detail.isEmpty { Text(b.detail).font(.caption).lineLimit(1) }
            } else { Text("افتح ميزان").font(.headline) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("ميزان", systemImage: "scalemass").font(.caption.weight(.semibold)).foregroundStyle(MizanPalette.gold)
            Spacer(minLength: 0)
            if let b = entry.briefing {
                Text(b.headline).font(.headline).foregroundStyle(.white).lineLimit(3)
                if !b.detail.isEmpty { Text(b.detail).font(.caption).foregroundStyle(.white.opacity(0.8)).lineLimit(2) }
                if b.primary > 0 { Text("\(b.primary) \(b.primaryLabel)").font(.caption2.weight(.semibold)).foregroundStyle(MizanPalette.gold).lineLimit(1) }
            } else { Text("افتح ميزان").font(.headline).foregroundStyle(.white) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var medium: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("ميزان", systemImage: "scalemass").font(.caption.weight(.semibold)).foregroundStyle(MizanPalette.gold)
                    Spacer(minLength: 0)
                    if let b = entry.briefing {
                        Text(b.headline).font(.title3.weight(.bold)).foregroundStyle(.white).lineLimit(2)
                        if !b.detail.isEmpty { Text(b.detail).font(.caption).foregroundStyle(.white.opacity(0.8)).lineLimit(hasButtons ? 1 : 2) }
                    } else { Text("افتح ميزان").font(.title3.weight(.bold)).foregroundStyle(.white) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let b = entry.briefing {
                    VStack(alignment: .leading, spacing: 10) {
                        stat(b.primary, b.primaryLabel)
                        if !b.secondaryLabel.isEmpty { stat(b.secondary, b.secondaryLabel) }
                    }
                    .frame(width: 112, alignment: .leading)
                }
            }
            if #available(iOS 17.0, *) { MizanWidgetButtons(briefing: entry.briefing) }
        }
    }

    private var hasButtons: Bool { if #available(iOS 17.0, *) { return true } else { return false } }

    private func stat(_ n: Int, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(n)").font(.title2.weight(.bold).monospacedDigit()).foregroundStyle(n > 0 ? MizanPalette.gold : .white)
            Text(label).font(.caption2).foregroundStyle(.white.opacity(0.75)).lineLimit(2)
        }
    }
}

// MARK: - Interactive widget buttons (iOS 17) and Control Center controls (iOS 18)

/// «دوري / لجنتي / المسابقات» and «التنبيهات»: each opens the app on that screen (the intents run in the app, which checks the
/// destination against the signed-in account). The first label names the role's own place, so, like the rest of the widget,
/// it is redacted while the device is locked (no role is revealed).
@available(iOS 17.0, *)
private struct MizanWidgetButtons: View {
    let briefing: MizanBriefing?
    var body: some View {
        HStack(spacing: 8) {
            Button(intent: OpenMizanNowIntent()) {
                Label(MizanQuickOpen.label(briefing), systemImage: MizanQuickOpen.symbol(briefing)).frame(maxWidth: .infinity)
            }
            Button(intent: OpenMizanAlertsIntent()) {
                Label("التنبيهات", systemImage: "bell").frame(maxWidth: .infinity)
            }
        }
        .font(.caption.weight(.semibold))
        .lineLimit(1)
        .buttonStyle(.bordered)
        .tint(MizanPalette.gold)
    }
}

/// Control Center, Lock Screen and Action button: opens where the person's competition stands now.
@available(iOS 18.0, *)
struct MizanNowControl: ControlWidget {
    static let kind = "com.dralfailakawi.mizan.now-control"
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: OpenMizanNowIntent()) {
                Label("ميزان الآن", systemImage: "scalemass")
            }
        }
        .displayName("ميزان الآن")
        .description("يفتح ميزان على دورك أو لجنتك أو مسابقاتك.")
    }
}

/// Control Center: opens the alerts screen.
@available(iOS 18.0, *)
struct MizanAlertsControl: ControlWidget {
    static let kind = "com.dralfailakawi.mizan.alerts-control"
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: OpenMizanAlertsIntent()) {
                Label("تنبيهات ميزان", systemImage: "bell")
            }
        }
        .displayName("تنبيهات ميزان")
        .description("يفتح تنبيهاتك في ميزان.")
    }
}

// MARK: - Live Activity: a turn in the queue, a turn in the committee, a judging session

#if canImport(ActivityKit) && os(iOS)
/// Contrast: white (and white at 80 %) on the green-to-deep-green ground is >= 7:1; the gold is the shell's own and reads at >= 6:1 on
/// the deep green. The card keeps its own dark ground in light and dark appearance alike. Digits are always Latin.
private enum LiveInk {
    static let secondary = Color.white.opacity(0.80)
}

private extension View {
    /// The system's clock follows the device's numerals; the site uses Latin digits everywhere, so the card does too.
    func latinDigits() -> some View { environment(\.locale, Locale(identifier: "en_US_POSIX")) }
}

private enum MizanLiveText {
    /// «دورك بعد 3», «تفضّل الآن», «اختبرت 7 من 20», «تم اختبارك» (MizanLiveState.headline).
    static func symbol(_ s: MizanLiveState) -> String {
        switch s.kind {
        case .queue: return "person.3.sequence.fill"
        case .session: return "checkmark.seal.fill"
        case .panel: return "scalemass.fill"
        case .done: return "checkmark.circle.fill"
        }
    }
    static func staleHint(_ english: Bool) -> String { english ? "Open the app to refresh" : "افتح التطبيق للتحديث" }
    static func timerCaption(_ s: MizanLiveState) -> String {
        s.kind == .panel ? (s.english ? "Session" : "الجلسة") : (s.english ? "Expected" : "المتوقع")
    }
    /// The whole card as one VoiceOver sentence.
    static func spoken(_ s: MizanLiveState, stale: Bool) -> String {
        LiveSentence.join([s.english ? "Mizan" : "ميزان", s.headline, s.detail, stale ? staleHint(s.english) : ""], english: s.english)
    }
}

/// The running clock of a card: a judge's session time counts up, a participant's expected turn counts down.
private enum MizanLiveClock {
    case up(Date), down(ClosedRange<Date>)
    static func of(_ s: MizanLiveState, now: Date = Date()) -> MizanLiveClock? {
        if s.kind == .panel { return s.startedAt.flatMap { $0 <= now ? .up($0) : nil } }
        // One reading of the clock: a range whose start has passed its end would trap.
        if s.kind == .queue, let end = s.timerEnd(at: now) { return .down(now...end) }
        return nil
    }
}

@available(iOS 16.2, *)
struct MizanCompetitionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MizanLiveAttributes.self) { context in
            LiveFamily {
                MizanLiveSmallCard(state: context.state, stale: context.isStale)
            } full: {
                MizanLiveCard(state: context.state, stale: context.isStale)
            }
            .activityBackgroundTint(MizanPalette.deep)
            .activitySystemActionForegroundColor(MizanPalette.gold)
            .widgetURL(MizanLink.url(context.state.destination))
        } dynamicIsland: { context in
            let s = context.state
            let stale = context.isStale
            let link = MizanLink.url(s.destination)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Link(destination: link) { MizanLiveGlyph(state: s).frame(width: 34, height: 34) }
                        .accessibilityLabel(Text(verbatim: s.english ? "Mizan" : "ميزان"))
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Link(destination: link) {
                        MizanLiveValue(state: s, stale: stale).font(.title3.weight(.bold)).foregroundStyle(.white)
                            .frame(maxWidth: 84, alignment: .trailing)
                    }
                    .liveDirection(english: s.english).privacySensitive()
                }
                DynamicIslandExpandedRegion(.center) {
                    Link(destination: link) {
                        Text(verbatim: s.headline).font(.subheadline.weight(.semibold)).foregroundStyle(.white).lineLimit(2).liveNumeric()
                    }
                    .liveDirection(english: s.english).liveTypeCap().privacySensitive()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 8) {
                        Link(destination: link) {
                            Text(verbatim: stale ? MizanLiveText.staleHint(s.english) : s.detail)
                                .font(.caption).foregroundStyle(stale ? MizanPalette.gold : LiveInk.secondary).lineLimit(2)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .privacySensitive()
                        if #available(iOS 17.0, *), s.kind != .done { MizanLiveHideButton(english: s.english) }
                    }
                    .liveDirection(english: s.english).liveTypeCap()
                }
            } compactLeading: {
                Image(systemName: MizanLiveText.symbol(s)).foregroundStyle(MizanPalette.gold)
                    .accessibilityLabel(Text(verbatim: MizanLiveText.spoken(s, stale: stale)))
            } compactTrailing: {
                MizanLiveCompactValue(state: s, stale: stale).font(.caption.weight(.semibold)).frame(maxWidth: 48)
                    .liveDirection(english: s.english).liveTypeCap().privacySensitive()
            } minimal: {
                Image(systemName: stale ? "arrow.triangle.2.circlepath" : MizanLiveText.symbol(s)).foregroundStyle(MizanPalette.gold)
                    .accessibilityLabel(Text(verbatim: MizanLiveText.spoken(s, stale: stale)))
            }
            .keylineTint(MizanPalette.gold)
            .widgetURL(link)
        }
        .liveSmallFamily()
    }
}

/// «إخفاء»: ends the card for this event (HideMizanLiveCardIntent). Never shows anyone's data.
@available(iOS 17.0, *)
private struct MizanLiveHideButton: View {
    let english: Bool
    var body: some View {
        Button(intent: HideMizanLiveCardIntent()) {
            Label(english ? "Hide" : "إخفاء", systemImage: "eye.slash")
        }
        .font(.caption2.weight(.semibold))
        .buttonStyle(.bordered)
        .tint(MizanPalette.gold)
    }
}

/// The value beside the headline: the clock when the card has one, else the count. An old reading shows no number.
@available(iOS 16.2, *)
private struct MizanLiveValue: View {
    let state: MizanLiveState
    let stale: Bool
    var body: some View {
        if stale {
            Image(systemName: "arrow.triangle.2.circlepath").foregroundStyle(MizanPalette.gold)
                .accessibilityLabel(Text(verbatim: MizanLiveText.staleHint(state.english)))
        } else if let clock = MizanLiveClock.of(state) {
            Group {
                switch clock {
                case .up(let start): Text(start, style: .timer)
                case .down(let range): Text(timerInterval: range, pauseTime: nil, countsDown: true, showsHours: false)
                }
            }
            .monospacedDigit().multilineTextAlignment(.trailing).latinDigits()
            .accessibilityLabel(Text(verbatim: MizanLiveText.timerCaption(state)))
        } else if state.kind == .session || state.kind == .done {
            Image(systemName: "checkmark").foregroundStyle(MizanPalette.gold).accessibilityHidden(true)
        } else {
            Text(verbatim: String(state.kind == .panel ? state.done : state.count)).liveNumeric()
        }
    }
}

@available(iOS 16.2, *)
private struct MizanLiveCompactValue: View {
    let state: MizanLiveState
    let stale: Bool
    var body: some View {
        if stale {
            Image(systemName: "arrow.triangle.2.circlepath").foregroundStyle(MizanPalette.gold)
                .accessibilityLabel(Text(verbatim: MizanLiveText.staleHint(state.english)))
        } else if state.kind == .session || state.kind == .done {
            Image(systemName: "checkmark").foregroundStyle(MizanPalette.gold)
        } else if state.kind == .panel, let total = state.total, total > 0 {
            Text(verbatim: "\(state.done)/\(total)").liveNumeric()
        } else {
            Text(verbatim: String(state.count)).liveNumeric()
        }
    }
}

@available(iOS 16.2, *)
private struct MizanLiveGlyph: View {
    let state: MizanLiveState
    @Environment(\.isLuminanceReduced) private var dimmed
    var body: some View {
        ZStack {
            Circle().fill(Color.white.opacity(dimmed ? 0.06 : 0.14))
            Image(systemName: MizanLiveText.symbol(state)).font(.subheadline.weight(.bold))
                .foregroundStyle(LiveDim.color(MizanPalette.gold, dimmed))
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .accessibilityHidden(true)
    }
}

@available(iOS 16.2, *)
private struct MizanLiveCard: View {
    let state: MizanLiveState
    let stale: Bool
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.isLuminanceReduced) private var dimmed
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .center, spacing: 12) {
                if !type.isAccessibilitySize { MizanLiveGlyph(state: state).frame(width: 40, height: 40) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: state.english ? "Mizan" : "ميزان").font(.caption.weight(.semibold)).foregroundStyle(LiveDim.color(MizanPalette.gold, dimmed))
                    Text(verbatim: state.headline).font(.headline).foregroundStyle(.white)
                        .lineLimit(2).minimumScaleFactor(0.8).liveNumeric()
                    if !type.isAccessibilitySize, !state.detail.isEmpty {
                        Text(verbatim: state.detail).font(.subheadline).foregroundStyle(LiveInk.secondary).lineLimit(2)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    MizanLiveValue(state: state, stale: stale).font(.title2.weight(.bold)).foregroundStyle(.white)
                    if !stale, MizanLiveClock.of(state) != nil {
                        Text(verbatim: MizanLiveText.timerCaption(state)).font(.caption2).foregroundStyle(LiveInk.secondary)
                    }
                }
                .frame(minWidth: 56, maxWidth: 96, alignment: .trailing)
            }
            .liveSpoken(MizanLiveText.spoken(state, stale: stale))
            // The turn is one person's own: the system's redaction applies where it applies it.
            .privacySensitive()
            HStack(spacing: 8) {
                if stale {
                    Label(MizanLiveText.staleHint(state.english), systemImage: "arrow.triangle.2.circlepath").font(.caption2)
                        .foregroundStyle(MizanPalette.gold).accessibilityHidden(true)
                }
                Spacer(minLength: 0)
                if #available(iOS 17.0, *), state.kind != .done { MizanLiveHideButton(english: state.english) }
            }
        }
        .padding(16)
        .background(dimmed ? AnyShapeStyle(LiveDim.background(MizanPalette.deep, true)) : AnyShapeStyle(MizanPalette.field))
        .liveDirection(english: state.english)
        .liveTypeCap()
    }
}

/// Apple Watch Smart Stack and CarPlay: the one line that matters, and the committee or hall under it.
@available(iOS 16.2, *)
private struct MizanLiveSmallCard: View {
    let state: MizanLiveState
    let stale: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Label(state.english ? "Mizan" : "ميزان", systemImage: MizanLiveText.symbol(state))
                .font(.caption2.weight(.semibold)).foregroundStyle(MizanPalette.gold)
            Text(verbatim: state.headline).font(.headline).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.7).liveNumeric()
            Text(verbatim: stale ? MizanLiveText.staleHint(state.english) : state.detail)
                .font(.caption2).foregroundStyle(stale ? MizanPalette.gold : LiveInk.secondary).lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(8)
        .liveSpoken(MizanLiveText.spoken(state, stale: stale))
        .privacySensitive()
        .liveDirection(english: state.english)
        .liveTypeCap()
    }
}
#endif
