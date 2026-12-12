#if canImport(SwiftUI)
import SwiftUI

// MARK: - The faces of Mizan's Live Activity (plan 4: one hero, the app's identity, every surface)
//
// Built on LiveActivityKit's patterns and shapes. Foundation and SwiftUI only (no ActivityKit, no WidgetKit), so the widget
// extension, the app and the screenshot gallery on the Mac draw the very same views.
//
// What reaches a screen: a count of people before the person, a count of finished sessions, a hall or committee name, a time of
// day, a few fixed phrases. Never a name, an access code, a queue number, a question, a score, a rank or a result (nor a
// "qualified": the competition's fairness rules are binding, see apple/LIVE_ACTIVITY.md). No image: the glyphs are SF Symbols
// and the colours are the dark tokens of DESIGN.md, so no logo can enter the card.

enum MizanLiveColors {
    /// DESIGN.md dark: `--gold-light` (the accent), a deeper brass for the warm tone, `--danger`, and the emerald as text `#86c6a8`.
    static let gold = Color(red: 232 / 255, green: 203 / 255, blue: 147 / 255)
    static let brass = Color(red: 220 / 255, green: 187 / 255, blue: 116 / 255)
    static let danger = Color(red: 224 / 255, green: 139 / 255, blue: 125 / 255)
    static let emerald = Color(red: 134 / 255, green: 198 / 255, blue: 168 / 255)
    /// The card's own ground: the shell's green to deep green (the same numbers as `MizanPalette`), dark in light and dark alike.
    static let green = Color(red: 15 / 255, green: 92 / 255, blue: 74 / 255)
    static let deep = Color(red: 11 / 255, green: 42 / 255, blue: 34 / 255)
    static var ground: LinearGradient { LinearGradient(colors: [green, deep], startPoint: .topLeading, endPoint: .bottomTrailing) }
}

enum MizanLiveFace {
    // MARK: Identity

    /// The ring is for a number; a word hero (the turn has come, tested, next) rides the dots trail instead.
    static func theme(for state: MizanLiveState) -> LiveTheme {
        let ring = state.kind == .panel || (state.kind == .queue && state.count > 0)
        return LiveTheme(accent: MizanLiveColors.gold, symbol: symbol(state), progress: ring ? .giantRing : .dotsTrail,
                         warm: MizanLiveColors.brass, hot: MizanLiveColors.danger, done: MizanLiveColors.emerald)
    }

    static func symbol(_ s: MizanLiveState) -> String {
        switch s.kind {
        case .queue: return "person.3.sequence.fill"
        case .session: return "checkmark.seal.fill"
        case .panel: return "scalemass.fill"
        case .done: return "checkmark.circle.fill"
        }
    }

    // MARK: Words

    static func staleHint(_ english: Bool) -> String { english ? "Open the app to refresh" : "افتح التطبيق للتحديث" }

    /// «12:30» in the person's language, Latin digits: the expected time of day. A clock time never counts down to a frozen 0:00.
    static func expectedCaption(_ english: Bool) -> String { english ? "Expected" : "المتوقع" }

    /// «7/10» kept in one piece in both directions.
    static func ratio(_ a: Int, _ b: Int) -> String { "\u{2066}\(a)/\(b)\u{2069}" }

    // MARK: The summary every surface is drawn from

    /// `stale` is the system's flag (`context.isStale`); the kit's `LiveFreshness` adds the second rule: a number far past its stale
    /// date is not shown at all.
    static func summary(for s: MizanLiveState, now: Date, stale: Bool) -> LivePatternSummary {
        let en = s.english
        var out = base(for: s)
        let shown = LiveFreshness.display(staleDate: s.staleDate, now: now)
        if stale || shown != .fresh {
            out.isOld = true
            out.stateWord = nil
            out.footnote = staleHint(en)
            out.compactGlyph = "arrow.triangle.2.circlepath"
            if shown == .hidden {
                // Far past its stale date: no number at all, only the way to get a fresh one.
                out.hero = LiveWords.pick(en, "ميزان", "Mizan")
                out.title = nil
                out.progress = LiveProgressData()
                out.compactValue = ""
            }
        }
        return out
    }

    private static func base(for s: MizanLiveState) -> LivePatternSummary {
        let en = s.english
        switch s.kind {
        case .queue:
            if s.count == 0 {
                return LivePatternSummary(pattern: .queue, hero: LiveWords.pick(en, "أنت التالي", "You are next"), title: LiveWords.pick(en, "دورك", "Your turn"),
                                          footnote: nonEmpty(s.detail), compactValue: "0", compactGlyph: "arrow.forward", tone: .attention,
                                          progress: LiveProgressData(fraction: 1, steps: 3, step: 1), stateWord: LiveWords.pick(en, "قريب", "Near"))
            }
            return LivePatternSummary(pattern: .queue, hero: String(s.count), title: LiveWords.pick(en, "قبلك", "Before you"),
                                      footnote: nonEmpty(s.detail), compactValue: String(s.count), tone: s.count <= 1 ? .attention : .calm,
                                      progress: LiveProgressData(fraction: queueFraction(s.count)))
        case .session:
            return LivePatternSummary(pattern: .approvalPath, hero: LiveWords.pick(en, "تفضّل الآن", "Please go in now"), title: LiveWords.pick(en, "دورك", "Your turn"),
                                      footnote: nonEmpty(s.detail), compactValue: "", compactGlyph: "checkmark", tone: .attention,
                                      progress: LiveProgressData(fraction: 1, steps: 3, step: 2))
        case .panel:
            let total = max(s.total ?? 0, s.done)
            let hero = String(s.done)
            let title = total > 0 ? LiveWords.pick(en, "اختبرت من \(total)", "tested of \(total)") : LiveWords.pick(en, "اختبرت", "tested")
                        return LivePatternSummary(pattern: .queue, hero: hero, title: title, footnote: s.note ?? nonEmpty(s.detail),
                                      compactValue: total > 0 ? ratio(s.done, total) : hero, tone: .calm,
                                      progress: LiveProgressData(fraction: total > 0 ? Double(s.done) / Double(total) : nil))
        case .done:
            return LivePatternSummary(pattern: .approvalPath, hero: LiveWords.pick(en, "تم اختبارك", "You have been tested"), title: nil, footnote: nil,
                                      compactValue: "", compactGlyph: "checkmark", tone: .done, progress: LiveProgressData(fraction: 1, steps: 3, step: 2))
        }
    }

    /// The ring comes closer to complete as fewer people stand before the person: nothing is invented about the line's length.
    static func queueFraction(_ ahead: Int) -> Double { 1 - Double(min(max(ahead, 0), 10)) / 10 }

    private static func nonEmpty(_ s: String) -> String? { s.isEmpty ? nil : s }
}

// MARK: - Phase 10: the one celebration, the Ramadan touch and the switches

/// What Phase 10 adds to Mizan's card, and how to turn it off.
///
/// Celebration: ONLY «تم اختبارك» (charter 4.4), the participant's turn-over card. It says that the turn happened and nothing else:
/// no score, ruling, rank, draw or «qualified» (the competition's fairness rules are binding, see apple/LIVE_ACTIVITY.md), and the card
/// carries no field that could tell one outcome from another, so every participant who was tested sees the same moment. A queue
/// number, «تفضّل الآن» (an invitation to go in), and every judge card stay still.
///
/// Seasons: Ramadan only, computed on the device. Mizan's live state has no competition or exam dates, so none are injected (an
/// empty `LiveSeasonWindows`): a competition tint never happens. The tint is the kit's moon symbol and a colour on the leading glyph;
/// it says nothing about a result.
///
/// Switches: `killCelebration` and `killSeasons` are compile-time kill flags (set one to `true` and ship to switch the feature off for
/// everyone: a one-line revert). `celebrationEnabled` and `seasonsEnabled` read the device's own defaults, default ON. Mizan has no
/// Live Activity control page (see apple/LIVE_ACTIVITY.md) and, with no App Groups, an app setting could not reach the widget
/// extension that draws the card, so there is no in-app toggle; the defaults keys exist for tests and for a future control page.
enum MizanLiveBeauty {
    static let killCelebration = false
    static let killSeasons = false
    static let celebrationKey = "mizan.live.celebrationEnabled"
    static let seasonsKey = "mizan.live.seasonsEnabled"

    static func celebrationEnabled(_ defaults: UserDefaults = .standard) -> Bool {
        !killCelebration && (defaults.object(forKey: celebrationKey) as? Bool ?? true)
    }
    static func seasonsEnabled(_ defaults: UserDefaults = .standard) -> Bool {
        !killSeasons && (defaults.object(forKey: seasonsKey) as? Bool ?? true)
    }

    /// The only state that may celebrate.
    static func ending(for state: MizanLiveState) -> LiveCelebrationEnding? { state.kind == .done ? .tested : nil }

    /// One key per person's «تم اختبارك» on a given day, the same for the app's own card and the server's push (both are the one
    /// `done` state, whose `asOf` is its time): a second final card the same day never celebrates again. `slot` is "lock" for the
    /// Lock Screen card and "expanded" for the expanded island.
    static func eventKey(for state: MizanLiveState, timeZone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let c = calendar.dateComponents([.year, .month, .day], from: state.asOf)
        return String(format: "mizan.tested.%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// Nil unless this is the tested ending, the switch is on, and the data is the card's own fresh final state.
    static func celebrationRequest(for state: MizanLiveState, stale: Bool, now: Date, slot: String = "lock", enabled: Bool = celebrationEnabled(),
                                   timeZone: TimeZone = .current) -> LiveCelebrationRequest? {
        guard enabled, let ending = ending(for: state) else { return nil }
        let old = MizanLiveFace.summary(for: state, now: now, stale: stale).isOld
        return LiveCelebrationRequest(ending: ending, eventKey: eventKey(for: state, timeZone: timeZone), finalAt: state.asOf, isOld: old, slot: slot)
    }

    /// The face's theme, with Ramadan's touch when the switch is on and it is Ramadan.
    static func theme(for state: MizanLiveState, now: Date, enabled: Bool = seasonsEnabled(), timeZone: TimeZone = .current) -> LiveTheme {
        LiveSeasonedTheme(MizanLiveFace.theme(for: state), now: now, windows: LiveSeasonWindows(), timeZone: timeZone, enabled: enabled)
    }

    /// The card's own memory of what already celebrated (the extension's defaults: there are no App Groups).
    static func store(_ defaults: UserDefaults = .standard) -> LiveCalmStore { LiveCalmStore(prefix: "mizan.live", defaults: defaults) }
}

// MARK: - The card

/// One card, for every surface: the kit's renderer, on the shell's own ground, with the system's text clocks as the accessory.
struct MizanLiveCard<Accessory: View>: View {
    let state: MizanLiveState
    var stale = false
    let surface: LiveSurface
    var now = Date()
    /// The presentation: "lock" (Lock Screen and the small family) or "expanded" (the expanded island). Each plays its moment once.
    var slot = "lock"
    /// Where the "already celebrated" memory lives. Nil (the gallery, tests) means the card never celebrates.
    var celebrationStore: LiveCalmStore? = nil
    /// The Phase 10 switches; nil reads the device's defaults.
    var seasonsOn: Bool? = nil
    var celebrationOn: Bool? = nil
    let accessory: Accessory

    init(state: MizanLiveState, stale: Bool = false, surface: LiveSurface, now: Date = Date(), slot: String = "lock",
         celebrationStore: LiveCalmStore? = nil, seasonsOn: Bool? = nil, celebrationOn: Bool? = nil, @ViewBuilder accessory: () -> Accessory) {
        self.state = state; self.stale = stale; self.surface = surface; self.now = now; self.slot = slot
        self.celebrationStore = celebrationStore; self.seasonsOn = seasonsOn; self.celebrationOn = celebrationOn
        self.accessory = accessory()
    }

    private var request: LiveCelebrationRequest? {
        guard celebrationStore != nil else { return nil }
        return MizanLiveBeauty.celebrationRequest(for: state, stale: stale, now: now, slot: slot,
                                                  enabled: celebrationOn ?? MizanLiveBeauty.celebrationEnabled())
    }

    var body: some View {
        LivePatternView(summary: MizanLiveFace.summary(for: state, now: now, stale: stale),
                        theme: MizanLiveBeauty.theme(for: state, now: now, enabled: seasonsOn ?? MizanLiveBeauty.seasonsEnabled()),
                        surface: surface, english: state.english) { accessory }
            .liveCelebration(request, store: celebrationStore ?? MizanLiveBeauty.store())
            .liveCardLanguage(english: state.english)
            .environment(\.colorScheme, .dark)
    }
}

extension MizanLiveCard where Accessory == EmptyView {
    init(state: MizanLiveState, stale: Bool = false, surface: LiveSurface, now: Date = Date(), slot: String = "lock",
         celebrationStore: LiveCalmStore? = nil, seasonsOn: Bool? = nil, celebrationOn: Bool? = nil) {
        self.init(state: state, stale: stale, surface: surface, now: now, slot: slot, celebrationStore: celebrationStore,
                  seasonsOn: seasonsOn, celebrationOn: celebrationOn) { EmptyView() }
    }
}

struct MizanLiveCompactLeading: View {
    let state: MizanLiveState
    var stale = false
    var now = Date()
    var body: some View {
        LiveCompactLeading(summary: MizanLiveFace.summary(for: state, now: now, stale: stale), theme: MizanLiveBeauty.theme(for: state, now: now))
    }
}

struct MizanLiveCompactTrailing: View {
    let state: MizanLiveState
    var stale = false
    var now = Date()
    var body: some View {
        LiveCompactTrailing(summary: MizanLiveFace.summary(for: state, now: now, stale: stale), theme: MizanLiveFace.theme(for: state))
            .environment(\.colorScheme, .dark)
    }
}

struct MizanLiveMinimal: View {
    let state: MizanLiveState
    var stale = false
    var now = Date()
    var body: some View {
        LiveMinimal(summary: MizanLiveFace.summary(for: state, now: now, stale: stale), theme: MizanLiveBeauty.theme(for: state, now: now))
    }
}

// MARK: - The clock row (the one thing that moves by itself)

/// A judge's running session counts up (it started in the past, so it never reads 0:00); a participant's expected turn is a time of
/// day, which never freezes. Nothing else ticks. `frozenAt` is for the screenshot gallery only.
struct MizanLiveClockRow: View {
    let state: MizanLiveState
    var now = Date()
    var stale = false
    var frozenAt: Date? = nil

    var body: some View {
        if !stale, let line = line {
            HStack(spacing: 6) {
                Image(systemName: "clock").font(.system(size: 11, weight: .semibold)).accessibilityHidden(true)
                Text(verbatim: line.caption).font(.system(size: 11, weight: .medium))
                line.value.font(.system(size: 12, weight: .semibold, design: .rounded)).monospacedDigit()
            }
            .foregroundStyle(Color(white: 0.8))
            .environment(\.locale, Locale(identifier: state.english ? "en_US_POSIX" : "ar_KW@numbers=latn"))
        }
    }

    private var line: (caption: String, value: AnyView)? {
        switch state.kind {
        case .panel:
            guard let start = state.startedAt, start <= now, now.timeIntervalSince(start) < 3 * 3600 else { return nil }
            let caption = state.english ? "Session" : "الجلسة"
            if let frozenAt { return (caption, AnyView(Text(verbatim: LiveCountdown.clock(frozenAt.timeIntervalSince(start)) ?? "—"))) }
            return (caption, AnyView(Text(start, style: .timer)))
        case .queue:
            guard let end = state.timerEnd(at: now) else { return nil }
            return (MizanLiveFace.expectedCaption(state.english), AnyView(Text(end, style: .time)))
        case .session, .done: return nil
        }
    }
}
#endif
