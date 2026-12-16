import Foundation

// The app builds the widget's reading from what the page published (the widget never sees MizanData).
extension MizanBriefing {
    static func make(from data: MizanData, now: Date = Date()) -> MizanBriefing? {
        guard let s = data.snapshot, !s.account.isEmpty else { return nil }
        let unread = data.notifications?.unread ?? 0
        var b = MizanBriefing(account: s.account, role: s.role, updatedAt: now, headline: s.competition?.name ?? "ميزان", detail: "",
                              primary: unread, primaryLabel: unread == 1 ? "تنبيه جديد" : "تنبيهات جديدة", secondary: 0, secondaryLabel: "", destination: "n.alerts")
        if let me = s.participant {
            b.destination = "journey"
            b.turn = me.status
            if let q = me.queue {
                b.headline = "قبلك \(q.ahead) في الطابور"
                b.detail = ["انتظار تقريبي \(q.waitMinutes) دقيقة", me.committee?.hall ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                b.secondary = q.ahead; b.secondaryLabel = "قبلك"
            } else {
                b.headline = MizanText.participantStatus(me.status)
                b.detail = [me.committee?.hall ?? "", me.arrivalSlot].filter { !$0.isEmpty }.joined(separator: " · ")
            }
        } else if let j = s.judge {
            b.destination = "n.panel"
            b.headline = j.committee?.name ?? "لجنتي"
            b.detail = j.committee?.hall ?? ""
            b.secondary = j.waiting; b.secondaryLabel = "في الطابور"
        } else if let a = s.admin {
            b.destination = s.role == "comp_admin" ? "overview" : "n.competitions"
            b.detail = "\(a.total) مشارك"
            b.secondary = a.counts["in_queue"] ?? 0; b.secondaryLabel = "في الطابور"
        }
        return b
    }
}

// MARK: - The Live Activity's reading (only a real event the page has published)

extension MizanLiveState {
    /// Nil when nothing is happening that deserves a card: a participant not in the queue or the committee, a judge whose
    /// committee is not testing, or a competition that is paused or over.
    static func make(from data: MizanData, now: Date = Date()) -> MizanLiveState? {
        guard let s = data.snapshot, !s.account.isEmpty else { return nil }
        // A paused or finished competition has no turn running, whatever a stale row still says.
        if let c = s.competition, !c.status.isEmpty, c.status != "live" { return nil }
        let english = !s.ar
        if s.role == "comp_admin", s.competition?.status == "live", let a = s.admin {
            let done = ["tested", "certified", "appealed"].reduce(0) { $0 + max(0, a.counts[$1] ?? 0) }
            let attendance = ["checked_in", "in_queue", "in_session", "tested", "certified", "appealed"].reduce(0) { $0 + max(0, a.counts[$1] ?? 0) }
            return MizanLiveState(kind: .manager, english: english, place: "", count: max(0, a.counts["in_queue"] ?? 0),
                                  done: done, expected: nil, asOf: now, total: attendance,
                                  activePanels: a.committees.filter { $0.status == "testing" }.count,
                                  pausedPanels: a.committees.filter { $0.status == "paused" }.count)
        }
        if let me = s.participant {
            switch me.status {
            case "in_queue":
                guard let q = me.queue else { return nil }
                var expected = MizanText.parse(q.expectedAt)
                if expected == nil || expected! <= now { expected = q.waitMinutes > 0 ? now.addingTimeInterval(Double(q.waitMinutes) * 60) : nil }
                return MizanLiveState(kind: .queue, english: english, place: me.committee?.hall ?? "", count: max(0, q.ahead), done: 0, expected: expected, asOf: now, committee: me.committee?.name ?? "")
            case "in_session":
                return MizanLiveState(kind: .session, english: english, place: me.committee?.hall ?? "", count: 0, done: 0, expected: nil, asOf: now, committee: me.committee?.name ?? "")
            default: return nil
            }
        }
        // Same rule as the server: kept between two participants while some are still waiting.
        if let j = s.judge, let c = j.committee, !["paused", "offline"].contains(c.status),
           j.inSession || (c.completed > 0 && j.waiting > 0) {
            // A rough clearing time, only when the committee has an average to go by.
            let estimate: Date? = c.averageMinutes > 0 && j.waiting > 0 ? now.addingTimeInterval(Double(j.waiting * c.averageMinutes) * 60) : nil
            let done = max(0, c.completed), waiting = max(0, j.waiting)
            return MizanLiveState(kind: .panel, english: english, place: c.name, count: waiting, done: done, expected: estimate, asOf: now,
                                  total: done + waiting + (j.inSession ? 1 : 0))
        }
        return nil
    }

    /// The participant's turn is over: the final line for a card that was following it.
    static func finished(from data: MizanData, now: Date = Date()) -> MizanLiveState? {
        guard let s = data.snapshot, !s.account.isEmpty, let me = s.participant, ["tested", "certified", "appealed"].contains(me.status) else { return nil }
        return MizanLiveState(kind: .done, english: !s.ar, place: "", count: 0, done: 0, expected: nil, asOf: now)
    }
}
