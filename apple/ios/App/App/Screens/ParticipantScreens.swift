import SwiftUI

// MARK: - «دورك»: the participant's pass, turn, queue, scope and schedule (read-only; check-in and appeal stay in the page)

struct ParticipantJourneyScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var showResult = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let me = data.snapshot?.participant { content(me, data.snapshot?.competition) }
                else {
                    KitEmptyView(symbol: "person.crop.circle.badge.questionmark", title: "ابدأ مشاركتك",
                                 message: "سجّل مشاركتك من الويب، وستظهر هنا رحلتك ودورك.", actionTitle: "تسجيل في الويب", action: openWeb)
                }
            }
            .navigationTitle("دورك").mizanInlineTitle()
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ me: MizanParticipant, _ comp: MizanCompetition?) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                ParticipantHero(me: me).kitReveal()

                if me.status == "approved", !me.pass.isEmpty { passCard(me, comp) }
                if let t = me.transfer, me.status == "in_queue" { TransferCard(t: t).kitReveal(delay: 0.03) }
                if me.status == "in_queue", let q = me.queue { QueueTicketCard(q: q, committee: me.committee).kitReveal(delay: 0.04) }
                if me.status == "in_session" { InSessionCard().kitReveal(delay: 0.04) }
                if me.finished { finishedCard(me) }
                if let s = me.scope, !me.finished { ScopeCard(scope: s).kitReveal(delay: 0.06) }
                if me.queue == nil, !me.finished, let c = me.committee { committeeCard(c) }

                scheduleCard(me, comp)

                MizanHandoffButton(title: me.finished ? "الاعتراض وإيصال النزاهة في الويب" : "التدرّب والاعتراض وإيصال النزاهة في الويب",
                                   symbol: "safari", action: openWeb)
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }

    /// «بطاقتك جاهزة»: the same entry pass the page draws (`MZ1|code`), drawn here on the device.
    private func passCard(_ me: MizanParticipant, _ comp: MizanCompetition?) -> some View {
        VStack(spacing: KitTheme.Space.m) {
            Image(systemName: "qrcode").font(.title2.weight(.semibold)).foregroundStyle(KitTheme.success)
                .frame(width: 48, height: 48).background(KitTheme.success.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityHidden(true)
            Text("بطاقتك جاهزة").font(KitTheme.title())
            MizanQRCode(text: me.pass, label: "رمز دخول ميزان لرقم الوصول \(me.code)")
            Text(me.code).font(KitTheme.number(.title3)).environment(\.layoutDirection, .leftToRight)
            HStack(spacing: KitTheme.Space.l) {
                Label(me.arrivalSlot.isEmpty ? "يُحدد بعد الجدولة" : me.arrivalSlot, systemImage: "calendar.badge.clock")
                if let v = comp?.venue, !v.isEmpty { Label(v, systemImage: "mappin.and.ellipse") }
            }
            .font(.footnote).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.center)
            Text("أظهِر الرمز عند البوابة. أبقِ سطوع الشاشة مرتفعًا.").font(.caption).foregroundStyle(KitTheme.textSecondary)
            if me.selfCheckIn {
                Button(action: openWeb) { Label("أنا وصلت", systemImage: "figure.walk.arrival").font(.headline).frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large)
                    .accessibilityHint("يفتح صفحتك في الويب لتسجيل وصولك")
                Text("يُسجَّل وصولك من صفحتك في الويب.").font(.caption2).foregroundStyle(KitTheme.textSecondary)
            }
        }
        .frame(maxWidth: .infinity)
        .kitCard().kitReveal(delay: 0.03)
    }

    private func finishedCard(_ me: MizanParticipant) -> some View {
        VStack(spacing: KitTheme.Space.m) {
            VStack(spacing: KitTheme.Space.s) {
                Image(systemName: "checkmark.seal.fill").font(.system(size: 40)).foregroundStyle(KitTheme.success).accessibilityHidden(true)
                Text("انتهى اختبارك").font(KitTheme.title())
                Text(me.result != nil ? "نتيجتك جاهزة." : me.resultHeld ? "نتيجتك محفوظة وستظهر حين تسمح سياسة المسابقة بإعلانها." : "تظهر نتيجتك هنا حين تُعلن.")
                    .font(.subheadline).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.center)
                if me.result != nil, !showResult {
                    Button {
                        KitHaptics.select()
                        withAnimation(KitMotion.animation(KitMotion.quick, reduce: reduceMotion)) { showResult = true }
                    } label: { Label("اعرض نتيجتك", systemImage: "rosette").font(.headline).frame(maxWidth: .infinity) }
                        .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large)
                }
            }
            .frame(maxWidth: .infinity)
            .kitCard().kitReveal(delay: 0.04)
            if showResult, let r = me.result {
                ParticipantResultCard(me: me, r: r, openWeb: openWeb)
                    .transition(.opacity)
            }
        }
    }

    private func committeeCard(_ c: MizanCommitteeRef) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            MizanHeader(title: "لجنتك", detail: c.code)
            MizanLabeled(label: "اللجنة", value: c.name)
            MizanLabeled(label: "القاعة", value: c.hall)
            MizanLabeled(label: "الحالة", value: MizanText.committeeStatus(c.status))
        }
        .kitCard().kitReveal(delay: 0.06)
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

/// Who and where on the journey: the code as the page's hero shows it (large, left-to-right, with its kicker).
struct ParticipantHero: View {
    let me: MizanParticipant
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    MizanKicker(text: "رقم وصولك")
                    Text(me.code).font(.system(.largeTitle, design: .rounded).weight(.heavy).monospacedDigit())
                        .foregroundStyle(KitTheme.accent).environment(\.layoutDirection, .leftToRight)
                        .lineLimit(1).minimumScaleFactor(0.6)
                        .accessibilityLabel("رقم وصولك \(me.code)")
                }
                Spacer(minLength: 8)
                KitChip(text: MizanText.participantStatus(me.status), tint: MizanTone.participant(me.status), filled: false)
            }
            Text(me.name.isEmpty ? me.code : me.name).font(.system(.title, design: .serif).weight(.bold)).fixedSize(horizontal: false, vertical: true)
            let line = [me.country, me.riwaya, me.category].filter { !$0.isEmpty }.joined(separator: " · ")
            if !line.isEmpty { Text(line).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
            MizanJourneyBar(stage: me.stage).padding(.top, 6)
        }
        .padding(KitTheme.Space.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            LinearGradient(colors: [KitTheme.accent.opacity(0.14), KitTheme.surface], startPoint: .topLeading, endPoint: .bottomTrailing),
            in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous).strokeBorder(KitTheme.separator, lineWidth: 0.5))
    }
}

/// «تغيّرت لجنتك»: from where to where, how long they waited, and where the equity rule put them.
struct TransferCard: View {
    let t: MizanParticipant.Transfer
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            Label("تغيّرت لجنتك", systemImage: "arrow.left.arrow.right").font(.subheadline.weight(.bold)).foregroundStyle(KitTheme.warning)
            HStack(spacing: 8) {
                chip(t.from)
                Image(systemName: "arrow.left").font(.footnote.weight(.bold)).foregroundStyle(KitTheme.warning).accessibilityHidden(true)
                chip(t.to)
                Label("انتظرت \(t.waitedMinutes) د", systemImage: "clock").font(.caption.weight(.semibold).monospacedDigit())
                    .padding(.horizontal, 8).padding(.vertical, 4).background(KitTheme.surface.opacity(0.7), in: Capsule())
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("انتقلت من اللجنة \(t.from) إلى اللجنة \(t.to) بعد انتظار \(t.waitedMinutes) دقيقة")
            if t.equity {
                Text("#\(t.wouldBe) ← #\(t.fair)").font(.caption.weight(.bold).monospacedDigit())
                    .padding(.horizontal, 8).padding(.vertical, 4).background(KitTheme.surface.opacity(0.7), in: Capsule())
                    .accessibilityLabel("كان موضعك سيكون \(t.wouldBe) وصار \(t.fair)")
            }
            DisclosureGroup("التفاصيل", isExpanded: $open) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t.equity
                         ? "انتظارك السابق محسوب لك: انتظرت \(t.waitedMinutes) دقيقة، فلم تبدأ من آخر الطابور. كان موضعك سيكون رقم \(t.wouldBe)، وصار رقم \(t.fair)."
                         : "انتقل دورك معك. انتظرت \(t.waitedMinutes) دقيقة قبل النقل.")
                    if !t.reason.isEmpty { Text("السبب: \(t.reason)").foregroundStyle(KitTheme.textSecondary) }
                }
                .font(.footnote).fixedSize(horizontal: false, vertical: true).padding(.top, 4)
            }
            .font(.footnote.weight(.semibold)).tint(KitTheme.warning)
        }
        .padding(KitTheme.Space.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(KitTheme.warning.opacity(0.09), in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous).strokeBorder(KitTheme.warning.opacity(0.35), lineWidth: 1))
    }
    private func chip(_ s: String) -> some View {
        Text(s).font(.subheadline.weight(.heavy).monospacedDigit()).environment(\.layoutDirection, .leftToRight)
            .padding(.horizontal, 10).padding(.vertical, 4).background(KitTheme.surface, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

/// The queue as the page shows it: a tear-off ticket with the printed number, how many are ahead, the ribbon and the estimate.
struct QueueTicketCard: View {
    let q: MizanParticipant.Queue
    let committee: MizanCommitteeRef?
    var body: some View {
        VStack(spacing: KitTheme.Space.m) {
            ticket
            MizanKicker(text: "حالة الدور")
            Text("\(q.ahead)").font(.system(size: 48, weight: .heavy, design: .rounded).monospacedDigit())
                .contentTransition(.numericText()).animation(.default, value: q.ahead)
            Text(q.ahead == 0 ? "أنت التالي" : "متسابق أمامك").font(.subheadline.weight(.bold))
            if q.size > 0 { ribbon }
            MizanStatRow {
                tile("~\(q.waitMinutes)", "دقيقة تقديريًا")
                tile(MizanText.parse(q.expectedAt).map { MizanText.shortTime(ISO8601DateFormatter().string(from: $0)) } ?? "—", "وقت متوقع")
            }
            Text("يتغير التقدير مع حركة اللجان؛ ليس وعدًا بموعد.").font(.caption).foregroundStyle(KitTheme.textSecondary)
            if let c = committee {
                Text([c.code, c.name, c.hall].filter { !$0.isEmpty }.joined(separator: " · ")).font(.footnote.weight(.semibold)).foregroundStyle(KitTheme.textSecondary)
            }
        }
        .frame(maxWidth: .infinity)
        .kitCard()
        .accessibilityElement(children: .contain)
    }

    private var ticket: some View {
        HStack(spacing: 0) {
            VStack(spacing: 2) {
                Text("تذكرتك").font(.caption.weight(.bold)).foregroundStyle(.white.opacity(0.85))
                Text("\(q.ticketNumber)").font(.system(size: 44, weight: .heavy, design: .rounded).monospacedDigit()).foregroundStyle(.white)
            }
            .frame(maxWidth: .infinity).padding(.vertical, 14)
            Rectangle().fill(.clear).frame(width: 1)
                .overlay(Line().stroke(style: StrokeStyle(lineWidth: 1.5, dash: [4, 4])).foregroundStyle(.white.opacity(0.6)))
            VStack(spacing: 2) {
                Text("اللجنة").font(.caption.weight(.bold)).foregroundStyle(.white.opacity(0.85))
                Text(committee?.code ?? "—").font(.title3.weight(.heavy).monospacedDigit()).foregroundStyle(.white)
                    .environment(\.layoutDirection, .leftToRight)
            }
            .frame(width: 96).padding(.vertical, 14)
        }
        .background(LinearGradient(colors: [KitTheme.brand, KitTheme.brand.opacity(0.82)], startPoint: .top, endPoint: .bottom))
        .mask(TicketShape(notchAt: 96).fill(style: FillStyle(eoFill: true)).flipsForRightToLeftLayoutDirection(true))
        .shadow(color: KitTheme.brand.opacity(0.25), radius: 8, y: 4)
        .frame(maxWidth: 300)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("تذكرتك رقم \(q.ticketNumber)\(committee.map { "، اللجنة \($0.code)" } ?? "")")
    }

    private var ribbon: some View {
        let total = min(q.size, 14), you = min(q.ahead + 1, total)
        return HStack(spacing: 4) {
            ForEach(1...max(1, total), id: \.self) { i in
                Capsule().fill(i == you ? KitTheme.accent : (i < you ? KitTheme.accent.opacity(0.35) : KitTheme.separator))
                    .frame(width: i == you ? 22 : 10, height: 8)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("موضعك \(q.ahead + 1) من \(q.size)")
    }

    private func tile(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(KitTheme.number(.headline))
            Text(label).font(.caption2).foregroundStyle(KitTheme.textSecondary)
        }
        .frame(maxWidth: .infinity).padding(KitTheme.Space.m)
        .background(KitTheme.surfaceRaised, in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

private struct Line: Shape {
    func path(in r: CGRect) -> Path { var p = Path(); p.move(to: CGPoint(x: r.midX, y: r.minY + 8)); p.addLine(to: CGPoint(x: r.midX, y: r.maxY - 8)); return p }
}

/// A ticket: rounded corners with a half-circle notch top and bottom at the perforation, `notchAt` from the trailing
/// edge (drawn left-to-right; the view flips it for right-to-left). Used as an even-odd mask, so the circles cut the notches.
struct TicketShape: Shape {
    var notchAt: CGFloat
    func path(in r: CGRect) -> Path {
        var p = Path(roundedRect: r, cornerRadius: 16, style: .continuous)
        let radius: CGFloat = 9, x = r.maxX - notchAt
        p.addEllipse(in: CGRect(x: x - radius, y: r.minY - radius, width: radius * 2, height: radius * 2))
        p.addEllipse(in: CGRect(x: x - radius, y: r.maxY - radius, width: radius * 2, height: radius * 2))
        return p
    }
}

/// «اختبارك جارٍ الآن»: a calm live dot (still when Reduce Motion is on).
struct InSessionCard: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulse = false
    var body: some View {
        VStack(spacing: KitTheme.Space.s) {
            Circle().fill(KitTheme.success).frame(width: 12, height: 12)
                .overlay(Circle().stroke(KitTheme.success.opacity(0.4), lineWidth: 6).scaleEffect(pulse ? 2 : 1).opacity(pulse ? 0 : 1))
                .onAppear { if !reduceMotion { withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulse = true } } }
                .accessibilityHidden(true)
            Text("اختبارك جارٍ الآن").font(KitTheme.title())
            Text("المحكم يستمع. لا تحتاج إلى أي إجراء.").font(.subheadline).foregroundStyle(KitTheme.textSecondary)
        }
        .frame(maxWidth: .infinity)
        .kitCard()
        .accessibilityElement(children: .combine)
    }
}

/// «نطاق الفئة»: one line, the counts under «التفاصيل», and the promise «لن تُسأل خارج هذا النطاق».
struct ScopeCard: View {
    let scope: MizanParticipant.Scope
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            HStack(spacing: KitTheme.Space.m) {
                Image(systemName: "book.closed.fill").font(.title2).foregroundStyle(KitTheme.success)
                    .frame(width: 52, height: 52).background(KitTheme.success.opacity(0.12), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("نطاق الفئة").font(.footnote.weight(.bold)).foregroundStyle(KitTheme.textSecondary)
                    Text(scope.text.isEmpty ? "لم يُحدَّد بعد" : scope.text).font(.title3.weight(.heavy)).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            Text(scope.blocked ? "راجع إدارة المسابقة." : "لن تُسأل خارج هذا النطاق.").font(.subheadline).foregroundStyle(KitTheme.textSecondary)
            if !scope.blocked {
                DisclosureGroup("التفاصيل", isExpanded: $open) {
                    MizanStatRow {
                        count(MizanText.score(scope.juz), "الأجزاء")
                        count("\(scope.ayat)", "الآيات")
                    }
                    .padding(.top, 6)
                }
                .font(.subheadline.weight(.semibold)).tint(KitTheme.success)
            }
        }
        .kitCard()
    }
    private func count(_ v: String, _ l: String) -> some View {
        VStack(spacing: 2) {
            Text(v).font(KitTheme.number(.title)).foregroundStyle(KitTheme.success)
            Text(l).font(.subheadline.weight(.bold)).foregroundStyle(KitTheme.textSecondary)
        }
        .frame(maxWidth: .infinity).padding(KitTheme.Space.m)
        .background(KitTheme.success.opacity(0.07), in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - The result card (only ever drawn from a result the page has released)

struct ParticipantResultCard: View {
    let me: MizanParticipant
    let r: MizanParticipant.Result
    var openWeb: () -> Void
    @State private var shareImage: Image?

    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    MizanKicker(text: "بعد الاختبار")
                    Text("نتيجتك").font(KitTheme.title())
                }
                Spacer()
                Image(systemName: "checkmark.shield.fill").font(.title2).foregroundStyle(KitTheme.success).accessibilityHidden(true)
            }
            MizanResultFace(me: me, r: r)
            MizanStatRow {
                VStack(spacing: 4) {
                    Image(systemName: "trophy.fill").font(.title2).foregroundStyle(KitTheme.warning).accessibilityHidden(true)
                    Text(r.rank.map { "#\($0)" } ?? "#—").font(KitTheme.number(.largeTitle))
                    Text("الترتيب").font(.subheadline.weight(.bold)).foregroundStyle(KitTheme.textSecondary)
                }
                .frame(maxWidth: .infinity).padding(KitTheme.Space.l)
                .background(KitTheme.surfaceRaised, in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
                .accessibilityElement(children: .combine)
                if let s = r.standing {
                    VStack(spacing: 6) {
                        MizanRing(percent: Int(s.percentage.rounded()), tint: KitTheme.success)
                        Text(s.text).font(.headline).foregroundStyle(KitTheme.success).multilineTextAlignment(.center)
                        if let t = s.threshold { Label("العتبة \(MizanText.score(t))٪", systemImage: "rosette").font(.caption.weight(.bold)).foregroundStyle(KitTheme.textSecondary) }
                    }
                    .frame(maxWidth: .infinity).padding(KitTheme.Space.l)
                    .background(KitTheme.success.opacity(0.06), in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous).strokeBorder(KitTheme.success.opacity(0.25), lineWidth: 1))
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(s.threshold.map { "\(MizanText.score(s.percentage)) بالمئة من الدرجة الكاملة، والعتبة \(MizanText.score($0)) بالمئة. \(s.text)" } ?? "\(MizanText.score(s.percentage)) بالمئة من الدرجة الكاملة. \(s.text)")
                } else {
                    VStack(spacing: 4) {
                        Text(String(format: "%.2f", r.score)).font(KitTheme.number(.largeTitle))
                        Text("الدرجة").font(.subheadline.weight(.bold)).foregroundStyle(KitTheme.textSecondary)
                    }
                    .frame(maxWidth: .infinity).padding(KitTheme.Space.l)
                    .background(KitTheme.surfaceRaised, in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
                    .accessibilityElement(children: .combine)
                }
            }
            if r.standing != nil {
                Label("المركز بنسبة معلنة مسبقًا.", systemImage: "info.circle").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    .frame(maxWidth: .infinity)
            }
            if let shareImage {
                ShareLink(item: shareImage, preview: SharePreview("نتيجتي في ميزان", image: shareImage)) {
                    Label("مشاركة بطاقة النتيجة", systemImage: "square.and.arrow.up").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large)
            }
            HStack(spacing: KitTheme.Space.m) {
                if me.appeals { MizanHandoffButton(title: "اعتراض", symbol: "exclamationmark.triangle", action: openWeb) }
                MizanHandoffButton(title: "إيصال النزاهة", symbol: "printer", action: openWeb)
            }
            Text("الاعتراض وإيصال النزاهة يُفتحان في صفحتك على الويب.").font(.caption2).foregroundStyle(KitTheme.textSecondary)
        }
        .kitCard()
        .task(id: r) { render() }
    }

    /// The shareable face, drawn once on the device in light appearance (as the page's card is printed).
    @MainActor private func render() {
        let face = MizanResultFace(me: me, r: r).padding(20).frame(width: 360)
            .background(Color.white).environment(\.colorScheme, .light).environment(\.layoutDirection, .rightToLeft)
        let renderer = ImageRenderer(content: face)
        renderer.scale = 3
        if let cg = renderer.cgImage { shareImage = Image(decorative: cg, scale: 3) }
    }
}

/// The result's face: the moment a participant and their family photograph and share.
struct MizanResultFace: View {
    let me: MizanParticipant
    let r: MizanParticipant.Result
    var body: some View {
        VStack(spacing: KitTheme.Space.s) {
            Text("ميزان").font(.caption.weight(.heavy)).foregroundStyle(KitTheme.brand)
            Text(me.name.isEmpty ? me.code : me.name).font(.system(.title2, design: .serif).weight(.bold)).multilineTextAlignment(.center)
            Text([me.code, me.riwaya, r.category.isEmpty ? me.category : r.category].filter { !$0.isEmpty }.joined(separator: " · "))
                .font(.footnote).foregroundStyle(KitTheme.textSecondary)
            Text(MizanText.score(r.score)).font(.system(size: 60, weight: .heavy, design: .rounded).monospacedDigit())
                .foregroundStyle(KitTheme.brand).contentTransition(.numericText())
            Text("من ١٠٠").font(.footnote).foregroundStyle(KitTheme.textSecondary)
            if r.sealed {
                Label("نتيجة مختومة بسلسلة ميزان", systemImage: "seal.fill").font(.caption.weight(.bold)).foregroundStyle(KitTheme.success)
                    .padding(.horizontal, 10).padding(.vertical, 5).background(KitTheme.success.opacity(0.12), in: Capsule())
            } else {
                KitChip(text: MizanText.resultStatus(r.status), tint: MizanTone.result(r.status))
            }
        }
        .frame(maxWidth: .infinity)
        .padding(KitTheme.Space.l)
        .background(
            LinearGradient(colors: [KitTheme.brand.opacity(0.10), KitTheme.surface], startPoint: .top, endPoint: .bottom),
            in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous).strokeBorder(KitTheme.brand.opacity(0.2), lineWidth: 1))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("نتيجتك \(MizanText.score(r.score)) من مئة\(r.sealed ? "، مختومة" : "")")
    }
}

// MARK: - «سجلّك»: the Mizan passport, the certificate, and the released result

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
            .navigationTitle("سجلّك").mizanInlineTitle()
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ me: MizanParticipant) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                if !me.passport.isEmpty {
                    VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                        MizanKicker(text: "سجل مشاركات ميزان")
                        ForEach(Array(me.passport.enumerated()), id: \.offset) { _, x in
                            HStack(spacing: KitTheme.Space.m) {
                                Image(systemName: "checkmark.seal").foregroundStyle(KitTheme.success).accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(x.competition).font(.subheadline.weight(.bold)).fixedSize(horizontal: false, vertical: true)
                                    Text([x.year, x.category].filter { !$0.isEmpty }.joined(separator: " · ")).font(.caption).foregroundStyle(KitTheme.textSecondary)
                                }
                                Spacer(minLength: 6)
                                KitChip(text: x.verified ? "موثق" : "غير موثق", tint: x.verified ? KitTheme.success : KitTheme.textSecondary)
                            }
                            .padding(KitTheme.Space.m)
                            .background(KitTheme.surfaceRaised, in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
                            .accessibilityElement(children: .combine)
                        }
                    }
                    .kitCard().kitReveal()
                }

                if let c = me.certificate {
                    HStack(spacing: KitTheme.Space.m) {
                        Image(systemName: "rosette").font(.title2).foregroundStyle(KitTheme.warning)
                            .frame(width: 48, height: 48).background(KitTheme.warning.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("الشهادة جاهزة").font(.headline)
                            Text(c.number).font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary).environment(\.layoutDirection, .leftToRight)
                            Text(MizanText.shortDate(c.issuedAt)).font(.caption).foregroundStyle(KitTheme.textSecondary)
                        }
                        Spacer(minLength: 6)
                        Button(action: openWeb) { Label("فتح", systemImage: "doc.text") }
                            .buttonStyle(.bordered).tint(KitTheme.accent)
                            .accessibilityHint("يفتح الشهادة للعرض والطباعة في الويب")
                    }
                    .kitCard().kitReveal(delay: 0.04)
                }

                if let r = me.result {
                    ParticipantResultCard(me: me, r: r, openWeb: openWeb).kitReveal(delay: 0.08)
                } else if me.resultHeld {
                    MizanBanner(message: "نتيجتك محفوظة وستظهر حين تسمح سياسة المسابقة بإعلانها.", tone: KitTheme.info, symbol: "lock.fill")
                } else if me.passport.isEmpty && me.certificate == nil {
                    MizanBanner(message: me.stage >= 4 ? "نتيجتك لم تُنشر بعد." : "تظهر نتيجتك هنا بعد اختبارك وإعلان المسابقة لها.",
                                tone: KitTheme.textSecondary, symbol: "hourglass")
                }
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }
}
