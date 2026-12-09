import AppIntents
import SwiftUI

// MARK: - App Intents and App Shortcuts (Shortcuts, Siri, Spotlight, Action button)
//
// Navigation intents open the app and go through the same validated link the widgets use (`MizanCompanion.handle(url:)`:
// only destinations the page published for the signed-in account). «دوري الآن؟» is read-only and answers with a silent card
// (a snippet view, no dialog): nothing is spoken. It reads only the widget's own reading of the participant's turn — no score,
// no question, no name, nothing of anyone else, and nothing judge-only (any other role gets a neutral line). No intent changes data.

@available(iOS 16.0, *)
struct MizanScreenEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "شاشة في ميزان"
    static let defaultQuery = MizanScreenQuery()

    /// The page's own destination id (stable for an account and role).
    let id: String
    let title: String
    let symbol: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)", image: .init(systemName: symbol))
    }

    init(_ d: MizanDestination) { id = d.id; title = d.label; symbol = d.symbol }
}

@available(iOS 16.0, *)
struct MizanScreenQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [MizanScreenEntity] {
        let all = MizanDestinationStore.load()
        return identifiers.compactMap { id in all.first { $0.id == id } }.map(MizanScreenEntity.init)
    }
    func suggestedEntities() async throws -> [MizanScreenEntity] { MizanDestinationStore.load().map(MizanScreenEntity.init) }
    func entities(matching string: String) async throws -> [MizanScreenEntity] {
        MizanDestinationStore.matching(string, in: MizanDestinationStore.load()).map(MizanScreenEntity.init)
    }
}

/// Opens one of the account's screens.
@available(iOS 16.0, *)
struct OpenMizanScreenIntent: AppIntent {
    static let title: LocalizedStringResource = "افتح شاشة في ميزان"
    static let description = IntentDescription("يفتح ميزان على شاشة من شاشات حسابك.")
    static var openAppWhenRun: Bool { true }

    @Parameter(title: "الشاشة")
    var screen: MizanScreenEntity

    static var parameterSummary: some ParameterSummary { Summary("افتح \(\.$screen)") }

    init() {}
    init(screen: MizanScreenEntity) { self.screen = screen }

    func perform() async throws -> some IntentResult {
        let id = screen.id
        await MainActor.run { _ = MizanCompanion.shared.handle(url: MizanLink.url(id)) }
        return .result()
    }
}

/// Opens the participant's own journey (their turn, committee and hall).
@available(iOS 16.0, *)
struct OpenMyTurnIntent: AppIntent {
    static let title: LocalizedStringResource = "افتح دوري"
    static let description = IntentDescription("يفتح صفحة رحلتك في المسابقة: دورك ولجنتك وقاعتك.")
    static var openAppWhenRun: Bool { true }

    func perform() async throws -> some IntentResult {
        await MainActor.run { _ = MizanCompanion.shared.handle(url: MizanLink.url("journey")) }
        return .result()
    }
}

/// Opens the notifications screen.
@available(iOS 16.0, *)
struct OpenMizanAlertsIntent: AppIntent {
    static let title: LocalizedStringResource = "تنبيهات ميزان"
    static let description = IntentDescription("يفتح تنبيهاتك في ميزان.")
    static var openAppWhenRun: Bool { true }

    func perform() async throws -> some IntentResult {
        await MainActor.run { _ = MizanCompanion.shared.handle(url: MizanLink.url("n.alerts")) }
        return .result()
    }
}

/// «دوري الآن؟»: a silent card with the participant's own turn. Needs the device unlocked (it is about one person).
@available(iOS 16.0, *)
struct CheckMyTurnIntent: AppIntent {
    static let title: LocalizedStringResource = "دوري الآن؟"
    static let description = IntentDescription("يعرض حالة دورك في الطابور كما قرأها ميزان آخر مرة، دون صوت.")
    static var openAppWhenRun: Bool { false }
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    func perform() async throws -> some IntentResult & ShowsSnippetView {
        // The keychain reading the widget uses; no page, no network, nothing written.
        let summary = MizanTurnSummary.make(from: MizanShared.readBriefing())
        return .result(view: MizanTurnSnippet(summary: summary))
    }
}

@available(iOS 16.0, *)
struct MizanTurnSnippet: View {
    let summary: MizanTurnSummary

    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            ZStack {
                Circle().fill(MizanPalette.gold.opacity(0.18))
                Image(systemName: symbol).font(.system(size: 18, weight: .bold)).foregroundStyle(MizanPalette.gold)
            }
            .frame(width: 44, height: 44)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(summary.headline).font(.headline).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                if !summary.detail.isEmpty {
                    Text(summary.detail).font(.subheadline).foregroundStyle(.white.opacity(0.82)).fixedSize(horizontal: false, vertical: true)
                }
                if let at = summary.asOf {
                    Text("آخر قراءة \(at.formatted(Date.FormatStyle(date: .omitted, time: .shortened).locale(Locale(identifier: "ar_KW@numbers=latn"))))")
                        .font(.caption).foregroundStyle(MizanPalette.gold)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let ahead = summary.ahead {
                VStack(spacing: 0) {
                    Text(verbatim: String(ahead)).font(.largeTitle.weight(.bold).monospacedDigit()).foregroundStyle(.white)
                    Text("قبلك").font(.caption2).foregroundStyle(.white.opacity(0.82))
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(16)
        .background(MizanPalette.field)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar_KW@numbers=latn"))
    }

    private var symbol: String {
        switch summary.state {
        case .queue: return "person.3.sequence.fill"
        case .session: return "checkmark.seal.fill"
        case .other: return "scalemass.fill"
        case .notParticipant, .unknown: return "scalemass"
        }
    }
}

@available(iOS 16.0, *)
struct MizanShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CheckMyTurnIntent(), phrases: [
            "Is it my turn in \(.applicationName)?",
            "My turn in \(.applicationName)",
        ], shortTitle: "دوري الآن؟", systemImageName: "person.3.sequence.fill")
        AppShortcut(intent: OpenMyTurnIntent(), phrases: [
            "Open my turn in \(.applicationName)",
        ], shortTitle: "افتح دوري", systemImageName: "figure.walk.arrival")
        AppShortcut(intent: OpenMizanAlertsIntent(), phrases: [
            "Open \(.applicationName) alerts",
        ], shortTitle: "التنبيهات", systemImageName: "bell")
        AppShortcut(intent: OpenMizanScreenIntent(), phrases: [
            "Open \(\.$screen) in \(.applicationName)",
        ], shortTitle: "افتح شاشة", systemImageName: "square.grid.2x2")
    }
}

/// The shell calls this when the account's destinations change, so Siri's parameterised phrase follows them.
enum MizanIntentsRefresh {
    static func destinationsChanged() {
        if #available(iOS 16.0, *) { MizanShortcuts.updateAppShortcutParameters() }
    }
}
