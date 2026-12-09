import SwiftUI

// MARK: - The competition manager's sections, read-only. Approving, rejecting, sealing and publishing stay in the page.

private let statusOrder = ["draft", "submitted", "under_review", "approved", "checked_in", "in_queue", "in_session", "tested", "appealed", "certified", "rejected"]

struct AdminOverviewScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let s = data.snapshot, let admin = s.admin { content(s, admin) }
                else { KitEmptyView(symbol: "square.grid.2x2", title: "لا بيانات بعد", message: "تظهر هنا نظرة المسابقة حين تصل بياناتها.", actionTitle: "افتح في الويب", action: openWeb) }
            }
            .navigationTitle("نظرة عامة").mizanInlineTitle()
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ s: MizanSnapshot, _ a: MizanAdminBoard) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                if let c = s.competition { CompetitionHeader(c: c).kitCard().kitReveal() }
                if let c = s.competition { journeyCard(c, a) }
                if !a.setup.isEmpty { SetupPathCard(steps: a.setup, openWeb: openWeb).kitReveal(delay: 0.03) }
                if !a.registrationLink.isEmpty, let url = URL(string: a.registrationLink) {
                    RegistrationLinkCard(link: a.registrationLink, url: url, name: s.competition?.name ?? "").kitReveal(delay: 0.04)
                }
                if !a.attention.isEmpty { AttentionCard(items: a.attentionSorted, openWeb: openWeb).kitReveal(delay: 0.05) }
                MizanStatRow {
                    MizanStat(title: "المشاركون", value: "\(a.total)", symbol: "person.3")
                    MizanStat(title: "المقبولون", value: "\(s.competition?.approved ?? 0)", symbol: "checkmark.seal", tint: KitTheme.success)
                }
                MizanStatRow {
                    MizanStat(title: "حضروا", value: "\(s.competition?.attended ?? 0)", symbol: "figure.walk.arrival", tint: KitTheme.info)
                    MizanStat(title: "في الطابور", value: "\(a.counts["in_queue"] ?? 0)", symbol: "list.number", tint: KitTheme.warning)
                }

                let top = max(1, a.counts.values.max() ?? 1)
                VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                    MizanHeader(title: "حالات المشاركين")
                    ForEach(statusOrder.filter { (a.counts[$0] ?? 0) > 0 }, id: \.self) { k in
                        MizanBar(label: MizanText.participantStatus(k), value: a.counts[k] ?? 0, maximum: top, tint: MizanTone.participant(k))
                    }
                    if a.counts.isEmpty { Text("لا مشاركين بعد.").font(.subheadline).foregroundStyle(KitTheme.textSecondary) }
                }
                .kitCard().kitReveal(delay: 0.04)

                VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                    MizanHeader(title: "اللجان", detail: a.committees.isEmpty ? nil : "\(a.committees.count)")
                    if a.committees.isEmpty { Text("لم تُنشأ لجان بعد.").font(.subheadline).foregroundStyle(KitTheme.textSecondary) }
                    ForEach(a.committees) { c in
                        MizanRowView(title: c.name, subtitle: [c.code, c.hall, "\(c.judges) محكّم", "الطابور \(c.queue)", "أنهى \(c.done)"].filter { !$0.isEmpty }.joined(separator: " · "),
                                     symbol: "person.3.sequence", tint: MizanTone.committee(c.status)) {
                            KitChip(text: MizanText.committeeStatus(c.status), tint: MizanTone.committee(c.status))
                        }
                        if c.id != a.committees.last?.id { Divider() }
                    }
                }
                .kitCard().kitReveal(delay: 0.08)

                VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                    MizanHeader(title: "النتائج")
                    MizanLabeled(label: "منشورة", value: "\(a.results.published)")
                    MizanLabeled(label: "مختومة", value: "\(a.results.sealed)")
                    MizanLabeled(label: "قيد المراجعة", value: "\(a.results.pending)")
                }
                .kitCard().kitReveal(delay: 0.12)

                Button(action: openWeb) { Label("الإجراءات والإعدادات في الويب", systemImage: "safari").frame(maxWidth: .infinity) }
                    .buttonStyle(.bordered).tint(KitTheme.accent).controlSize(.large)
            }
            .padding(KitTheme.Space.l)
            .mizanColumn()
        }
        .refreshable { native.pull() }
        .kitBackdrop()
    }

    /// «رحلة المسابقة»: the six stations with «أنت هنا», and the dual-seal count when the competition requires two approvals.
    private func journeyCard(_ c: MizanCompetition, _ a: MizanAdminBoard) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            VStack(alignment: .leading, spacing: 2) {
                MizanKicker(text: "نبض المسابقة")
                Text("رحلة المسابقة").font(KitTheme.headline())
            }
            MizanJourneyBar(stage: MizanText.competitionStep(c.status) + 1, steps: MizanText.competitionSteps)
            if a.seal.required > 0, a.seal.approvals > 0 {
                Label("اعتماد النتائج: \(a.seal.approvals) من \(a.seal.required)", systemImage: "lock.shield")
                    .font(.subheadline.weight(.bold)).foregroundStyle(KitTheme.warning)
                    .padding(KitTheme.Space.m).frame(maxWidth: .infinity, alignment: .leading)
                    .background(KitTheme.warning.opacity(0.1), in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
            }
        }
        .kitCard().kitReveal(delay: 0.02)
    }
}

/// «ابدأ من هنا»: the six setup steps as the page counts them; the next one is lit and every step opens the page.
struct SetupPathCard: View {
    let steps: [MizanAdminBoard.SetupStep]
    var openWeb: () -> Void
    @State private var expanded = false
    private static let symbols = ["identity": "touchid", "categories": "book.closed", "criteria": "checklist", "panels": "hammer", "open": "paperplane", "people": "person.3"]
    var body: some View {
        let done = steps.filter(\.done).count
        let next = steps.first { !$0.done }?.id
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    MizanKicker(text: "ابدأ من هنا")
                    Text(next == nil ? "اكتمل الإعداد" : "إعداد المسابقة").font(KitTheme.headline())
                }
                Spacer()
                Text("\(done) من \(steps.count)").font(.footnote.weight(.bold).monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
            }
            ProgressView(value: Double(done), total: Double(max(1, steps.count))).tint(KitTheme.success)
            if next != nil || expanded {
                ForEach(steps) { step in
                    Button(action: openWeb) {
                        HStack(spacing: KitTheme.Space.m) {
                            Image(systemName: step.done ? "checkmark.circle.fill" : (Self.symbols[step.id] ?? "circle"))
                                .font(.body.weight(.semibold)).foregroundStyle(step.done ? KitTheme.success : (step.id == next ? KitTheme.accent : KitTheme.textSecondary))
                                .frame(width: 28)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(step.title).font(.subheadline.weight(step.id == next ? .bold : .medium)).foregroundStyle(KitTheme.textPrimary)
                                if !step.note.isEmpty { Text(step.note).font(.caption).foregroundStyle(KitTheme.textSecondary) }
                            }
                            Spacer(minLength: 4)
                            if step.id == next { KitChip(text: "التالي", tint: KitTheme.accent, filled: true) }
                            Image(systemName: "chevron.backward").font(.caption.weight(.bold)).foregroundStyle(KitTheme.textSecondary).flipsForRightToLeftLayoutDirection(true)
                        }
                        .padding(.vertical, 6).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(step.title)، \(step.done ? "مكتملة" : step.id == next ? "التالية" : "لم تكتمل")")
                    .accessibilityHint("يفتح الخطوة في الويب")
                }
            } else {
                Button { expanded = true } label: { Text("عرض الخطوات").font(.footnote.weight(.semibold)) }.tint(KitTheme.accent)
            }
        }
        .kitCard()
    }
}

/// «رابط التسجيل»: the public link once the competition is open, with its QR, copy and the system share sheet.
struct RegistrationLinkCard: View {
    let link: String
    let url: URL
    let name: String
    @State private var copied = false
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            Text("رابط التسجيل").font(KitTheme.headline())
            HStack(alignment: .center, spacing: KitTheme.Space.l) {
                VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                    Text(link).font(.caption.monospaced()).foregroundStyle(KitTheme.textSecondary).lineLimit(2).truncationMode(.middle)
                        .environment(\.layoutDirection, .leftToRight).textSelection(.enabled)
                    Button {
                        MizanPasteboard.copy(link); KitHaptics.success(); copied = true
                        Task { try? await Task.sleep(nanoseconds: 1_800_000_000); copied = false }
                    } label: { Label(copied ? "تم النسخ" : "نسخ الرابط", systemImage: copied ? "checkmark" : "doc.on.doc").frame(maxWidth: .infinity) }
                        .buttonStyle(.borderedProminent).tint(KitTheme.brand)
                    ShareLink(item: url, subject: Text(name), message: Text(name)) { Label("مشاركة", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered).tint(KitTheme.accent)
                    Link(destination: url) { Label("فتح", systemImage: "globe").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered).tint(KitTheme.accent)
                }
                VStack(spacing: 4) {
                    MizanQRCode(text: link, size: 112, label: "رمز التسجيل في المسابقة")
                    Label("امسح للتسجيل", systemImage: "qrcode").font(.caption2.weight(.bold)).foregroundStyle(KitTheme.textSecondary)
                }
            }
            Text("أرسله للمتسابقين أو اطبع الرمز؛ يفتح التسجيل مباشرة.").font(.footnote).foregroundStyle(KitTheme.textSecondary)
        }
        .kitCard()
    }
}

/// «ما يحتاج انتباهك»: the most serious first; each opens the page, where the decision is taken and recorded.
struct AttentionCard: View {
    let items: [MizanAdminBoard.Attention]
    var openWeb: () -> Void
    private func tone(_ t: String) -> Color { t == "critical" ? KitTheme.danger : t == "warning" ? KitTheme.warning : KitTheme.info }
    private func symbol(_ a: MizanAdminBoard.Attention) -> String {
        a.kind == "review" ? "person.crop.circle.badge.exclamationmark" : a.kind == "incident" ? "exclamationmark.triangle.fill" : "gearshape"
    }
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            MizanHeader(title: "ما يحتاج انتباهك", detail: "\(items.count)")
            ForEach(items.prefix(6)) { a in
                Button(action: openWeb) {
                    MizanRowView(title: a.title, subtitle: a.kind == "review" ? "مراجعة" : a.kind == "incident" ? "عطل أثناء التشغيل" : "إعداد",
                                 symbol: symbol(a), tint: tone(a.tone)) {
                        if a.count > 1 { KitChip(text: "×\(a.count)", tint: tone(a.tone)) }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityHint("يفتح في الويب")
                if a.id != items.prefix(6).last?.id { Divider() }
            }
            if items.count > 6 { Text("و\(items.count - 6) غيرها في الويب.").font(.footnote).foregroundStyle(KitTheme.textSecondary) }
        }
        .kitCard()
    }
}

struct CompetitionHeader: View {
    let c: MizanCompetition
    var body: some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            HStack(alignment: .firstTextBaseline) {
                Text(c.name).font(KitTheme.title()).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
                KitChip(text: MizanText.competitionStatus(c.status), tint: MizanTone.competition(c.status))
            }
            if !c.edition.isEmpty { Text(c.edition).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
            Text("\(MizanText.shortDate(c.start)) — \(MizanText.shortDate(c.end))").font(.subheadline)
            if !c.venue.isEmpty { Label(c.venue, systemImage: "mappin.and.ellipse").font(.subheadline).foregroundStyle(KitTheme.textSecondary) }
            if c.days > 0 { ProgressView(value: Double(min(c.day, c.days)), total: Double(c.days)).tint(KitTheme.accent).padding(.top, 2)
                Text("اليوم \(max(1, c.day)) من \(c.days)").font(.caption).foregroundStyle(KitTheme.textSecondary) }
        }
    }
}

// MARK: - المشاركون

struct AdminParticipantsScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var query = ""
    @State private var filter = "all"
    @State private var picked: MizanAdminBoard.Person?

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let a = data.snapshot?.admin { list(a) }
                else { KitEmptyView(symbol: "person.3", title: "لا مشاركين بعد", actionTitle: "افتح في الويب", action: openWeb) }
            }
            .navigationTitle("المشاركون").mizanInlineTitle()
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
        .sheet(item: $picked) { p in ParticipantSheet(person: p, openWeb: { picked = nil; openWeb() }) }
    }

    private func rows(_ a: MizanAdminBoard) -> [MizanAdminBoard.Person] {
        let q = MizanSearch.fold(query)
        return a.participants.filter { p in
            (filter == "all" || p.status == filter) &&
            (q.isEmpty || MizanSearch.fold(p.name).contains(q) || MizanSearch.fold(p.code).contains(q) || MizanSearch.fold(p.category).contains(q))
        }
    }

    private func list(_ a: MizanAdminBoard) -> some View {
        let shown = rows(a)
        return List {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        FilterPill(title: "الكل (\(a.total))", on: filter == "all") { filter = "all" }
                        ForEach(statusOrder.filter { (a.counts[$0] ?? 0) > 0 }, id: \.self) { k in
                            FilterPill(title: "\(MizanText.participantStatus(k)) (\(a.counts[k] ?? 0))", on: filter == k) { filter = k }
                        }
                    }
                }
                .listRowInsets(EdgeInsets(top: 6, leading: 12, bottom: 6, trailing: 12)).listRowBackground(Color.clear)
            }
            Section {
                if shown.isEmpty {
                    Text(a.participants.isEmpty ? "لا مشاركين." : "لا نتائج مطابقة.").foregroundStyle(KitTheme.textSecondary)
                }
                ForEach(shown) { p in
                    Button { KitHaptics.select(); picked = p } label: {
                        MizanRowView(title: p.name.isEmpty ? p.code : p.name,
                                     subtitle: [p.code, p.category, p.committee].filter { !$0.isEmpty }.joined(separator: " · "),
                                     symbol: "person.fill", tint: MizanTone.participant(p.status)) {
                            KitChip(text: MizanText.participantStatus(p.status), tint: MizanTone.participant(p.status))
                        }
                    }
                    .buttonStyle(.plain)
                }
            } footer: {
                if a.total > a.participants.count {
                    Text("يُعرض أول \(a.participants.count) من \(a.total). ابحث بالاسم أو الرمز، أو افتح القائمة الكاملة في الويب.")
                }
            }
        }
        .mizanListStyle().scrollContentBackground(.hidden)
        .searchable(text: $query, prompt: "ابحث بالاسم أو الرمز أو الفئة")
        .refreshable { native.pull() }
        .mizanColumn()
    }
}

struct FilterPill: View {
    let title: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button { KitHaptics.select(); action() } label: {
            Text(title).font(.footnote.weight(.semibold)).padding(.horizontal, 12).padding(.vertical, 7)
                .foregroundStyle(on ? Color.white : KitTheme.textPrimary)
                .background(Capsule().fill(on ? KitTheme.brand : KitTheme.surfaceRaised))
        }
        .buttonStyle(KitPress())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct ParticipantSheet: View {
    let person: MizanAdminBoard.Person
    var openWeb: () -> Void
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                Text(person.name.isEmpty ? person.code : person.name).font(KitTheme.title())
                HStack { KitChip(text: MizanText.participantStatus(person.status), tint: MizanTone.participant(person.status)) }
                MizanLabeled(label: "رقم الوصول", value: person.code)
                MizanLabeled(label: "الفئة", value: person.category)
                MizanLabeled(label: "اللجنة", value: person.committee)
                Spacer()
                Text("الاعتماد والرفض والتعديل والحذف وبطاقات الرحلة تُنفَّذ في الويب حيث تُسجَّل في سجل التدقيق.")
                    .font(.footnote).foregroundStyle(KitTheme.textSecondary)
                Button(action: openWeb) { Label("افتح في الويب", systemImage: "safari").frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large)
            }
            .padding(KitTheme.Space.l)
            .navigationTitle("المشارك").mizanInlineTitle()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
            .kitBackdrop()
        }
        .presentationDetents([.medium, .large])
        .mizanSheetSize()
    }
}

// MARK: - النتائج (sealed and published only)

struct AdminResultsScreen: View {
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var query = ""

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                if let a = data.snapshot?.admin { list(a) }
                else { KitEmptyView(symbol: "rosette", title: "لا نتائج بعد", actionTitle: "افتح في الويب", action: openWeb) }
            }
            .navigationTitle("النتائج").mizanInlineTitle()
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func list(_ a: MizanAdminBoard) -> some View {
        let q = MizanSearch.fold(query)
        let shown = a.published.filter { q.isEmpty || MizanSearch.fold($0.name).contains(q) || MizanSearch.fold($0.code).contains(q) || MizanSearch.fold($0.category).contains(q) }
        return List {
            Section {
                MizanStatRow {
                    MizanStat(title: "منشورة", value: "\(a.results.published)", symbol: "checkmark.seal", tint: KitTheme.success)
                    MizanStat(title: "مختومة", value: "\(a.results.sealed)", symbol: "seal", tint: KitTheme.accent)
                    MizanStat(title: "قيد المراجعة", value: "\(a.results.pending)", symbol: "hourglass", tint: KitTheme.warning)
                }
                .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
            }
            Section {
                if shown.isEmpty { Text("لا نتائج مختومة أو منشورة بعد.").foregroundStyle(KitTheme.textSecondary) }
                ForEach(shown) { r in
                    MizanRowView(title: r.name.isEmpty ? r.code : r.name, subtitle: [r.code, r.category].filter { !$0.isEmpty }.joined(separator: " · "),
                                 symbol: "rosette", tint: KitTheme.accent) {
                        Text(MizanText.score(r.score)).font(KitTheme.number(.headline))
                    }
                }
            } header: { Text("النتائج المختومة والمنشورة") } footer: {
                Text("درجات النتائج قيد الحساب لا تُعرض هنا. ختم النتائج ونشرها وفضّ التعادل وطباعة الشهادات تتم في الويب.")
            }
            Section {
                Button(action: openWeb) { Label("الختم والنشر وفضّ التعادل في الويب", systemImage: "safari") }
            }
        }
        .mizanListStyle().scrollContentBackground(.hidden)
        .searchable(text: $query, prompt: "ابحث في النتائج")
        .refreshable { native.pull() }
        .mizanColumn()
    }
}
