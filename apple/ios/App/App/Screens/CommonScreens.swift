import SwiftUI

// MARK: - المسابقات (read-only list of the competitions the account manages)

struct CompetitionsScreen: View {
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var query = ""

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                let all = data.snapshot?.competitions ?? []
                let q = MizanSearch.fold(query)
                let shown = all.filter { q.isEmpty || MizanSearch.fold($0.name).contains(q) || MizanSearch.fold($0.edition).contains(q) }
                if all.isEmpty { KitEmptyView(symbol: "trophy", title: "لا مسابقات", message: "تظهر هنا مسابقات حسابك.") }
                else {
                    List {
                        ForEach(shown) { c in
                            NavigationLink { CompetitionDetail(c: c) } label: {
                                MizanRowView(title: c.name, subtitle: [c.edition, MizanText.shortDate(c.start)].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "),
                                             symbol: c.current ? "trophy.fill" : "trophy", tint: MizanTone.competition(c.status)) {
                                    KitChip(text: c.current ? "الحالية" : MizanText.competitionStatus(c.status), tint: MizanTone.competition(c.status))
                                }
                            }
                        }
                    }
                    .listStyle(.insetGrouped).scrollContentBackground(.hidden)
                    .searchable(text: $query, prompt: "ابحث في المسابقات")
                    .refreshable { native.pull() }
                    .mizanColumn()
                }
            }
            .navigationTitle("المسابقات").navigationBarTitleDisplayMode(.inline)
            .toolbar { MizanToolbar(openWeb: nil, refresh: { native.pull() }) }
        }
    }
}

struct CompetitionDetail: View {
    let c: MizanCompetition
    var body: some View {
        ScrollView {
            VStack(spacing: KitTheme.Space.l) {
                CompetitionHeader(c: c).kitCard()
                MizanStatRow {
                    MizanStat(title: "المسجّلون", value: "\(c.registered)", symbol: "person.3")
                    MizanStat(title: "المقبولون", value: "\(c.approved)", symbol: "checkmark.seal", tint: KitTheme.success)
                    MizanStat(title: "حضروا", value: "\(c.attended)", symbol: "figure.walk.arrival", tint: KitTheme.info)
                }
                if !c.current {
                    Text("للانتقال إلى هذه المسابقة وإدارتها استعمل الويب.").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                }
            }
            .padding(KitTheme.Space.l).mizanColumn()
        }
        .kitBackdrop()
        .navigationTitle(c.name).navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - التنبيهات

struct AlertsScreen: View {
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var unreadOnly = false
    @State private var confirmAll = false
    @State private var open: MizanNotification?

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                let all = data.notifications?.rows ?? []
                let shown = unreadOnly ? all.filter { !$0.read } : all
                Group {
                    if all.isEmpty {
                        KitEmptyView(symbol: "bell.slash", title: "لا تنبيهات", message: "تصلك هنا رسائل الإدارة وتنبيهات المسابقة.")
                    } else {
                        List {
                            if let e = native.actionError { Section { MizanBanner(message: e) } }
                            Section {
                                Picker("التصفية", selection: $unreadOnly) { Text("الكل").tag(false); Text("غير المقروء (\(native.unread))").tag(true) }
                                    .pickerStyle(.segmented)
                                    .listRowBackground(Color.clear)
                            }
                            Section {
                                if shown.isEmpty { Text("لا تنبيهات غير مقروءة.").foregroundStyle(KitTheme.textSecondary) }
                                ForEach(shown) { n in
                                    Button { KitHaptics.select(); open = n; if !n.read { Task { await native.perform("markNotificationRead", argument: n.id) } } } label: { row(n) }
                                        .buttonStyle(.plain)
                                        .swipeActions(edge: .leading) {
                                            if !n.read {
                                                Button { Task { await native.perform("markNotificationRead", argument: n.id) } } label: { Label("مقروء", systemImage: "envelope.open") }.tint(KitTheme.accent)
                                            }
                                        }
                                }
                            }
                        }
                        .listStyle(.insetGrouped).scrollContentBackground(.hidden)
                        .refreshable { native.pull() }
                    }
                }
                .mizanColumn()
            }
            .navigationTitle("التنبيهات").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { native.pull() } label: { Label("تحديث", systemImage: "arrow.clockwise") }
                        if native.unread > 0 { Button { confirmAll = true } label: { Label("تعليم الكل مقروءًا", systemImage: "envelope.open") } }
                    } label: { Image(systemName: "ellipsis.circle") }.accessibilityLabel("المزيد من الخيارات")
                }
            }
            .confirmationDialog("تعليم كل التنبيهات مقروءة؟", isPresented: $confirmAll, titleVisibility: .visible) {
                Button("تعليم الكل مقروءًا") { Task { await native.perform("markAllNotificationsRead") } }
                Button("إلغاء", role: .cancel) {}
            } message: { Text("لا يغيّر هذا شيئًا غير حالة القراءة.") }
        }
        .sheet(item: $open) { n in AlertSheet(n: n) }
    }

    private func row(_ n: MizanNotification) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Circle().fill(n.read ? Color.clear : KitTheme.accent).frame(width: 9, height: 9).padding(.top, 7).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(n.title).font(.body.weight(n.read ? .regular : .semibold)).foregroundStyle(KitTheme.textPrimary).lineLimit(2)
                    Spacer(minLength: 4)
                    if n.priority != "normal" { KitChip(text: n.priority == "urgent" ? "عاجل" : "مهم", tint: MizanTone.priority(n.priority)) }
                }
                if !n.body.isEmpty { Text(n.body).font(.footnote).foregroundStyle(KitTheme.textSecondary).lineLimit(2) }
                Text([n.sender, MizanText.shortDate(n.createdAt)].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(KitTheme.textSecondary)
            }
        }
        .padding(.vertical, 3).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel((n.read ? "" : "غير مقروء. ") + n.title)
    }
}

struct AlertSheet: View {
    let n: MizanNotification
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                    Text(n.title).font(KitTheme.title())
                    Text([n.sender, MizanText.shortDate(n.createdAt), n.context].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "))
                        .font(.footnote).foregroundStyle(KitTheme.textSecondary)
                    Text(n.body).font(.body).fixedSize(horizontal: false, vertical: true)
                }
                .padding(KitTheme.Space.l).frame(maxWidth: .infinity, alignment: .leading)
            }
            .kitBackdrop()
            .navigationTitle("تنبيه").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - بحث (over what the person already has on screen; nothing leaves the device)

struct SearchScreen: View {
    @ObservedObject var model: ShellModel
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var query = ""
    @State private var person: MizanAdminBoard.Person?

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                let hits = MizanSearch.hits(query, data: data)
                Group {
                    if query.trimmingCharacters(in: .whitespaces).isEmpty {
                        KitEmptyView(symbol: "magnifyingglass", title: "ابحث في بياناتك", message: "المشاركون واللجان والمسابقات والتنبيهات التي يعرضها حسابك.")
                    } else if hits.isEmpty {
                        KitEmptyView(symbol: "magnifyingglass", title: "لا نتائج", message: "جرّب كلمة أخرى.")
                    } else {
                        List(hits) { h in
                            Button { KitHaptics.select(); go(h, data) } label: {
                                MizanRowView(title: h.title, subtitle: h.subtitle, symbol: h.symbol)
                            }.buttonStyle(.plain)
                        }
                        .listStyle(.insetGrouped).scrollContentBackground(.hidden)
                    }
                }
                .mizanColumn()
            }
            .navigationTitle("بحث").navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "ابحث بالاسم أو الرمز أو العنوان")
        }
        .sheet(item: $person) { p in ParticipantSheet(person: p, openWeb: { person = nil; model.open("home") }) }
    }

    private func go(_ h: MizanHit, _ data: MizanData) {
        if h.id.hasPrefix("p:"), let p = data.snapshot?.admin?.participants.first(where: { "p:" + $0.id == h.id }) { person = p; return }
        model.open(h.screen.destination)
    }
}
