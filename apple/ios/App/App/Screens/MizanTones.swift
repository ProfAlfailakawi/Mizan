import SwiftUI

/// Colours that carry meaning (never decoration): the kit's status colours.
enum MizanTone {
    static func participant(_ s: String) -> Color {
        switch s {
        case "approved", "checked_in", "tested", "certified": return KitTheme.success
        case "rejected": return KitTheme.danger
        case "in_queue", "in_session": return KitTheme.info
        case "appealed", "under_review": return KitTheme.warning
        default: return KitTheme.textSecondary
        }
    }
    static func committee(_ s: String) -> Color {
        switch s {
        case "ready": return KitTheme.success
        case "testing": return KitTheme.info
        case "paused": return KitTheme.warning
        case "offline": return KitTheme.danger
        default: return KitTheme.textSecondary
        }
    }
    static func competition(_ s: String) -> Color {
        switch s {
        case "live", "registration_open": return KitTheme.success
        case "paused": return KitTheme.warning
        case "results_sealed", "results_published", "completed": return KitTheme.accent
        default: return KitTheme.textSecondary
        }
    }
    static func result(_ s: String) -> Color { s == "published" || s == "sealed" ? KitTheme.success : KitTheme.warning }
    static func priority(_ p: String) -> Color { p == "urgent" ? KitTheme.danger : p == "important" ? KitTheme.warning : KitTheme.textSecondary }
}

/// The journey as five quiet stations; the current one is marked and the finished ones are filled.
struct MizanJourneyBar: View {
    let stage: Int
    /// The participant's five stations by default; the competition's six on the overview.
    var steps: [String] = MizanText.journeySteps
    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { i, label in
                let n = i + 1
                VStack(spacing: 6) {
                    ZStack {
                        Circle().fill(n < stage ? KitTheme.accent : (n == stage ? KitTheme.accent.opacity(0.18) : KitTheme.separator.opacity(0.5)))
                        if n < stage { Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.white) }
                        else { Text("\(n)").font(.caption2.weight(.bold).monospacedDigit()).foregroundStyle(n == stage ? KitTheme.accent : KitTheme.textSecondary) }
                    }
                    .frame(width: 26, height: 26)
                    .overlay(Circle().strokeBorder(KitTheme.accent, lineWidth: n == stage ? 1.5 : 0))
                    Text(label).font(.caption2.weight(n == stage ? .bold : .regular))
                        .foregroundStyle(n == stage ? KitTheme.textPrimary : KitTheme.textSecondary)
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(label)، \(n < stage ? "مكتملة" : n == stage ? "أنت هنا" : "لاحقًا")")
            }
        }
    }
}
