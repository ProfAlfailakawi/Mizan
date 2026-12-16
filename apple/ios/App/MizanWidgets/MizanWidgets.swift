import WidgetKit
import SwiftUI
import AppIntents
#if canImport(ActivityKit) && os(iOS)
import ActivityKit
#endif

@main
struct MizanWidgetsBundle: WidgetBundle {
    var body: some Widget {
        if #available(iOS 17.0, *) { MizanQuickAccessWidget() }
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
        .accountCarPlayPolicy()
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
/// The faces are in Shared/MizanLiveFaces.swift (the kit's renderer: one hero, the shell's ground, Lock Screen, island, small
/// family, Always-On); this file only places them in an ActivityConfiguration and adds the one «إخفاء» button.
@available(iOS 16.2, *)
struct MizanCompetitionLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MizanLiveAttributes.self) { context in
            LiveFamily {
                MizanLiveSmallCard(state: context.state, stale: context.isStale)
            } full: {
                MizanLiveLockCard(state: context.state, stale: context.isStale)
            }
            .activityBackgroundTint(MizanPalette.deep)
            .activitySystemActionForegroundColor(MizanPalette.gold)
            .widgetURL(MizanLink.url(context.state.destination))
        } dynamicIsland: { context in
            let s = context.state
            let stale = context.isStale
            let link = MizanLink.url(s.destination)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    Link(destination: link) {
                        LiveRenderStyleReader {
                            MizanLiveCard(state: s, stale: stale, surface: .expanded)
                        }
                    }
                    .privacySensitive()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 8) {
                        MizanLiveClockRow(state: s, stale: stale)
                        Spacer(minLength: 0)
                        if #available(iOS 17.0, *), s.kind != .done { MizanLiveHideButton(english: s.english) }
                    }
                    .liveDirection(english: s.english).liveTypeCap()
                }
            } compactLeading: {
                MizanLiveCompactLeading(state: s, stale: stale)
            } compactTrailing: {
                MizanLiveCompactTrailing(state: s, stale: stale).frame(maxWidth: 56)
                    .liveDirection(english: s.english).liveTypeCap().privacySensitive()
            } minimal: {
                MizanLiveMinimal(state: s, stale: stale)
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

/// The Lock Screen: the kit's card on the shell's own ground (dark in light and dark alike), with the clock row and «إخفاء».
@available(iOS 16.2, *)
private struct MizanLiveLockCard: View {
    let state: MizanLiveState
    let stale: Bool
    @Environment(\.isLuminanceReduced) private var dimmed
    var body: some View {
        LiveRenderStyleReader {
            MizanLiveCard(state: state, stale: stale, surface: dimmed ? .alwaysOn : .lockScreen) {
                HStack(spacing: 8) {
                    MizanLiveClockRow(state: state, stale: stale)
                    Spacer(minLength: 0)
                    if #available(iOS 17.0, *), state.kind != .done { MizanLiveHideButton(english: state.english).opacity(dimmed ? 0.55 : 1) }
                }
            }
        }
        // The turn is one person's own: the system's redaction applies where it applies it.
        .privacySensitive()
        .background(dimmed ? AnyShapeStyle(LiveDim.background(MizanPalette.deep, true)) : AnyShapeStyle(MizanPalette.field))
        .liveTypeCap()
    }
}

/// Apple Watch Smart Stack and CarPlay: the hero and a thin shape.
@available(iOS 16.2, *)
private struct MizanLiveSmallCard: View {
    let state: MizanLiveState
    let stale: Bool
    var body: some View {
        LiveRenderStyleReader { MizanLiveCard(state: state, stale: stale, surface: .small) }
            .privacySensitive()
            .liveTypeCap()
    }
}
#endif


// Home Screen reading of the app's existing, role-scoped briefing.
@available(iOS 17.0, *)
struct MizanQuickAccessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MizanQuickAccess", provider: MizanProvider()) { entry in
            QuickPanel(title: "ميزان", tint: Color(red: 0.0902, green: 0.3020, blue: 0.2627),
                first: ("التنبيهات", "bell", MizanLink.url("n.alerts")),
                second: ("رحلتي", "person", MizanLink.url("journey")), reading: reading(entry), symbol: "scale.3d")
        }
        .configurationDisplayName("ميزان · نظرة موجزة")
        .description("نظرة على المعلومات المتاحة في التطبيق.")
        .supportedFamilies([.systemMedium, .systemLarge])
        .accountCarPlayPolicy()
    }

    private func reading(_ entry: MizanEntry) -> QuickReading? {
        guard let b = entry.briefing, !b.account.isEmpty else { return nil }
        return QuickReading(headline: b.headline, detail: b.detail,
            metrics: [(b.primaryLabel, b.primary), (b.secondaryLabel, b.secondary)],
            url: MizanLink.url(b.destination), date: b.updatedAt, english: false)
    }
}

@available(iOS 17.0, *)
private struct QuickReading {
    var headline: String
    var detail: String
    var metrics: [(String, Int)]
    var url: URL
    var date: Date?
    var english = false
    var progress: Double? = nil
}

@available(iOS 17.0, *)
private struct QuickPanel: View {
    let title: String
    let tint: Color
    let first: (String, String, URL)
    let second: (String, String, URL)
    let reading: QuickReading?
    let symbol: String
    @Environment(\.widgetFamily) private var family

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 7) {
                Image(systemName: symbol).font(.caption.weight(.semibold))
                    .padding(6).background(.white.opacity(0.17), in: Circle())
                Text(title).font(.subheadline.weight(.semibold))
                Spacer(minLength: 0)
                if let date = reading?.date {
                    Text(date, style: .relative).font(.caption2).foregroundStyle(.white.opacity(0.8))
                }
            }
            if let reading {
                Link(destination: reading.url) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(reading.headline).font(.headline.weight(.semibold)).lineLimit(family == .systemLarge ? 4 : 2)
                        if !reading.detail.isEmpty {
                            Text(reading.detail).font(.caption).foregroundStyle(.white.opacity(0.84)).lineLimit(2)
                        }
                        if let progress = reading.progress {
                            ProgressView(value: progress).tint(.white)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }.privacySensitive()
                if !reading.metrics.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(Array(reading.metrics.prefix(2).enumerated()), id: \.offset) { _, metric in
                            HStack(spacing: 5) {
                                Text("\(metric.1)").font(.subheadline.monospacedDigit().weight(.bold))
                                Text(metric.0).font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 5)
                            .background(.white.opacity(0.15), in: RoundedRectangle(cornerRadius: 9))
                        }
                    }.privacySensitive()
                }
            }
            if family == .systemLarge || reading == nil {
                Spacer(minLength: 0)
                HStack(spacing: 8) {
                    shortcut(first)
                    shortcut(second)
                }
            }
        }
        .foregroundStyle(.white)
        .environment(\.layoutDirection, reading?.english == true ? .leftToRight : .rightToLeft)
        .containerBackground(for: .widget) {
            ZStack(alignment: .topTrailing) {
                LinearGradient(colors: [tint, tint.opacity(0.85), Color(white: 0.09)], startPoint: .topLeading, endPoint: .bottomTrailing)
                Circle().stroke(.white.opacity(0.08), lineWidth: 20).frame(width: 120, height: 120).offset(x: 35, y: -65)
            }.clipped()
        }
    }

    private func shortcut(_ item: (String, String, URL)) -> some View {
        Link(destination: item.2) {
            HStack(spacing: 6) {
                Image(systemName: item.1).font(.caption.weight(.semibold))
                Text(item.0).font(.caption.weight(.semibold)).lineLimit(2)
                Spacer(minLength: 0)
            }.padding(9).frame(maxWidth: .infinity, alignment: .leading)
                .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 11))
        }
    }
}

/// CarPlay displays small widgets in a shared vehicle. Keep account-specific screens disfavored there.
extension WidgetConfiguration {
    func accountCarPlayPolicy() -> some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return disfavoredLocations(carPlayAccountLocations, for: [.systemSmall])
        }
        return self
    }
}

@available(iOS 17.0, *)
private var carPlayAccountLocations: [WidgetLocation] {
    if #available(iOS 26.0, *) { return [.carPlay] }
    return []
}
