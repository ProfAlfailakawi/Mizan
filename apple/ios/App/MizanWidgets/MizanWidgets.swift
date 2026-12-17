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
        if #available(iOS 17.0, *) {
            MizanQuickAccessWidget()
            MizanCarWidget()
            MizanCompetitionWidget()
        }
        if #available(iOS 16.2, *) { MizanCompetitionLiveActivity() }
        if #available(iOS 18.0, *) {
            MizanNowControl()
            MizanAlertsControl()
        }
    }
}

struct MizanEntry: TimelineEntry {
    let date: Date
    let state: MizanGlanceState
    var relevance: TimelineEntryRelevance? {
        guard case .reading(let g, .fresh, _) = state, g.relevance > 0 else { return nil }
        return TimelineEntryRelevance(score: g.relevance)
    }
    var link: URL { MizanLink.url(state.glance?.destination ?? "n.alerts") }
}

struct MizanProvider: TimelineProvider {
    func placeholder(in context: Context) -> MizanEntry { Self.sample }
    func getSnapshot(in context: Context, completion: @escaping (MizanEntry) -> Void) {
        let now = Date(), (glance, checkedAt) = Self.saved()
        completion(glance == nil && context.isPreview ? Self.sample : MizanEntry(date: now, state: .of(glance, checkedAt: checkedAt, now: now)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MizanEntry>) -> Void) {
        Task {
            let answer = await GlanceSource<MizanGlance>.mizan.refreshAndTidy()
            let now = Date(), (glance, checkedAt) = Self.saved()
            let dates = GlanceSchedule.dates(now: now, updatedAt: glance == nil ? nil : checkedAt, limits: glance?.limits ?? MizanGlance.quietLimits)
            // A running turn looks again well before it would look old; a quiet day does not spend the budget.
            let next = glance?.live == true ? now.addingTimeInterval(9 * 60) : GlanceSchedule.reload(now: now, active: false, failed: answer == .failed)
            completion(Timeline(entries: dates.map { MizanEntry(date: $0, state: .of(glance, checkedAt: checkedAt, now: $0)) }, policy: .after(next)))
        }
    }
    static func saved() -> (MizanGlance?, Date) {
        if let s = GlanceSource<MizanGlance>.mizan.saved { return (s.reading, s.checkedAt) }
        if !MizanWidgetWritten.done, let old = MizanShared.readBriefing() { return (MizanGlance.from(old), old.updatedAt) }
        return (nil, Date())
    }
    static var sample: MizanEntry {
        let english = Locale.preferredLanguages.first?.hasPrefix("ar") != true
        let g = MizanGlance(english: english, role: "participant", phase: "queue", competition: english ? "Quran competition" : "مسابقة القرآن الكريم",
                            ahead: 3, expectedAt: Int(Date().timeIntervalSince1970) + 1500, committee: english ? "Committee B" : "اللجنة الثانية",
                            hall: english ? "Main hall" : "القاعة الكبرى", day: 2, days: 4)
        return MizanEntry(date: Date(), state: .reading(g, age: .fresh, checkedAt: Date()))
    }
}

/// iOS 26 and later: the system hands the widgets their own push token; the next reading carries it to the server.
@available(iOS 26.0, *)
struct MizanWidgetPush: WidgetPushHandler {
    func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
        let source = GlanceSource<MizanGlance>.mizan
        source.vault.set(.push, text: pushInfo.token.map { String(format: "%02x", $0) }.joined())
        Task { _ = await source.refreshAndTidy() }
    }
}

extension WidgetConfiguration {
    func mizanPush() -> some WidgetConfiguration {
        if #available(iOS 26.0, *) { return pushHandler(MizanWidgetPush.self) }
        return self
    }
}

private struct MizanGround: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View { LinearGradient(colors: MizanInk.of(scheme, plain: false).ground, startPoint: .top, endPoint: .bottom) }
}

private extension View {
    /// iOS 17+: containerBackground لكل الأحجام (شفاف لشاشة القفل). iOS 16: خلفية مع حشوة للأحجام الرئيسية فقط.
    @ViewBuilder func fieldBackground(_ family: WidgetFamily, padding: CGFloat = 14) -> some View {
        let isAccessory = family == .accessoryRectangular || family == .accessoryInline || family == .accessoryCircular
        if #available(iOS 17.0, *) {
            if isAccessory { self.containerBackground(for: .widget) { Color.clear } }
            else { self.containerBackground(for: .widget) { MizanGround() } }
        } else {
            if isAccessory { self } else { self.padding(padding).background(MizanGround()) }
        }
    }
}

/// «أين دوري؟» (the kind stays, so a widget already on a Home Screen stays too).
struct MizanNowWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MizanNow", provider: MizanProvider()) { entry in
            MizanNowView(entry: entry).widgetURL(entry.link)
        }
        .configurationDisplayName("دوري الآن")
        .description("كم قبلك، أو تقدّم لجنتك، أو لجان المسابقة العاملة.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
        .accountCarPlayPolicy()
        .mizanPush()
    }
}

struct MizanNowView: View {
    let entry: MizanEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode

    private var en: Bool { entry.state.english }

    var body: some View {
        Group {
            switch family {
            case .accessoryInline: Label(entry.state.current.map(MizanGlanceWords.headline) ?? (en ? "Mizan" : "ميزان"), systemImage: "scalemass")
            case .accessoryCircular: circular
            case .accessoryRectangular: rectangular
            case .systemMedium:
                MizanNowFace(state: entry.state, wide: true, plain: mode != .fullColor, actions: buttons)
            default: MizanNowFace(state: entry.state, plain: mode != .fullColor)
            }
        }
        .environment(\.layoutDirection, en ? .leftToRight : .rightToLeft)
        // A turn and a committee are one person's own: redacted when the widget sits on a locked screen.
        .privacySensitive(entry.state != .empty)
        .fieldBackground(family)
    }

    private var buttons: AnyView? {
        if #available(iOS 17.0, *) { return AnyView(MizanWidgetButtons(glance: entry.state.glance)) }
        return nil
    }

    @ViewBuilder private var circular: some View {
        let g = entry.state.old ? nil : entry.state.current
        if let g, g.phase == "panel", let total = g.total, total > 0 {
            Gauge(value: Double(min(g.done ?? 0, total)), in: 0...Double(total)) { Image(systemName: "scalemass") } currentValueLabel: { Text(verbatim: "\(g.done ?? 0)") }
                .gaugeStyle(.accessoryCircularCapacity).widgetAccentable()
                .accessibilityLabel(Text(verbatim: MizanGlanceWords.headline(g)))
        } else {
            ZStack {
                AccessoryWidgetBackground()
                if let g, g.phase == "queue" || g.phase == "manager" {
                    VStack(spacing: 0) {
                        Text(verbatim: "\(g.phase == "queue" ? g.ahead ?? 0 : g.panels ?? 0)").font(.title2.weight(.bold).monospacedDigit()).widgetAccentable()
                        Text(g.phase == "queue" ? (en ? "ahead" : "قبلك") : (en ? "live" : "لجان")).font(.caption2)
                    }
                } else {
                    Image(systemName: g?.phase == "session" ? "person.wave.2" : "scalemass").font(.title3).widgetAccentable()
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: g.map(MizanGlanceWords.headline) ?? (en ? "Mizan" : "ميزان")))
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let g = entry.state.current {
                Text(MizanGlanceWords.headline(g)).font(.headline).lineLimit(1).minimumScaleFactor(0.7).widgetAccentable()
                let support = MizanGlanceWords.support(g)
                if !support.isEmpty { Text(support).font(.caption).lineLimit(1).minimumScaleFactor(0.8) }
                if entry.state.old { Text(en ? "May be out of date" : "ممكن تغيّر").font(.caption2).foregroundStyle(.secondary) }
                else if !g.competition.isEmpty { Text(g.competition).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
            } else {
                Text(entry.state == .empty ? (en ? "Open Mizan" : "افتح ميزان") : MizanGlanceWords.openApp(en)).font(.headline).lineLimit(2).minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// «ما موعدي القادم؟» (the kind stays).
@available(iOS 17.0, *)
struct MizanQuickAccessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MizanQuickAccess", provider: MizanProvider()) { entry in
            MizanAppointmentView(entry: entry).widgetURL(entry.link)
        }
        .configurationDisplayName("موعدي القادم")
        .description("المسابقة واليوم واللجنة والقاعة.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .accountCarPlayPolicy()
        .mizanPush()
    }
}

@available(iOS 17.0, *)
private struct MizanAppointmentView: View {
    let entry: MizanEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        MizanAppointmentFace(state: entry.state, size: family == .systemSmall ? .small : family == .systemLarge ? .large : .medium, plain: mode != .fullColor,
                             actions: family == .systemLarge ? AnyView(MizanWidgetButtons(glance: entry.state.glance)) : nil)
            .privacySensitive(entry.state != .empty)
            .fieldBackground(family)
    }
}

/// For CarPlay's widget screen: how many are before you and the expected time.
@available(iOS 17.0, *)
struct MizanCarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MizanCar", provider: MizanProvider()) { entry in
            MizanCarView(entry: entry).widgetURL(entry.link)
        }
        .configurationDisplayName("دوري في السيارة")
        .description("كم قبلك والوقت المتوقع، برقم كبير.")
        .supportedFamilies([.systemSmall])
        .mizanPush()
    }
}

@available(iOS 17.0, *)
private struct MizanCarView: View {
    let entry: MizanEntry
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        MizanCarFace(state: entry.state, plain: mode != .fullColor).privacySensitive(entry.state != .empty).fieldBackground(.systemSmall)
    }
}

// MARK: - «مسابقة محددة» (iOS 17, the manager of more than one competition)

@available(iOS 17.0, *)
struct MizanCompetitionEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "مسابقة" }
    static var defaultQuery = MizanCompetitionQuery()
    var id: String
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static var all: [MizanCompetitionEntity] {
        [MizanCompetitionEntity(id: "", name: "تلقائي")] + (MizanCompetitionStore.load()?.list ?? []).map { MizanCompetitionEntity(id: $0.id, name: $0.name) }
    }
}

@available(iOS 17.0, *)
struct MizanCompetitionQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [MizanCompetitionEntity] {
        // A competition that is gone keeps its id, so the widget can say it fell back to automatic.
        identifiers.map { id in MizanCompetitionEntity.all.first { $0.id == id } ?? MizanCompetitionEntity(id: id, name: "غير متاحة") }
    }
    func suggestedEntities() async throws -> [MizanCompetitionEntity] { MizanCompetitionEntity.all }
    func defaultResult() async -> MizanCompetitionEntity? { MizanCompetitionEntity.all.first }
}

@available(iOS 17.0, *)
struct MizanCompetitionIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "مسابقة محددة"
    @Parameter(title: "المسابقة") var competition: MizanCompetitionEntity?
}

@available(iOS 17.0, *)
struct MizanCompetitionEntry: TimelineEntry {
    let date: Date
    var card: MizanCompetitionCard?
    var english = false
    var lost = false
    var age: GlanceAge = .fresh
    var checkedAt = Date()
}

@available(iOS 17.0, *)
struct MizanCompetitionProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> MizanCompetitionEntry {
        MizanCompetitionEntry(date: Date(), card: MizanCompetitionCard(id: "a", name: "مسابقة القرآن الكريم", status: "live", venue: "القاعة الكبرى", startDate: "", day: 2, days: 4, current: true))
    }
    func snapshot(for configuration: MizanCompetitionIntent, in context: Context) async -> MizanCompetitionEntry {
        let e = entry(configuration, at: Date())
        return e.card == nil && context.isPreview ? placeholder(in: context) : e
    }
    func timeline(for configuration: MizanCompetitionIntent, in context: Context) async -> Timeline<MizanCompetitionEntry> {
        let now = Date(), saved = MizanCompetitionStore.load()
        let dates = GlanceSchedule.dates(now: now, updatedAt: saved?.savedAt, limits: MizanGlance.quietLimits)
        return Timeline(entries: dates.map { entry(configuration, at: $0) }, policy: .after(GlanceSchedule.reload(now: now, active: false)))
    }
    private func entry(_ configuration: MizanCompetitionIntent, at date: Date) -> MizanCompetitionEntry {
        guard let saved = MizanCompetitionStore.load() else { return MizanCompetitionEntry(date: date) }
        let picked = MizanCompetitionCard.pick(configuration.competition?.id, from: saved.list)
        return MizanCompetitionEntry(date: date, card: picked.card, english: saved.english, lost: picked.lost,
                                     age: MizanGlance.quietLimits.age(of: saved.savedAt, at: date), checkedAt: saved.savedAt)
    }
}

@available(iOS 17.0, *)
struct MizanCompetitionWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "MizanCompetition", intent: MizanCompetitionIntent.self, provider: MizanCompetitionProvider()) { entry in
            MizanCompetitionView(entry: entry).widgetURL(MizanLink.url("n.competitions"))
        }
        .configurationDisplayName("مسابقة محددة")
        .description("لمن يدير أكثر من مسابقة: اختر واحدة أو اتركها تلقائية.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .accountCarPlayPolicy()
    }
}

@available(iOS 17.0, *)
private struct MizanCompetitionView: View {
    let entry: MizanCompetitionEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        MizanCompetitionFace(card: entry.card, english: entry.english, lost: entry.lost, age: entry.age, checkedAt: entry.checkedAt,
                             wide: family == .systemMedium, plain: mode != .fullColor)
            .privacySensitive(entry.card != nil)
            .fieldBackground(family)
    }
}

// MARK: - Interactive widget buttons (iOS 17) and Control Center controls (iOS 18)

/// «دوري / لجنتي / المسابقات» and «التنبيهات»: each opens the app on that screen (the intents run in the app, which checks the
/// destination against the signed-in account).
@available(iOS 17.0, *)
private struct MizanWidgetButtons: View {
    let glance: MizanGlance?
    @Environment(\.widgetRenderingMode) private var mode
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let briefing = MizanShared.readBriefing()
        HStack(spacing: 8) {
            Button(intent: OpenMizanNowIntent()) {
                Label(MizanQuickOpen.label(briefing, english: glance?.english ?? false), systemImage: MizanQuickOpen.symbol(briefing)).frame(maxWidth: .infinity)
            }
            Button(intent: OpenMizanAlertsIntent()) {
                Label(glance?.english == true ? "Alerts" : "التنبيهات", systemImage: "bell").frame(maxWidth: .infinity)
            }
        }
        .font(.caption.weight(.semibold))
        .lineLimit(1)
        .buttonStyle(.bordered)
        .tint(MizanInk.of(scheme, plain: mode != .fullColor).gold)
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
