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
            .navigationTitle("نظرة عامة").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func content(_ s: MizanSnapshot, _ a: MizanAdminBoard) -> some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                if let c = s.competition { CompetitionHeader(c: c).kitCard().kitReveal() }
                HStack(spacing: KitTheme.Space.m) {
                    MizanStat(title: "المشاركون", value: "\(a.total)", symbol: "person.3")
                    MizanStat(title: "المقبولون", value: "\(s.competition?.approved ?? 0)", symbol: "checkmark.seal", tint: KitTheme.success)
                }
                HStack(spacing: KitTheme.Space.m) {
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
            .navigationTitle("المشاركون").navigationBarTitleDisplayMode(.inline)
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
        .listStyle(.insetGrouped).scrollContentBackground(.hidden)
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
            .navigationTitle("المشارك").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
            .kitBackdrop()
        }
        .presentationDetents([.medium, .large])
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
            .navigationTitle("النتائج").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: openWeb, refresh: { native.pull() }) }
        }
    }

    private func list(_ a: MizanAdminBoard) -> some View {
        let q = MizanSearch.fold(query)
        let shown = a.published.filter { q.isEmpty || MizanSearch.fold($0.name).contains(q) || MizanSearch.fold($0.code).contains(q) || MizanSearch.fold($0.category).contains(q) }
        return List {
            Section {
                HStack(spacing: KitTheme.Space.m) {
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
        .listStyle(.insetGrouped).scrollContentBackground(.hidden)
        .searchable(text: $query, prompt: "ابحث في النتائج")
        .refreshable { native.pull() }
        .mizanColumn()
    }
}
