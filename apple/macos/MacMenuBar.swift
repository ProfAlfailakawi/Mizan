import AppKit
import SwiftUI

// MARK: - Menu bar: the account's live status
//
// The same reading the iPhone widget shows (MizanBriefing, built from the page's own snapshot): the participant's turn, the
// judge's committee, the manager's queue, and the unread alerts. It follows every new reading while the app runs, needs no
// network of its own and polls nothing. No score, no name, no access code. Signing out empties it. Turned off in Settings.

@MainActor
final class MacMenuStatus: ObservableObject {
    static let shared = MacMenuStatus()
    static let key = "mac.menuBarStatus"
    @Published private(set) var briefing: MizanBriefing?

    func set(_ b: MizanBriefing?) { if briefing != b { briefing = b } }
}

struct MacMenuBarLabel: View {
    @ObservedObject var status: MacMenuStatus
    var body: some View {
        if let n = MizanQuickOpen.badge(status.briefing) {
            Label("\(n)", systemImage: "scalemass").labelStyle(.titleAndIcon).monospacedDigit()
                .accessibilityLabel("ميزان: \(n)")
        } else {
            Image(systemName: "scalemass").accessibilityLabel("ميزان")
        }
    }
}

struct MacMenuBarPanel: View {
    @ObservedObject var status: MacMenuStatus
    @ObservedObject var model: ShellModel
    @Environment(\.openWindow) private var openWindow

    private func say(_ ar: String, _ en: String) -> String { model.english ? en : ar }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: MizanQuickOpen.symbol(status.briefing)).foregroundStyle(MizanMacBrand.gold)
                Text(say("ميزان", "Mizan")).font(.headline)
                Spacer()
                if let at = status.briefing?.updatedAt {
                    Text(at.formatted(Date.FormatStyle(date: .omitted, time: .shortened).locale(Locale(identifier: model.english ? "en_US" : "ar_KW@numbers=latn"))))
                        .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                        .help(say("آخر قراءة", "Last reading"))
                }
            }
            if let b = status.briefing, !b.account.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(b.headline).font(.title3.weight(.semibold)).fixedSize(horizontal: false, vertical: true)
                    if !b.detail.isEmpty { Text(b.detail).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                }
                HStack(spacing: 18) {
                    if !b.secondaryLabel.isEmpty { stat(b.secondary, b.secondaryLabel) }
                    stat(b.primary, b.primaryLabel)
                }
            } else {
                Text(say("سجّل الدخول في نافذة ميزان لتظهر حالتك هنا.", "Sign in in the Mizan window to see your status here."))
                    .font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            Divider()
            HStack(spacing: 8) {
                Button { show(MizanQuickOpen.destination(status.briefing)) } label: {
                    Label(MizanQuickOpen.label(status.briefing, english: model.english), systemImage: MizanQuickOpen.symbol(status.briefing))
                }
                .buttonStyle(.borderedProminent).tint(MizanMacBrand.green)
                Button { show("n.alerts") } label: { Label(say("التنبيهات", "Alerts"), systemImage: "bell") }
                Spacer()
                Button { model.refresh() } label: { Image(systemName: "arrow.clockwise") }
                    .help(say("تحديث", "Refresh"))
            }
            .controlSize(.regular)
        }
        .padding(16)
        .frame(width: 320)
        .environment(\.layoutDirection, model.english ? .leftToRight : .rightToLeft)
    }

    private func stat(_ n: Int, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(verbatim: String(n)).font(.title2.weight(.bold).monospacedDigit())
            Text(label).font(.caption).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    /// Brings the one window forward and opens the screen there (only a destination the account has; see ShellModel.open).
    private func show(_ id: String) {
        openWindow(id: "main")
        NSApp.activate(ignoringOtherApps: true)
        model.open(id)
    }
}
