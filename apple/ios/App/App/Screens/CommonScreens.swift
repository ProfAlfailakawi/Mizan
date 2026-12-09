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
                    .mizanListStyle().scrollContentBackground(.hidden)
                    .searchable(text: $query, prompt: "ابحث في المسابقات")
                    .refreshable { native.pull() }
                    .mizanColumn()
                }
            }
            .navigationTitle("المسابقات").mizanInlineTitle()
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
                if !c.current { SwitchCompetitionButton(c: c) }
            }
            .padding(KitTheme.Space.l).mizanColumn()
        }
        .kitBackdrop()
        .navigationTitle(c.name).mizanInlineTitle()
    }
}

/// «اجعلها الحالية»: the page's own `selectCompetition` (as its quick search does), for one of the account's competitions.
struct SwitchCompetitionButton: View {
    let c: MizanCompetition
    @ObservedObject private var native = MizanNative.shared
    @State private var busy = false
    @State private var done = false
    var body: some View {
        VStack(spacing: KitTheme.Space.s) {
            if let e = native.actionError { MizanBanner(message: e) }
            if done {
                MizanBanner(message: "صارت «\(c.name)» المسابقة الحالية. الأقسام والبيانات تتبعها الآن.", tone: KitTheme.success, symbol: "checkmark.circle.fill")
            } else {
                Button {
                    busy = true
                    Task { done = await native.perform("selectCompetition", argument: c.id); busy = false }
                } label: {
                    Label(busy ? "جارٍ التبديل…" : "اجعلها المسابقة الحالية", systemImage: "arrow.triangle.swap").font(.headline).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large).disabled(busy)
                Text("يبدّل المسابقة التي تعرضها أقسام الإدارة، كما يفعل البحث السريع في الويب.").font(.footnote).foregroundStyle(KitTheme.textSecondary)
            }
        }
    }
}

// MARK: - التنبيهات

struct AlertsScreen: View {
    @ObservedObject var model: ShellModel
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var filter = "all"
    @State private var query = ""
    @State private var confirmAll = false
    @State private var open: MizanNotification?

    /// Reply and «رسالة جديدة» are written and sent in the page's own window: it opens there, over a page destination.
    private var handoff: String? { MizanScreen.webHandoff(destinations: model.destinations.map(\.id), role: native.role) }
    private func openInPage(_ action: String, _ argument: String? = nil) {
        guard let id = handoff else { return }
        Task { if await native.perform(action, argument: argument) { model.open(id) } }
    }

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                let inbox = data.notifications ?? MizanNotifications()
                let shown = inbox.filtered(filter, query: query)
                Group {
                    if inbox.rows.isEmpty {
                        KitEmptyView(symbol: "bell.slash", title: "لا تنبيهات", message: "تصلك هنا رسائل الإدارة وتنبيهات المسابقة.")
                    } else {
                        List {
                            if let e = native.actionError { Section { MizanBanner(message: e) } }
                            Section {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 8) {
                                        FilterPill(title: "الكل", on: filter == "all") { filter = "all" }
                                        FilterPill(title: "غير المقروء (\(native.unread))", on: filter == "unread") { filter = "unread" }
                                        ForEach(inbox.boxes(), id: \.id) { b in
                                            FilterPill(title: b.unread > 0 ? "\(b.title) (\(b.unread))" : b.title, on: filter == b.id) { filter = b.id }
                                        }
                                    }
                                }
                                .listRowInsets(EdgeInsets(top: 6, leading: 12, bottom: 6, trailing: 12)).listRowBackground(Color.clear)
                            }
                            Section {
                                if shown.isEmpty { Text(query.isEmpty ? "لا تنبيهات هنا." : "لا نتائج مطابقة.").foregroundStyle(KitTheme.textSecondary) }
                                ForEach(shown) { n in
                                    Button { KitHaptics.select(); open = n; if !n.read { Task { await native.perform("markNotificationRead", argument: n.id) } } } label: { row(n) }
                                        .buttonStyle(.plain)
                                        .swipeActions(edge: .leading) {
                                            if !n.read {
                                                Button { Task { await native.perform("markNotificationRead", argument: n.id) } } label: { Label("مقروء", systemImage: "envelope.open") }.tint(KitTheme.accent)
                                            }
                                        }
                                        .swipeActions(edge: .trailing) {
                                            Button { Task { await native.perform("archiveNotification", argument: n.id) } } label: { Label("أرشفة", systemImage: "archivebox") }.tint(KitTheme.textSecondary)
                                        }
                                        .contextMenu {
                                            if !n.read { Button { Task { await native.perform("markNotificationRead", argument: n.id) } } label: { Label("تعليمه مقروءًا", systemImage: "envelope.open") } }
                                            if n.replyable, handoff != nil { Button { openInPage("openNotificationReply", n.id) } label: { Label("رد على المرسل", systemImage: "arrowshape.turn.up.left") } }
                                            Button { Task { await native.perform("archiveNotification", argument: n.id) } } label: { Label("أرشفة", systemImage: "archivebox") }
                                        }
                                }
                            }
                        }
                        .mizanListStyle().scrollContentBackground(.hidden)
                        .searchable(text: $query, prompt: "ابحث في التنبيهات")
                        .refreshable { native.pull() }
                    }
                }
                .mizanColumn()
            }
            .navigationTitle("التنبيهات").mizanInlineTitle()
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { native.pull() } label: { Label("تحديث", systemImage: "arrow.clockwise") }
                        if native.unread > 0 { Button { confirmAll = true } label: { Label("تعليم الكل مقروءًا", systemImage: "envelope.open") } }
                        if native.data?.notifications?.canCompose == true, handoff != nil {
                            Button { openInPage("openNotificationCompose") } label: { Label("رسالة جديدة (في الويب)", systemImage: "square.and.pencil") }
                        }
                    } label: { Image(systemName: "ellipsis.circle") }.accessibilityLabel("المزيد من الخيارات")
                }
            }
            .confirmationDialog("تعليم كل التنبيهات مقروءة؟", isPresented: $confirmAll, titleVisibility: .visible) {
                Button("تعليم الكل مقروءًا") { Task { await native.perform("markAllNotificationsRead") } }
                Button("إلغاء", role: .cancel) {}
            } message: { Text("لا يغيّر هذا شيئًا غير حالة القراءة.") }
        }
        .sheet(item: $open) { n in
            AlertSheet(n: n,
                       reply: n.replyable && handoff != nil ? { open = nil; openInPage("openNotificationReply", n.id) } : nil,
                       archive: { open = nil; Task { await native.perform("archiveNotification", argument: n.id) } })
        }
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
                Text([MizanNotifications.boxes.first { $0.id == n.category }?.title ?? "", n.sender, MizanText.shortDate(n.createdAt), n.context].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(KitTheme.textSecondary)
                if n.replyable { Text("افتحه للرد على المرسل").font(.caption.weight(.semibold)).foregroundStyle(KitTheme.accent) }
            }
        }
        .padding(.vertical, 3).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel((n.read ? "" : "غير مقروء. ") + n.title)
    }
}

struct AlertSheet: View {
    let n: MizanNotification
    var reply: (() -> Void)?
    var archive: (() -> Void)?
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                    HStack(spacing: 6) {
                        if let box = MizanNotifications.boxes.first(where: { $0.id == n.category }) { KitChip(text: box.title, tint: KitTheme.accent) }
                        if n.priority != "normal" { KitChip(text: n.priority == "urgent" ? "عاجل" : "مهم", tint: MizanTone.priority(n.priority)) }
                    }
                    Text(n.title).font(KitTheme.title())
                    Text([n.sender, MizanText.shortDate(n.createdAt), n.context].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "))
                        .font(.footnote).foregroundStyle(KitTheme.textSecondary)
                    Text(n.body).font(.body).fixedSize(horizontal: false, vertical: true).textSelection(.enabled)
                    if let reply {
                        Button(action: reply) { Label("رد على المرسل", systemImage: "arrowshape.turn.up.left").font(.headline).frame(maxWidth: .infinity) }
                            .buttonStyle(.borderedProminent).tint(KitTheme.brand).controlSize(.large).padding(.top, KitTheme.Space.s)
                        Text("يُكتب الرد ويُرسل من نافذة الإشعارات في الويب، والمستلم محدد من الرسالة نفسها.").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    }
                }
                .padding(KitTheme.Space.l).frame(maxWidth: .infinity, alignment: .leading)
            }
            .kitBackdrop()
            .navigationTitle("تنبيه").mizanInlineTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } }
                if let archive { ToolbarItem(placement: .primaryAction) { Button(action: archive) { Label("أرشفة", systemImage: "archivebox") } } }
            }
        }
        .presentationDetents([.medium, .large])
        .mizanSheetSize()
    }
}

// MARK: - بحث (over what the person already has on screen; nothing leaves the device)

struct SearchScreen: View {
    @ObservedObject var model: ShellModel
    var embedded = false
    @ObservedObject private var native = MizanNative.shared
    @State private var query = ""
    @State private var person: MizanAdminBoard.Person?
    @State private var competition: MizanCompetition?

    var body: some View {
        MizanNav(embedded: embedded) {
            MizanBody { data in
                let hits = MizanSearch.hits(query, data: data)
                Group {
                    if query.trimmingCharacters(in: .whitespaces).isEmpty {
                        KitEmptyView(symbol: "magnifyingglass", title: "ابحث في بياناتك", message: "المشاركون واللجان والمسابقات والشهادات والتنبيهات التي يعرضها حسابك.")
                    } else if hits.isEmpty {
                        KitEmptyView(symbol: "magnifyingglass", title: "لا نتائج", message: "جرّب كلمة أخرى.")
                    } else {
                        List(hits) { h in
                            Button { KitHaptics.select(); go(h, data) } label: {
                                MizanRowView(title: h.title, subtitle: h.subtitle, symbol: h.symbol)
                            }.buttonStyle(.plain)
                        }
                        .mizanListStyle().scrollContentBackground(.hidden)
                    }
                }
                .mizanColumn()
            }
            .navigationTitle("بحث").mizanInlineTitle()
            .searchable(text: $query, prompt: "ابحث بالاسم أو الرمز أو العنوان")
        }
        .sheet(item: $person) { p in
            // The manager's roster is the page's own «المشاركون»; the other roles' roster lives on their home page.
            ParticipantSheet(person: p, openWeb: { person = nil; model.open(native.role == "comp_admin" ? MizanScreen.adminParticipants.destination : "home") })
        }
        .sheet(item: $competition) { c in
            NavigationStack {
                CompetitionDetail(c: c)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { competition = nil } } }
            }
            .presentationDetents([.medium, .large])
            .mizanSheetSize()
        }
    }

    private func go(_ h: MizanHit, _ data: MizanData) {
        if h.id.hasPrefix("p:"), let p = data.snapshot?.admin?.participants.first(where: { "p:" + $0.id == h.id }) { person = p; return }
        // A competition: its card, with «اجعلها المسابقة الحالية» when it is not the current one.
        if h.id.hasPrefix("k:"), let c = data.snapshot?.competitions.first(where: { "k:" + $0.id == h.id }) { competition = c; return }
        model.open(h.screen.destination)
    }
}
