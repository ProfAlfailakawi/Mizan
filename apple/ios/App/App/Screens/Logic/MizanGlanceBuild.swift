import Foundation

// The app's own reading for the widgets, from what the page published. Mirrors `readingFor` in server/widget-reading.ts.
extension MizanGlance {
    static func make(from data: MizanData, now: Date = Date()) -> MizanGlance? {
        guard let s = data.snapshot, !s.account.isEmpty else { return nil }
        let english = !s.ar
        let c = s.competition
        var g = MizanGlance(english: english, role: s.role, phase: "overview", competition: String((c?.name ?? "").prefix(80)))
        if let c {
            if c.status == "live", c.day > 0, c.days > 0 { g.day = c.day; g.days = c.days }
            if c.start.count >= 10 { g.startDate = String(c.start.prefix(10)) }
        }
        let running = c.map { $0.status.isEmpty || $0.status == "live" } ?? true
        func place(_ hall: String) -> String? { let h = hall.isEmpty ? (c?.venue ?? "") : hall; return h.isEmpty ? nil : String(h.prefix(60)) }
        if s.role == "participant" {
            guard let me = s.participant else { return nil }
            g.phase = "idle"
            g.committee = me.committee.map { String($0.name.prefix(60)) }.flatMap { $0.isEmpty ? nil : $0 }
            g.hall = place(me.committee?.hall ?? "")
            g.slot = me.arrivalSlot.isEmpty ? nil : String(me.arrivalSlot.prefix(40))
            if running, me.status == "in_queue", let q = me.queue {
                g.phase = "queue"; g.ahead = max(0, q.ahead)
                // To the next five minutes, as the server does, so the same turn reads the same.
                if let at = MizanText.parse(q.expectedAt), at > now { g.expectedAt = Int((at.timeIntervalSince1970 / 300).rounded(.up) * 300) }
            } else if running, me.status == "in_session" {
                g.phase = "session"
            } else if ["tested", "certified", "appealed"].contains(me.status) {
                g.phase = "done"
            } else {
                g.status = MizanGlanceStatus.word(me.status, english: english)
            }
        } else if let j = s.judge {
            guard let com = j.committee else { g.status = english ? "No committee yet" : "لم تُسند لجنة بعد"; return g }
            g.phase = running ? "panel" : "overview"
            g.committee = com.name.isEmpty ? nil : String(com.name.prefix(60))
            g.hall = place(com.hall)
            g.done = max(0, com.completed); g.waiting = max(0, j.waiting)
            g.total = max(0, com.completed) + max(0, j.waiting) + (j.inSession ? 1 : 0)
        } else if let a = s.admin {
            g.hall = place("")
            if s.role == "comp_admin", c?.status == "live" {
                g.phase = "manager"
                g.panels = a.committees.filter { $0.status == "testing" }.count
                g.paused = a.committees.filter { $0.status == "paused" }.count
                g.waiting = max(0, a.counts["in_queue"] ?? 0)
                g.done = ["tested", "certified", "appealed"].reduce(0) { $0 + max(0, a.counts[$1] ?? 0) }
                g.total = ["checked_in", "in_queue", "in_session", "tested", "certified", "appealed"].reduce(0) { $0 + max(0, a.counts[$1] ?? 0) }
            }
        }
        if g.phase == "overview", g.status == nil { g.status = (c?.status == "live") ? (english ? "Running" : "جارية") : nil }
        return g
    }
}

extension MizanCompetitionCard {
    static func list(from data: MizanData) -> [MizanCompetitionCard] {
        (data.snapshot?.competitions ?? []).prefix(20).map {
            MizanCompetitionCard(id: $0.id, name: String($0.name.prefix(80)), status: $0.status, venue: String($0.venue.prefix(60)),
                                 startDate: String($0.start.prefix(10)), day: $0.day, days: $0.days, current: $0.current)
        }.filter { !$0.id.isEmpty && !$0.name.isEmpty }
    }
}
