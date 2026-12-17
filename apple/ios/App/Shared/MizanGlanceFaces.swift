import SwiftUI
import WidgetKit

// MARK: - The widgets' faces
//
// Plain SwiftUI, so the widget extension and the screenshot gallery draw the same thing.

enum MizanGlanceState: Equatable {
    case reading(MizanGlance, age: GlanceAge, checkedAt: Date)
    /// Never signed in, signed out, or nothing of theirs to show.
    case empty

    static func of(_ glance: MizanGlance?, checkedAt: Date, now: Date) -> MizanGlanceState {
        guard let glance else { return .empty }
        return .reading(glance, age: glance.age(checkedAt: checkedAt, now: now), checkedAt: checkedAt)
    }
    var glance: MizanGlance? { if case .reading(let g, _, _) = self { return g }; return nil }
    /// Nil when too old to repeat.
    var current: MizanGlance? { if case .reading(let g, let age, _) = self, age != .expired { return g }; return nil }
    var old: Bool { if case .reading(_, .old, _) = self { return true }; return false }
    var english: Bool { glance?.english ?? (Locale.preferredLanguages.first?.hasPrefix("ar") != true) }
}

private struct MizanAgeLine: View {
    let checkedAt: Date
    let english: Bool
    let ink: MizanInk
    var body: some View {
        (Text(MizanGlanceWords.ago(english)) + Text(checkedAt, style: .time))
            .font(.caption2).foregroundStyle(ink.quiet).lineLimit(1).minimumScaleFactor(0.7)
    }
}

/// The hero inside the arch: the small word, then the number or the word that answers.
private struct MizanHero: View {
    let g: MizanGlance
    let ink: MizanInk
    var size: CGFloat
    var body: some View {
        let hero = MizanGlanceWords.hero(g)
        let number = Int(hero) != nil
        VStack(spacing: 0) {
            Text(MizanGlanceWords.kicker(g)).font(.caption2.weight(.semibold)).foregroundStyle(ink.quiet)
                .lineLimit(1).minimumScaleFactor(0.7)
            Text(verbatim: hero)
                .font(.system(size: number ? size : size * 0.55, weight: .bold, design: number ? .rounded : .default))
                .monospacedDigit().foregroundStyle(number || g.phase == "session" ? ink.gold : ink.text)
                .lineLimit(number ? 1 : 2).multilineTextAlignment(.center).minimumScaleFactor(0.45)
                .contentTransition(.numericText())
        }
    }
}

private func niche(_ g: MizanGlance?, ink: MizanInk, old: Bool) -> MizanNiche {
    guard let g else { return MizanNiche(ink: ink) }
    // An old reading keeps its words and loses its progress.
    let progress: Double? = !old && g.phase == "panel" && (g.total ?? 0) > 0 ? Double(g.done ?? 0) / Double(g.total!) : nil
    return MizanNiche(ink: ink, lit: !old && g.live, beads: !old && g.phase == "queue" ? g.ahead : nil, progress: progress)
}

/// «أين دوري؟»
struct MizanNowFace: View {
    let state: MizanGlanceState
    var wide = false
    var plain = false
    /// The medium widget's two buttons, supplied by the widget (they run intents).
    var actions: AnyView? = nil
    @Environment(\.colorScheme) private var scheme

    private var en: Bool { state.english }
    private var ink: MizanInk { .of(scheme, plain: plain) }

    var body: some View {
        Group {
            if wide {
                HStack(spacing: 12) {
                    frame.frame(width: 118)
                    VStack(alignment: .leading, spacing: 4) {
                        if let g = state.current {
                            Text(MizanGlanceWords.headline(g)).font(.headline).foregroundStyle(ink.text).lineLimit(2).minimumScaleFactor(0.7)
                            // The headline already says «من 20».
                            let support = g.phase == "panel" ? MizanGlanceWords.waiting(g) : MizanGlanceWords.support(g)
                            if !support.isEmpty { Text(support).font(.caption).foregroundStyle(ink.quiet).lineLimit(2).minimumScaleFactor(0.8) }
                            if !g.competition.isEmpty, MizanGlanceWords.headline(g) != g.competition {
                                Text(g.competition).font(.caption2).foregroundStyle(ink.gold).lineLimit(1)
                            }
                            if case .reading(_, .old, let at) = state { MizanAgeLine(checkedAt: at, english: en, ink: ink) }
                        } else {
                            Text(state == .empty ? MizanGlanceWords.empty(en) : MizanGlanceWords.openApp(en))
                                .font(.headline).foregroundStyle(ink.text).lineLimit(3).minimumScaleFactor(0.8)
                        }
                        Spacer(minLength: 0)
                        if let actions { actions }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                }
            } else {
                VStack(spacing: 4) {
                    frame
                    if let g = state.current {
                        if case .reading(_, .old, let at) = state { MizanAgeLine(checkedAt: at, english: en, ink: ink) }
                        else {
                            let support = g.phase == "panel" || g.phase == "queue" ? MizanGlanceWords.support(g) : g.competition
                            if !support.isEmpty { Text(support).font(.caption2).foregroundStyle(ink.quiet).lineLimit(1).minimumScaleFactor(0.7) }
                        }
                    }
                }
            }
        }
        .environment(\.layoutDirection, en ? .leftToRight : .rightToLeft)
    }

    private var frame: some View {
        ZStack {
            niche(state.current, ink: ink, old: state.old)
            VStack(spacing: 2) {
                if let g = state.current {
                    MizanHero(g: g, ink: ink, size: wide ? 56 : 46).opacity(state.old ? 0.6 : 1)
                } else {
                    MizanRihal(ink: ink).frame(height: 34)
                    if !wide {
                        Text(state == .empty ? (en ? "Mizan" : "ميزان") : (en ? "Open Mizan" : "افتح ميزان"))
                            .font(.subheadline.weight(.bold)).foregroundStyle(ink.text).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
            }
            .padding(.horizontal, 16).padding(.top, 24).padding(.bottom, 6)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: state.current.map(MizanGlanceWords.headline) ?? (state == .empty ? MizanGlanceWords.empty(en) : MizanGlanceWords.openApp(en))))
    }
}

/// «ما موعدي القادم؟»: the competition, the day, the committee and the hall. No count (that is «أين دوري؟»).
struct MizanAppointmentFace: View {
    enum Size { case small, medium, large }
    let state: MizanGlanceState
    var size: Size = .medium
    var plain = false
    var actions: AnyView? = nil
    @Environment(\.colorScheme) private var scheme

    private var en: Bool { state.english }
    private var ink: MizanInk { .of(scheme, plain: plain) }
    private func when(_ g: MizanGlance) -> String {
        let day = MizanGlanceWords.dayLine(g)
        if let slot = g.slot, g.role == "participant" { return slot }
        return day.isEmpty ? (g.status ?? (en ? "Date not set" : "الموعد لم يُحدّد")) : day
    }

    var body: some View {
        VStack(alignment: .leading, spacing: size == .large ? 12 : 4) {
            HStack(spacing: 8) {
                Label(en ? "Next for you" : "موعدي", systemImage: "calendar").font(.caption.weight(.semibold)).foregroundStyle(ink.gold).lineLimit(1)
                Spacer(minLength: 0)
                if case .reading(_, .old, let at) = state, size != .small { MizanAgeLine(checkedAt: at, english: en, ink: ink) }
            }
            if let g = state.current {
                if size != .large { Spacer(minLength: 0) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(when(g)).font(size == .small ? .title3.weight(.bold) : .title2.weight(.bold)).foregroundStyle(ink.text)
                        .lineLimit(2).minimumScaleFactor(0.6)
                    if !g.competition.isEmpty { Text(g.competition).font(.caption).foregroundStyle(ink.quiet).lineLimit(size == .small ? 2 : 1) }
                }
                .opacity(state.old ? 0.7 : 1)
                if size == .large, let day = g.day, let days = g.days, days > 1, days <= 10 { DayRow(day: day, days: days, ink: ink) }
                if size != .large { Spacer(minLength: 0) }
                places(g).opacity(state.old ? 0.7 : 1)
                if size == .large {
                    Spacer(minLength: 0)
                    let slotShown = g.slot != nil && g.role == "participant"
                    if slotShown, !MizanGlanceWords.dayLine(g).isEmpty {
                        Text(MizanGlanceWords.dayLine(g)).font(.subheadline).foregroundStyle(ink.quiet)
                    }
                    ZStack { MizanNiche(ink: ink, lit: !state.old && g.live); MizanRihal(ink: ink).frame(height: 44).padding(.top, 28) }
                        .frame(width: 150, height: 120).frame(maxWidth: .infinity)
                }
                if case .reading(_, .old, let at) = state, size == .small { MizanAgeLine(checkedAt: at, english: en, ink: ink) }
            } else {
                Spacer(minLength: 0)
                MizanRihal(ink: ink).frame(maxWidth: .infinity, maxHeight: size == .small ? 44 : 56)
                Text(state == .empty ? (en ? "Your next date shows here" : "موعدك القادم يظهر هنا") : MizanGlanceWords.openApp(en))
                    .font(size == .small ? .subheadline.weight(.bold) : .headline).foregroundStyle(ink.text)
                    .lineLimit(3).minimumScaleFactor(0.8).frame(maxWidth: .infinity, alignment: .leading)
                Spacer(minLength: 0)
            }
            if let actions { actions }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .environment(\.layoutDirection, en ? .leftToRight : .rightToLeft)
    }

    @ViewBuilder private func places(_ g: MizanGlance) -> some View {
        let items = [(g.committee, "person.2", en ? "Committee" : "اللجنة"), (g.hall, "mappin.and.ellipse", en ? "Hall" : "القاعة")]
            .compactMap { value, symbol, name in value.map { (value: $0, symbol: symbol, name: name) } }
        // Two long names do not share a line.
        let layout = size == .medium && items.reduce(0, { $0 + $1.value.count }) <= 30 ? AnyLayout(HStackLayout(spacing: 16)) : AnyLayout(VStackLayout(alignment: .leading, spacing: size == .large ? 8 : 2))
        layout {
            ForEach(items, id: \.symbol) { item in
                Label { Text(item.value).lineLimit(size == .large ? 2 : 1).minimumScaleFactor(0.75) } icon: { Image(systemName: item.symbol).foregroundStyle(ink.gold) }
                    .font(size == .large ? .headline : .caption.weight(.semibold)).foregroundStyle(ink.text)
                    .accessibilityLabel(Text(verbatim: "\(item.name): \(item.value)"))
            }
        }
    }
}

/// The competition's days as small niches, today's lit.
private struct DayRow: View {
    let day: Int
    let days: Int
    let ink: MizanInk
    var body: some View {
        HStack(spacing: 6) {
            ForEach(1...days, id: \.self) { i in
                ZStack(alignment: .bottom) {
                    if i == day { MizanArch().fill(ink.gold.opacity(0.3)) }
                    MizanArch().stroke(i <= day ? ink.gold : ink.line, lineWidth: i == day ? 2 : 1)
                    Text(verbatim: "\(i)").font(.caption2.weight(i == day ? .bold : .regular)).monospacedDigit().foregroundStyle(ink.text).padding(.bottom, 4)
                }
                .frame(maxWidth: 26, maxHeight: 34).frame(height: 34)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(day)/\(days)"))
    }
}

/// For the car: how many are before you and the expected time, large, nothing to press.
struct MizanCarFace: View {
    let state: MizanGlanceState
    var plain = false
    @Environment(\.colorScheme) private var scheme
    private var en: Bool { state.english }
    private var ink: MizanInk { .of(scheme, plain: plain) }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let g = state.current, g.phase == "queue" || g.phase == "session" {
                Text(MizanGlanceWords.kicker(g)).font(.headline).foregroundStyle(ink.gold).lineLimit(1).minimumScaleFactor(0.7)
                Text(verbatim: MizanGlanceWords.hero(g)).font(.system(size: 60, weight: .bold, design: .rounded)).monospacedDigit()
                    .foregroundStyle(ink.text).lineLimit(1).minimumScaleFactor(0.4).opacity(state.old ? 0.6 : 1)
                Spacer(minLength: 0)
                Text(verbatim: state.old ? (en ? "May be out of date" : "ممكن تغيّر") : (g.expectedAt.map { (en ? "About " : "قرابة ") + MizanGlanceWords.time($0, english: en) } ?? ""))
                    .font(.headline).foregroundStyle(ink.quiet).lineLimit(1).minimumScaleFactor(0.7)
            } else {
                MizanLamp(lit: false, ink: ink).frame(width: 28, height: 42)
                Spacer(minLength: 0)
                Text(state.current != nil || state == .empty ? (en ? "No turn now" : "لا دور الآن") : (en ? "Turn not updated" : "الدور ما تحدّث"))
                    .font(.title2.weight(.bold)).foregroundStyle(ink.text).lineLimit(2).minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .environment(\.layoutDirection, en ? .leftToRight : .rightToLeft)
        .accessibilityElement(children: .combine)
    }
}

/// «مسابقة محددة»: one of the manager's competitions, from the app's own list.
struct MizanCompetitionFace: View {
    var card: MizanCompetitionCard? = nil
    var english = false
    var lost = false
    var age: GlanceAge = .fresh
    var checkedAt = Date()
    var wide = false
    var plain = false
    @Environment(\.colorScheme) private var scheme
    private var ink: MizanInk { .of(scheme, plain: plain) }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let c = card, age != .expired {
                let live = c.status == "live"
                HStack(spacing: 8) {
                    MizanLamp(lit: live && age == .fresh, ink: ink).frame(width: 18, height: 28)
                    Text(c.words(english: english)).font(.caption.weight(.semibold)).foregroundStyle(ink.gold).lineLimit(1)
                }
                Spacer(minLength: 0)
                Text(c.name).font(wide ? .title3.weight(.bold) : .headline).foregroundStyle(ink.text).lineLimit(wide ? 2 : 3).minimumScaleFactor(0.7)
                let day = live && c.day > 0 && c.days > 0 ? (english ? "Day \(c.day) of \(c.days)" : "اليوم \(c.day) من \(c.days)")
                    : MizanGlanceWords.date(c.startDate, english: english) ?? ""
                let line = wide && !c.venue.isEmpty ? [day, c.venue].filter { !$0.isEmpty }.joined(separator: " · ") : day
                if !line.isEmpty { Text(line).font(.caption).foregroundStyle(ink.quiet).lineLimit(1).minimumScaleFactor(0.8) }
                if lost { Text(english ? "Choice unavailable: automatic" : "المختارة غير متاحة: تلقائي").font(.caption2).foregroundStyle(ink.quiet).lineLimit(2) }
                if age == .old { MizanAgeLine(checkedAt: checkedAt, english: english, ink: ink) }
            } else {
                Spacer(minLength: 0)
                MizanRihal(ink: ink).frame(maxWidth: .infinity, maxHeight: 48)
                Text(card != nil ? MizanGlanceWords.openApp(english) : (english ? "No competition to follow" : "لا مسابقة للمتابعة"))
                    .font(.headline).foregroundStyle(ink.text).lineLimit(3).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .environment(\.layoutDirection, english ? .leftToRight : .rightToLeft)
    }
}
