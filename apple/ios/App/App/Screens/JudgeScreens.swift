import SwiftUI

// MARK: - «لجنتي»: the judge's committee and queue. Read-only: scoring and live judging stay in the page.
//
// Fairness: the queue shows access codes and categories only (no names, no scores, no other judge's work).
// Nothing here records, changes or reveals a score, a result or a draw.

struct JudgePanelScreen: View {
    @ObservedObject var model: ShellModel
    var embedded = false
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let j = data.snapshot?.judge { content(j, data.snapshot?.competition) }
                else { KitEmptyView(symbol: "person.3.sequence", title: "لا لجنة مُسندة", message: "حين تُسند إليك لجنة تظهر هنا قاعتها وطابورها.") }
            }
            .navigationTitle("لجنتي").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: { model.open("home") }, refresh: { native.pull() }) }
        }
    }

    private func content(_ j: MizanJudgeBoard, _ comp: MizanCompetition?) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                if let c = j.committee {
                    VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                        HStack {
                            Text(c.name).font(KitTheme.title())
                            Spacer()
                            KitChip(text: MizanText.committeeStatus(c.status), tint: MizanTone.committee(c.status))
                        }
                        if !c.hall.isEmpty { Label(c.hall, systemImage: "mappin.and.ellipse").font(.subheadline).foregroundStyle(KitTheme.textSecondary) }
                        MizanStatRow {
                            MizanStat(title: "في الطابور", value: "\(j.waiting)", symbol: "list.number")
                            MizanStat(title: "أنهوا اختبارهم", value: "\(c.completed)", symbol: "checkmark.circle", tint: KitTheme.success)
                            if c.averageMinutes > 0 { MizanStat(title: "متوسط الجلسة (د)", value: "\(c.averageMinutes)", symbol: "timer", tint: KitTheme.info) }
                        }
                        if !c.categories.isEmpty { Text("الفئات: " + c.categories.joined(separator: "، ")).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
                    }
                    .kitCard().kitReveal()

                    if j.inSession { MizanBanner(message: "في لجنتك جلسة قائمة الآن.", tone: KitTheme.info, symbol: "waveform") }

                    Button { KitHaptics.tap(); model.open("home") } label: {
                        Label("ابدأ التحكيم المباشر (في الويب)", systemImage: "hammer").font(.headline).frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large)

                    VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                        MizanHeader(title: "الطابور", detail: j.queue.isEmpty ? nil : "\(j.queue.count)")
                        if j.queue.isEmpty {
                            Text("لا أحد في طابور لجنتك الآن.").font(.subheadline).foregroundStyle(KitTheme.textSecondary).padding(.vertical, 6)
                        } else {
                            ForEach(Array(j.queue.enumerated()), id: \.element.id) { i, e in
                                MizanRowView(title: e.code, subtitle: e.category, symbol: "person.fill", tint: i == 0 ? KitTheme.accent : KitTheme.textSecondary) {
                                    Text(i == 0 ? "التالي" : "\(i + 1)").font(.footnote.weight(.semibold).monospacedDigit()).foregroundStyle(i == 0 ? KitTheme.accent : KitTheme.textSecondary)
                                }
                                if i < j.queue.count - 1 { Divider() }
                            }
                        }
                        Text("تُعرض الرموز دون أسماء حفاظًا على حياد التحكيم. الدرجات تُسجَّل في شاشة التحكيم وحدها.")
                            .font(.caption).foregroundStyle(KitTheme.textSecondary).padding(.top, 4)
                    }
                    .kitCard().kitReveal(delay: 0.05)
                } else {
                    KitEmptyView(symbol: "person.3.sequence", title: "لم تُسنَد إليك لجنة بعد", message: "تواصل مع مدير المسابقة، أو افتح التحكيم في الويب.",
                                 actionTitle: "افتح التحكيم", action: { model.open("home") }).frame(minHeight: 280)
                }
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }
}
