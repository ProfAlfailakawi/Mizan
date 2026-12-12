import SwiftUI

// MARK: - The wrist's screens
//
// One scrolling screen per role: the hero first (a number, a count or a word), the little that belongs under it, then how old the
// reading is when it is not brand new, and «افتح على الآيفون». The crown scrolls and nothing else. Always On: nothing moves each
// second; the live count of a judge's session is swapped for a still word.

struct MizanRootView: View {
    @ObservedObject private var inbox = MizanWatchInbox.shared
    @ObservedObject private var router = MizanWatchRouter.shared
    @Environment(\.scenePhase) private var scenePhase
    private let text = MizanWatchText.current

    var body: some View {
        NavigationStack {
            TimelineView(.everyMinute) { context in
                MizanWristScreen(snapshot: inbox.snapshot, now: context.date, text: text, offerSession: router.offerSession)
            }
            .navigationTitle(text.appName)
            .containerBackground(Color.black, for: .navigation)
        }
        .tint(MizanWatchStyle.jade)
        .watchKitTheme(MizanWatchStyle.theme)
        .watchLanguage(text)
        .onAppear { inbox.becameActive() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { inbox.becameActive() }
        }
    }
}

struct MizanWristScreen: View {
    let snapshot: WatchSnapshot?
    let now: Date
    let text: MizanWatchText
    var offerSession = false

    var body: some View {
        let model = MizanWristModel.make(snapshot, now: now)
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                switch model.kind {
                case .waiting:
                    WatchKitStateCard(symbol: "iphone", lines: text.lines(title: text.waiting, detail: text.waitingDetail))
                case .signedOut:
                    WatchKitStateCard(symbol: "person.crop.circle.badge.exclamationmark", lines: text.lines(title: text.signedOut))
                case .stale:
                    WatchKitStateCard(symbol: "clock.arrow.circlepath", lines: text.lines(title: text.stale, detail: text.staleDetail, footnote: model.updatedLine(now: now, text: text)))
                    MizanHandoffButton(route: "alerts", label: text.handoff, activityType: handoffType)
                case .openOnPhone:
                    WatchKitStateCard(symbol: "iphone", lines: text.lines(title: text.openOnPhone, detail: text.openOnPhoneDetail))
                    MizanHandoffButton(route: "alerts", label: text.handoff, activityType: handoffType)
                case .content:
                    if let r = model.reading {
                        content(r, model)
                        if model.dimmed { Text(text.openToRefresh).font(.caption2).foregroundStyle(.secondary) }
                        if let line = model.updatedLine(now: now, text: text) {
                            Text(line).font(.caption2).foregroundStyle(MizanWatchStyle.gold).frame(maxWidth: .infinity, alignment: .leading)
                        }
                        MizanHandoffButton(route: MizanWristWire.route(for: r.role), label: r.role == .judge ? text.openSessionOnPhone : text.handoff,
                                           activityType: handoffType, offerNow: r.role == .judge && offerSession)
                    }
                }
            }
            .padding(.horizontal, 2)
        }
    }

    private var handoffType: String { MizanWristWire.handoffType(bundleID: "com.dralfailakawi.mizan") }

    @ViewBuilder
    private func content(_ r: MizanWristReading, _ m: MizanWristModel) -> some View {
        switch r.role {
        case .participant: ParticipantScreen(turn: (r.turn ?? MizanWristReading.Turn()).effective(at: now), model: m, now: now, text: text)
        case .judge: JudgeScreen(session: r.session ?? MizanWristReading.Session(), model: m, now: now, text: text)
        case .operations: OperationsScreen(ops: r.operations ?? MizanWristReading.Operations(), model: m, text: text)
        case .manager: ManagerScreen(manager: r.manager ?? MizanWristReading.Manager(), model: m, text: text)
        case .phone: EmptyView()
        }
    }
}

// MARK: - Participant: my turn, my slot, «تم اختبارك»

private struct ParticipantScreen: View {
    let turn: MizanWristReading.Turn
    let model: MizanWristModel
    let now: Date
    let text: MizanWatchText
    @Environment(\.isLuminanceReduced) private var dimmed

    private var place: String { [turn.committee, turn.hall].filter { !$0.isEmpty }.joined(separator: " · ") }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            switch turn.phase {
            case .queue:
                let pos = WatchQueuePosition(ahead: turn.ahead, startedWith: turn.startedWith)
                MizanTurnArc(position: pos, center: text.ahead(turn.ahead), dimmed: model.dimmed)
                    .frame(height: 96)
                    .frame(maxWidth: .infinity)
                if !place.isEmpty { Text(place).font(.footnote).lineLimit(2).frame(maxWidth: .infinity, alignment: .center) }
                if let e = turn.expected, !model.dimmed {
                    Text(text.expected(WatchKitFreshness.clock(e, zone: model.zone)))
                        .font(.caption).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .center)
                }
            case .called:
                Text(text.goInNow)
                    .font(.system(.title2, design: .rounded).weight(.bold))
                    .foregroundStyle(MizanWatchStyle.gold)
                    .minimumScaleFactor(0.6)
                    .frame(maxWidth: .infinity, alignment: .center)
                if !place.isEmpty { Text(place).font(.footnote).lineLimit(3).frame(maxWidth: .infinity, alignment: .center) }
            case .scheduled:
                if let a = turn.appointment {
                    Text(text.appointmentShort).font(.caption.weight(.semibold)).foregroundStyle(MizanWatchStyle.jade)
                    Text(verbatim: WatchKitFreshness.clock(a, zone: model.zone))
                        .font(.system(.largeTitle, design: .rounded).weight(.bold).monospacedDigit())
                        .clockDirection()
                    Text(text.kit.when(a, now: now, zone: model.zone)).font(.footnote).foregroundStyle(.secondary)
                }
            case .done:
                Image(systemName: "checkmark.circle.fill").font(.largeTitle).foregroundStyle(MizanWatchStyle.jade)
                Text(text.tested).font(.headline)
            case .idle:
                WatchKitStateCard(symbol: "scalemass", lines: text.lines(title: text.noTurn))
            }
        }
        .opacity(model.dimmed ? 0.45 : 1)
    }
}

/// The queue arc (the kit's `WatchQueuePosition`): the ring fills as the people ahead leave; the centre says «بعد 3» or «أنت التالي».
private struct MizanTurnArc: View {
    let position: WatchQueuePosition
    let center: String
    let dimmed: Bool
    @Environment(\.watchKitTheme) private var theme

    var body: some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.15), lineWidth: 8)
            Circle()
                .trim(from: 0, to: position.fraction)
                .stroke(position.ahead <= 2 ? theme.highlight : theme.accent, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text(center)
                .font(.system(.title2, design: .rounded).weight(.bold))
                .minimumScaleFactor(0.5)
                .lineLimit(2)
                .multilineTextAlignment(.center)
                .padding(12)
        }
        .opacity(dimmed ? 0.7 : 1)
    }
}

// MARK: - Judge: «اختبرت 7 من 20», the running session, nothing about anyone in the room

private struct JudgeScreen: View {
    let session: MizanWristReading.Session
    let model: MizanWristModel
    let now: Date
    let text: MizanWatchText
    @Environment(\.isLuminanceReduced) private var dimmed

    private var place: String { [session.committee, session.hall].filter { !$0.isEmpty }.joined(separator: " · ") }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            switch session.phase {
            case .testing, .between:
                Text(text.tested(session.done, of: session.total))
                    .font(.system(.title3, design: .rounded).weight(.bold))
                    .minimumScaleFactor(0.6)
                    .lineLimit(2)
                if session.total > 0 {
                    ProgressView(value: min(Double(session.done) / Double(session.total), 1)).tint(MizanWatchStyle.jade)
                }
                if session.phase == .testing, let since = session.since {
                    HStack(spacing: 6) {
                        Text(text.sessionNow).font(.caption.weight(.semibold)).foregroundStyle(MizanWatchStyle.jade)
                        Spacer(minLength: 2)
                        if !dimmed, !model.dimmed {
                            Text(timerInterval: since...since.addingTimeInterval(24 * 3600), countsDown: false)
                                .font(.system(.body, design: .rounded).weight(.semibold).monospacedDigit())
                                .clockDirection()
                        }
                    }
                } else {
                    Text(text.between).font(.caption.weight(.semibold)).foregroundStyle(MizanWatchStyle.jade)
                }
                Text(text.waitingLine(session.waiting)).font(.footnote).foregroundStyle(.secondary)
                // Calm and about the judge's own session only: no colour of alarm, no word of status.
                if let note = note { Text(note).font(.caption).foregroundStyle(.secondary) }
            case .paused:
                WatchKitStateCard(symbol: "pause.circle", lines: text.lines(title: text.committeePaused, detail: place.isEmpty ? nil : place))
            case .idle:
                WatchKitStateCard(symbol: "scalemass", lines: text.lines(title: text.noSession))
            }
            if !place.isEmpty, session.phase != .paused { Text(place).font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
        }
        .opacity(model.dimmed ? 0.45 : 1)
    }

    private var note: String? {
        guard !model.dimmed else { return nil }
        if session.phase == .testing, let over = session.overrunAt, now >= over { return text.longer }
        if let brk = session.breakAt, now >= brk { return text.shortBreak }
        return nil
    }
}

// MARK: - Operations manager: «140 من 300» and one line per committee

private struct OperationsScreen: View {
    let ops: MizanWristReading.Operations
    let model: MizanWristModel
    let text: MizanWatchText
    /// The wrist shows the first few; the rest are counted.
    private let shown = 8

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if ops.total > 0 {
                WatchGroupProgressView(progress: WatchGroupProgress(done: ops.done, total: ops.total), words: text.kit)
            } else {
                Text(verbatim: String(ops.done)).font(.system(.title2, design: .rounded).weight(.bold))
            }
            if ops.frozen {
                Label(text.emergencyPause, systemImage: "exclamationmark.triangle.fill").font(.caption.weight(.semibold)).foregroundStyle(MizanWatchStyle.theme.late)
            } else if ops.incidents > 0 {
                Label(text.openIncidents(ops.incidents), systemImage: "exclamationmark.circle.fill").font(.caption.weight(.semibold))
                    .foregroundStyle(ops.critical.isEmpty ? MizanWatchStyle.theme.near : MizanWatchStyle.theme.late)
            }
            Text(text.committees).font(.caption2.weight(.semibold)).foregroundStyle(.secondary).padding(.top, 2)
            if ops.committees.isEmpty {
                Text(text.noCommittees).font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(Array(ops.committees.prefix(shown).enumerated()), id: \.offset) { _, c in
                CommitteeRow(committee: c, text: text)
            }
            let more = max(ops.committees.count - shown, 0) + ops.moreCommittees
            if more > 0 { Text(text.kit.phoneOnly(more)).font(.caption2).foregroundStyle(.secondary) }
        }
        .opacity(model.dimmed ? 0.45 : 1)
    }
}

private struct CommitteeRow: View {
    let committee: MizanWristReading.Committee
    let text: MizanWatchText

    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            Circle().fill(committee.late ? MizanWatchStyle.theme.late : MizanWatchStyle.jade.opacity(0.7)).frame(width: 8, height: 8).padding(.top, 5)
            VStack(alignment: .leading, spacing: 0) {
                Text(committee.name).font(.footnote.weight(.semibold)).lineLimit(1)
                Text([text.committeeStatus(committee.status), text.queueLine(committee.queue)].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.caption2)
                    .foregroundStyle(committee.late ? MizanWatchStyle.theme.late : Color.secondary)
                    .lineLimit(2)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Competition or organisation manager: the day, the stage, what waits for review

private struct ManagerScreen: View {
    let manager: MizanWristReading.Manager
    let model: MizanWristModel
    let text: MizanWatchText

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if manager.backlog > 0 {
                WatchCountBadge(count: manager.backlog)
                Text(text.backlog(manager.backlog)).font(.footnote.weight(.semibold))
            } else {
                Text(text.nothingToReview).font(.headline)
            }
            if manager.days > 0, manager.status == "live" {
                Text(text.day(manager.day, of: manager.days)).font(.footnote.weight(.semibold))
                ProgressView(value: min(Double(manager.day) / Double(manager.days), 1)).tint(MizanWatchStyle.jade)
            }
            let status = text.competitionStatus(manager.status)
            if !status.isEmpty { Text(status).font(.caption).foregroundStyle(MizanWatchStyle.jade) }
        }
        .opacity(model.dimmed ? 0.45 : 1)
    }
}

// MARK: - «افتح على الآيفون»

/// One tap marks the route as the watch's current activity, so the iPhone offers it (Handoff). The kit's `WatchOpenOnPhone` does the same;
/// this one takes its own label (a judge's reads «افتح الجلسة على الآيفون») and can offer the route at once when the Action button asked.
struct MizanHandoffButton: View {
    let route: String
    let label: String
    let activityType: String
    var offerNow = false
    @State private var active = false

    var body: some View {
        Button {
            offer()
        } label: {
            Label(label, systemImage: "iphone")
        }
        .userActivity(activityType, isActive: active) { activity in
            activity.isEligibleForHandoff = true
            activity.userInfo = [MizanWristWire.routeKey: WatchHandoff.route(route) ?? ""]
            activity.title = label
        }
        .onAppear { if offerNow { offer() } }
        .onChange(of: offerNow) { _, now in if now { offer() } }
    }

    private func offer() {
        active = true
        // Offered for a moment, then withdrawn, so the next tap offers it again.
        Task { try? await Task.sleep(nanoseconds: 30_000_000_000); active = false }
    }
}
