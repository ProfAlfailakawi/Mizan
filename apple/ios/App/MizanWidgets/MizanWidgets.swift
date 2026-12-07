import WidgetKit
import SwiftUI

@main
struct MizanWidgetsBundle: WidgetBundle {
    var body: some Widget { MizanNowWidget() }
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
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Label("ميزان", systemImage: "scalemass").font(.caption.weight(.semibold)).foregroundStyle(MizanPalette.gold)
                Spacer(minLength: 0)
                if let b = entry.briefing {
                    Text(b.headline).font(.title3.weight(.bold)).foregroundStyle(.white).lineLimit(2)
                    if !b.detail.isEmpty { Text(b.detail).font(.caption).foregroundStyle(.white.opacity(0.8)).lineLimit(2) }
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
    }

    private func stat(_ n: Int, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(n)").font(.title2.weight(.bold).monospacedDigit()).foregroundStyle(n > 0 ? MizanPalette.gold : .white)
            Text(label).font(.caption2).foregroundStyle(.white.opacity(0.75)).lineLimit(2)
        }
    }
}
