import Foundation

// MARK: - The iPhone's reading for the wrist (built from what the page already published; nothing new is asked of the server)
//
// Only counts, states, times and the committee's own name and hall. This file never reads a participant's name, access code,
// queue number, question, mark or result, a judge's queue, a published or sealed result, a certificate, or any text of a notification:
// the guard test (WatchGuardTests) scans it for those fields. Foundation only, so the unit tests run it.

/// What the iPhone remembers between readings so a number can be honest about time: how many were ahead when the person joined
/// the queue, when the running session was first seen, and since when the judge has been working without a gap.
struct MizanWristTracker: Codable, Equatable {
    var event = ""
    var queueStart = 0
    var sessionKey = ""
    var sessionSince: Date?
    var runSince: Date?
    var lastBusy: Date?
}

extension MizanWristReading {
    /// The committee's usual time is stretched by this much (and at least `overrunFloor`) before a judge is told it has passed.
    /// The same rule as the Live Activity's server cue.
    static let overrunFactor = 1.5
    static let overrunFloor: TimeInterval = 6 * 60
    /// A break is suggested after this long without a gap of `runGap`.
    static let breakAfter: TimeInterval = 90 * 60
    static let runGap: TimeInterval = 30 * 60
    /// At most this many committees reach the wrist; the rest are counted as «on the iPhone only».
    static let committeeCap = 40

    /// Nil when nobody is signed in. Other roles get `.phone`: the plain «open on the iPhone» state.
    static func make(from data: MizanData, now: Date, tracker: inout MizanWristTracker, zone: TimeZone = kuwait) -> MizanWristReading? {
        guard let s = data.snapshot, !s.account.isEmpty else { return nil }
        let event = MizanWristWire.hash(s.account + "|" + (s.competition?.id ?? ""))
        if tracker.event != event { tracker = MizanWristTracker(event: event) }
        var r = MizanWristReading(role: MizanWristRole.of(s.role), event: event)
        // A paused or finished competition has no turn running (the Live Activity's rule).
        let live = s.competition.map { $0.status.isEmpty || $0.status == "live" } ?? true
        switch r.role {
        case .participant:
            r.turn = turn(s, live: live, now: now, tracker: &tracker, zone: zone)
        case .judge:
            r.session = session(s, now: now, tracker: &tracker)
        case .operations:
            r.operations = operations(s)
        case .manager:
            r.manager = manager(s)
        case .phone:
            break
        }
        return r
    }

    private static func clip(_ text: String, _ n: Int) -> String {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.count > n ? String(t.prefix(n - 1)) + "…" : t
    }

    // MARK: Participant

    private static func turn(_ s: MizanSnapshot, live: Bool, now: Date, tracker: inout MizanWristTracker, zone: TimeZone) -> Turn? {
        guard let me = s.participant else { return Turn() }
        var t = Turn()
        t.committee = clip(me.committee?.name ?? "", 40)
        t.hall = clip(me.committee?.hall ?? "", 24)
        if me.status != "in_queue" { tracker.queueStart = 0 }
        switch me.status {
        case "in_queue" where live:
            guard let q = me.queue else { return Turn() }
            t.phase = .queue
            t.ahead = max(0, q.ahead)
            tracker.queueStart = max(tracker.queueStart, t.ahead)
            t.startedWith = max(tracker.queueStart, t.ahead, 1)
            var expected = MizanText.parse(q.expectedAt)
            if expected == nil || expected! <= now { expected = q.waitMinutes > 0 ? now.addingTimeInterval(Double(q.waitMinutes) * 60) : nil }
            t.expected = expected
        case "in_session" where live:
            t.phase = .called
        case "tested", "certified", "appealed":
            // Only «تم اختبارك»: what comes after the test is for the phone, and only once it is officially published.
            t = Turn()
            t.phase = .done
        case "approved", "checked_in", "scheduled":
            if let slot = appointment(s, arrival: me.arrivalSlot, zone: zone) {
                t.phase = .scheduled
                t.appointment = slot.start
                t.appointmentEnd = slot.end
                t.committee = ""
                t.hall = ""
            }
        default:
            break
        }
        return t
    }

    /// The arrival slot («08:00–08:20») on the competition's first day, which is the day the web's scheduler counts it from.
    /// A competition that is already running over several days gives no answer: the slot's own day is not in the reading.
    static func appointment(_ s: MizanSnapshot, arrival: String, zone: TimeZone) -> (start: Date, end: Date)? {
        guard let c = s.competition, c.start.count >= 10 else { return nil }
        if c.status == "live", c.days > 1 { return nil }
        let parts = arrival.split(whereSeparator: { "–—-".contains($0) }).map { $0.trimmingCharacters(in: .whitespaces) }
        guard let first = parts.first, let from = clock(first) else { return nil }
        let day = String(c.start.prefix(10)).split(separator: "-").compactMap { Int($0) }
        guard day.count == 3 else { return nil }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zone
        func at(_ hm: (Int, Int)) -> Date? { cal.date(from: DateComponents(timeZone: zone, year: day[0], month: day[1], day: day[2], hour: hm.0, minute: hm.1)) }
        guard let start = at(from) else { return nil }
        var end = parts.count > 1 ? clock(parts[1]).flatMap(at) : nil
        if let e = end, e <= start { end = e.addingTimeInterval(24 * 3600) }
        return (start, end ?? start.addingTimeInterval(20 * 60))
    }

    private static func clock(_ text: String) -> (Int, Int)? {
        let p = text.split(separator: ":").compactMap { Int($0.filter(\.isNumber)) }
        guard p.count == 2, (0..<24).contains(p[0]), (0..<60).contains(p[1]) else { return nil }
        return (p[0], p[1])
    }

    // MARK: Judge (counts about the judge's own committee: never a participant, a queue code or a mark)

    private static func session(_ s: MizanSnapshot, now: Date, tracker: inout MizanWristTracker) -> Session? {
        var x = Session()
        guard let j = s.judge, let c = j.committee else { tracker.sessionSince = nil; tracker.sessionKey = ""; tracker.runSince = nil; return x }
        x.committee = clip(c.name, 40)
        x.hall = clip(c.hall, 24)
        x.done = max(0, c.completed)
        x.waiting = max(0, j.waiting)
        x.total = x.done + x.waiting + (j.inSession ? 1 : 0)
        let paused = ["paused", "offline"].contains(c.status)
        x.phase = paused ? .paused : (j.inSession ? .testing : (x.waiting > 0 || x.done > 0 ? .between : .idle))
        // The running session began when it was first seen with this many finished.
        let key = "\(c.name)#\(x.done)"
        if j.inSession && !paused {
            if tracker.sessionKey != key || tracker.sessionSince == nil { tracker.sessionKey = key; tracker.sessionSince = now }
            x.since = tracker.sessionSince
            if let since = x.since, c.averageMinutes > 0 {
                x.overrunAt = since.addingTimeInterval(max(overrunFloor, Double(c.averageMinutes) * 60 * overrunFactor))
            }
        } else {
            tracker.sessionSince = nil
            tracker.sessionKey = ""
        }
        // A run of work: no gap of `runGap` between two readings that show a session or people waiting.
        let busy = !paused && (j.inSession || x.waiting > 0)
        if busy {
            if let last = tracker.lastBusy, now.timeIntervalSince(last) <= runGap, tracker.runSince != nil { /* the same run */ } else { tracker.runSince = now }
            tracker.lastBusy = now
        } else if let last = tracker.lastBusy, now.timeIntervalSince(last) > runGap {
            tracker.runSince = nil
        }
        if busy, let run = tracker.runSince { x.runSince = run; x.breakAt = run.addingTimeInterval(breakAfter) }
        return x
    }

    // MARK: Operations manager

    private static func operations(_ s: MizanSnapshot) -> Operations? {
        guard let a = s.admin else { return Operations() }
        var o = Operations()
        let finished = ["tested", "certified", "appealed"].reduce(0) { $0 + (a.counts[$1] ?? 0) }
        let expected = ["approved", "checked_in", "in_queue", "in_session", "tested", "certified", "appealed"].reduce(0) { $0 + (a.counts[$1] ?? 0) }
        o.done = finished
        o.total = expected
        o.frozen = s.competition?.status == "paused"
        let incidents = a.attention.filter { $0.kind == "incident" }
        o.incidents = incidents.reduce(0) { $0 + max(1, $1.count) }
        o.critical = incidents.filter { $0.tone == "critical" }.map { MizanWristWire.hash($0.id) }
        // The ones that need someone first: waiting with nobody testing, then the longest queues.
        let rows = a.committees.map { c -> Committee in
            let stopped = ["paused", "offline"].contains(c.status)
            return Committee(name: clip(c.name, 40), status: ["ready", "testing", "paused", "offline"].contains(c.status) ? c.status : "", queue: max(0, c.queue), late: stopped && c.queue > 0)
        }
        let sorted = rows.enumerated().sorted { l, r in
            if l.element.late != r.element.late { return l.element.late }
            if l.element.queue != r.element.queue { return l.element.queue > r.element.queue }
            return l.offset < r.offset
        }.map(\.element)
        o.committees = Array(sorted.prefix(committeeCap))
        o.moreCommittees = max(0, sorted.count - committeeCap)
        return o
    }

    // MARK: Competition or organisation manager

    private static func manager(_ s: MizanSnapshot) -> Manager? {
        guard let a = s.admin, let c = s.competition else { return Manager() }
        var m = Manager()
        m.day = max(0, c.day)
        m.days = max(0, c.days)
        m.backlog = (a.counts["submitted"] ?? 0) + (a.counts["under_review"] ?? 0)
        // Nothing about the outcome of the judging reaches the wrist: any stage the wrist has no word for reads «judging complete».
        let known = ["draft", "configured", "registration_open", "registration_closed", "live", "paused", "judging_complete", "completed", "archived"]
        m.status = known.contains(c.status) ? c.status : "judging_complete"
        return m
    }
}
