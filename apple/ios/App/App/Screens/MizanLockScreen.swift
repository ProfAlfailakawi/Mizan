import SwiftUI

/// «شاشة القفل» (خيار واحد). The page is LiveActivityKit's; the picture is the real card with made-up numbers: no name, no
/// question and no score. Only the roles that receive a card are offered it (a guardian follows on the private web link).
struct MizanLockScreenPage: View {
    @ObservedObject private var native = MizanNative.shared
    @State private var on = MizanLiveCalm.isOn()
    @State private var hasCard = false

    private var english: Bool { !(native.snapshot?.ar ?? true) }

    var body: some View {
        if #available(iOS 16.2, *) {
            LiveScreenPage(
                english: english,
                tint: Color("ShellAccent"),
                summary: summary,
                privacy: english ? "No contestant's name, question or score appears on the card." : "لا يظهر على البطاقة اسم متسابق ولا سؤال ولا درجة.",
                isOn: Binding(get: { on }, set: { value in
                    on = value
                    MizanLive.shared.setOn(value)
                    hasCard = value && MizanLive.shared.hasCard
                }),
                hideToday: hasCard ? { Task { await MizanLive.shared.hideCurrent(); hasCard = false } } : nil
            ) {
                MizanLiveCard(state: sample, surface: .lockScreen)
                    .background(MizanPalette.field, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            }
            .onAppear { on = MizanLiveCalm.isOn(); hasCard = MizanLive.shared.hasCard }
        }
    }

    private var summary: String {
        switch native.role ?? "" {
        case "judge", "head_judge":
            return english ? "Shows while your committee is testing: how many you have heard, and the session's time."
                           : "تظهر أثناء اختبار لجنتك: كم اختبرت، ووقت الجلسة."
        case "comp_admin":
            return english ? "Shows while the competition is live: who is waiting, who has finished, and the committees at work."
                           : "تظهر والمسابقة جارية: المنتظرون ومن أنهوا واللجان العاملة."
        default:
            return english ? "Shows as your turn gets near: how many are before you, then “Come in now” with your committee and hall."
                           : "تظهر حين يقترب دورك: كم قبلك، ثم «تفضّل الآن» مع اللجنة والقاعة."
        }
    }

    private var sample: MizanLiveState {
        let committee = english ? "Committee 2" : "اللجنة 2"
        let hall = english ? "Main hall" : "القاعة الرئيسة"
        switch native.role ?? "" {
        case "judge", "head_judge":
            return MizanLiveState(kind: .panel, english: english, place: committee, count: 13, done: 7, expected: nil, asOf: Date(), total: 20)
        case "comp_admin":
            return MizanLiveState(kind: .manager, english: english, place: "", count: 12, done: 40, expected: nil, asOf: Date(), total: 60,
                                  activePanels: 4, pausedPanels: 0)
        default:
            return MizanLiveState(kind: .queue, english: english, place: hall, count: 3, done: 0, expected: Date().addingTimeInterval(20 * 60),
                                  asOf: Date(), committee: committee)
        }
    }

    /// The roles the server and the app ever give a card to.
    static func available(role: String?) -> Bool {
        guard ["participant", "judge", "head_judge", "comp_admin"].contains(role ?? "") else { return false }
        if ProcessInfo.processInfo.isiOSAppOnMac { return false }
        if UIDevice.current.userInterfaceIdiom == .pad { if #available(iOS 17.0, *) { return true } else { return false } }
        if #available(iOS 16.2, *) { return true }
        return false
    }
}
