import SwiftUI

// MARK: - «دورك»: the participant's turn, queue and schedule (read-only)

struct ParticipantJourneyScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let me = data.snapshot?.participant { content(me, data.snapshot?.competition) }
                else {
                    KitEmptyView(symbol: "person.crop.circle.badge.questionmark", title: "لا يوجد تسجيل بعد",
                                 message: "سجّل مشاركتك من الويب، وستظهر هنا رحلتك ودورك.", actionTitle: "افتح في الويب", action: openWeb)
                }
            }
            .navigationTitle("دورك").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ me: MizanParticipant, _ comp: MizanCompetition?) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                // Identity: who and where on the journey.
                VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                    HStack(alignment: .firstTextBaseline) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("رقم وصولك").font(.caption).foregroundStyle(KitTheme.textSecondary)
                            Text(me.code).font(KitTheme.number(.title)).environment(\.layoutDirection, .leftToRight)
                        }
                        Spacer()
                        KitChip(text: MizanText.participantStatus(me.status), tint: MizanTone.participant(me.status), filled: false)
                    }
                    Text(me.name).font(KitTheme.title()).fixedSize(horizontal: false, vertical: true)
                    Text([me.country, me.riwaya, me.category].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.footnote).foregroundStyle(KitTheme.textSecondary)
                    MizanJourneyBar(stage: me.stage).padding(.top, 4)
                }
                .kitCard().kitReveal()

                if me.status == "in_session" {
                    MizanBanner(message: "أنت الآن داخل اللجنة. بالتوفيق.", tone: KitTheme.info, symbol: "mic.circle.fill")
                }

                if let q = me.queue { queueCard(q, me.committee) }
                else if let c = me.committee { committeeCard(c) }

                scheduleCard(me, comp)

                Button(action: openWeb) {
                    Label("بطاقة الحضور (QR) والاعتراض والإيصال في الويب", systemImage: "qrcode")
                        .font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered).tint(KitTheme.accent).controlSize(.large)
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }

    private func queueCard(_ q: MizanParticipant.Queue, _ c: MizanCommitteeRef?) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            MizanHeader(title: "دورك في الطابور", detail: c.map { $0.code })
            MizanStatRow {
                MizanStat(title: "قبلك", value: "\(q.ahead)", symbol: "person.2")
                MizanStat(title: "الانتظار التقريبي", value: "\(q.waitMinutes) د", symbol: "clock")
            }
            if let c, !c.hall.isEmpty { MizanLabeled(label: "القاعة", value: c.hall) }
            if let c { MizanLabeled(label: "حالة اللجنة", value: MizanText.committeeStatus(c.status)) }
            if let t = MizanText.parse(q.expectedAt) {
                MizanLabeled(label: "الوقت المتوقع", value: MizanText.shortTime(ISO8601DateFormatter().string(from: t)))
            }
            Text("تقدير يتغيّر مع إيقاع اللجنة؛ ليس وعدًا بموعد.").font(.caption).foregroundStyle(KitTheme.textSecondary)
        }
        .kitCard().kitReveal(delay: 0.04)
    }

    private func committeeCard(_ c: MizanCommitteeRef) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            MizanHeader(title: "لجنتك", detail: c.code)
            MizanLabeled(label: "اللجنة", value: c.name)
            MizanLabeled(label: "القاعة", value: c.hall)
            MizanLabeled(label: "الحالة", value: MizanText.committeeStatus(c.status))
        }
        .kitCard().kitReveal(delay: 0.04)
    }

    private func scheduleCard(_ me: MizanParticipant, _ comp: MizanCompetition?) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            MizanHeader(title: "برنامجك")
            if let comp {
                MizanLabeled(label: "المسابقة", value: comp.name)
                MizanLabeled(label: "من", value: MizanText.shortDate(comp.start))
                MizanLabeled(label: "إلى", value: MizanText.shortDate(comp.end))
                if !comp.venue.isEmpty { MizanLabeled(label: "المكان", value: comp.venue) }
                if comp.days > 0 { MizanLabeled(label: "اليوم", value: "\(max(1, comp.day)) من \(comp.days)") }
            }
            MizanLabeled(label: "موعد الحضور", value: me.arrivalSlot)
            if !me.checkedInAt.isEmpty { MizanLabeled(label: "سُجّل حضورك", value: MizanText.shortTime(me.checkedInAt)) }
        }
        .kitCard().kitReveal(delay: 0.08)
    }
}

// MARK: - «سجلّك»: the published result and the certificate (never before the competition's own policy allows it)

struct ParticipantRecordScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let me = data.snapshot?.participant { content(me) }
                else { KitEmptyView(symbol: "rosette", title: "لا سجل بعد", message: "تظهر هنا نتيجتك وشهادتك بعد اختبارك.") }
            }
            .navigationTitle("سجلّك").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ me: MizanParticipant) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                if let r = me.result {
                    VStack(spacing: KitTheme.Space.s) {
                        KitChip(text: MizanText.resultStatus(r.status), tint: MizanTone.result(r.status))
                        Text(MizanText.score(r.score)).font(.system(size: 56, weight: .bold, design: .rounded).monospacedDigit())
                            .foregroundStyle(KitTheme.accent).contentTransition(.numericText())
                        Text("من ١٠٠").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                        if !r.category.isEmpty { Text(r.category).font(.subheadline.weight(.medium)) }
                    }
                    .frame(maxWidth: .infinity).kitCard().kitReveal()
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("نتيجتك \(MizanText.score(r.score)) من مئة")
                    Text("المركز والترتيب يُحسبان بمسطرة المسابقة المعلنة؛ تفاصيلهما وإيصال العدالة في الويب.")
                        .font(.footnote).foregroundStyle(KitTheme.textSecondary)
                } else if me.resultHeld {
                    MizanBanner(message: "نتيجتك محفوظة وستظهر حين تسمح سياسة المسابقة بإعلانها.", tone: KitTheme.info, symbol: "lock.fill")
                } else {
                    MizanBanner(message: me.stage >= 4 ? "نتيجتك لم تُنشر بعد." : "تظهر نتيجتك هنا بعد اختبارك وإعلان المسابقة لها.",
                                tone: KitTheme.textSecondary, symbol: "hourglass")
                }

                if let c = me.certificate {
                    VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                        MizanHeader(title: "الشهادة")
                        MizanLabeled(label: "رقم الشهادة", value: c.number)
                        MizanLabeled(label: "تاريخ الإصدار", value: MizanText.shortDate(c.issuedAt))
                        Button(action: openWeb) { Label("اعرض الشهادة وتحقّق منها وطباعتها في الويب", systemImage: "printer") .frame(maxWidth: .infinity) }
                            .buttonStyle(.bordered).tint(KitTheme.accent).controlSize(.large)
                    }
                    .kitCard().kitReveal(delay: 0.05)
                }
                if me.result != nil {
                    Button(action: openWeb) { Label("إيصال العدالة وتفاصيل النتيجة في الويب", systemImage: "checkmark.shield").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered).tint(KitTheme.accent).controlSize(.large)
                }
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }
}
