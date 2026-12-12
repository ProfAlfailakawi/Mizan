import Foundation

// MARK: - What the wrist makes of a reading (pure rules; the views and the faces only draw them)
//
// One reading in, one model out: how old it is, what the screen says, what the face says, when the Smart Stack should want it,
// and the one haptic it may cause. Foundation only, so the unit tests run these very files.

// MARK: Age

enum MizanWristTrust {
    /// The reading's own number is dimmed for this long after its trust window, then it is not drawn at all.
    static let grace: TimeInterval = 30 * 60

    enum Level: String, Equatable { case fresh, aging, dim, expired }

    /// How long a reading of this kind still says something true. A turn in the queue changes by the minute; a day's appointment or
    /// a day's counts hold for hours.
    static func trust(_ r: MizanWristReading) -> TimeInterval {
        switch r.role {
        case .participant:
            switch r.turn?.phase ?? .idle {
            case .queue, .called: return 20 * 60
            case .scheduled: return 24 * 3600
            case .done: return 12 * 3600
            case .idle: return 6 * 3600
            }
        case .judge: return 20 * 60
        case .operations, .manager: return 3 * 3600
        case .phone: return 12 * 3600
        }
    }

    static func level(_ r: MizanWristReading, readAt: Date, now: Date) -> Level {
        let age = WatchKitFreshness.age(of: readAt, at: now)
        if age <= WatchKitFreshness.freshFor { return .fresh }
        let t = trust(r)
        if age <= t { return .aging }
        return age <= t + grace ? .dim : .expired
    }
}

// MARK: The model

struct MizanWristModel: Equatable {
    enum Kind: Equatable { case waiting, signedOut, stale, openOnPhone, content }

    var kind: Kind
    var reading: MizanWristReading?
    var readAt: Date?
    var zone: TimeZone
    var level: MizanWristTrust.Level

    var role: MizanWristRole { reading?.role ?? .phone }
    /// The number is drawn faint (its trust window has passed).
    var dimmed: Bool { level == .dim }

    static func make(_ snapshot: WatchSnapshot?, now: Date) -> MizanWristModel {
        guard let s = snapshot else { return MizanWristModel(kind: .waiting, reading: nil, readAt: nil, zone: .current, level: .expired) }
        if s.status == .signedOut { return MizanWristModel(kind: .signedOut, reading: nil, readAt: nil, zone: s.timeZone, level: .expired) }
        guard let r = MizanWristWire.reading(from: s), r.role != .phone, r.isComplete else {
            return MizanWristModel(kind: .openOnPhone, reading: nil, readAt: s.readAt, zone: s.timeZone, level: .fresh)
        }
        let level = MizanWristTrust.level(r, readAt: s.readAt, now: now)
        return MizanWristModel(kind: level == .expired ? .stale : .content, reading: r, readAt: s.readAt, zone: s.timeZone, level: level)
    }

    /// The «last update» line, once a reading is no longer brand new.
    func updatedLine(now: Date, text: MizanWatchText) -> String? {
        guard let readAt, level != .fresh, kind == .content || kind == .stale else { return nil }
        return WatchKitFreshness.updatedLine(readAt, now: now, zone: zone, words: text.kit)
    }
}

extension MizanWristReading {
    /// The role's own facts are present (a judge without a committee still has an idle session).
    var isComplete: Bool {
        switch role {
        case .participant: return turn != nil
        case .judge: return session != nil
        case .operations: return operations != nil
        case .manager: return manager != nil
        case .phone: return false
        }
    }
}

extension MizanWristReading.Turn {
    /// What is true at `now`: a slot that passed long ago is no longer «your slot».
    func effective(at now: Date) -> MizanWristReading.Turn {
        guard phase == .scheduled, let end = appointmentEnd, now > end.addingTimeInterval(30 * 60) else { return self }
        var t = self
        t.phase = .idle
        return t
    }
}

// MARK: The face (circular, corner, inline, rectangular and the Smart Stack card draw the same few facts)

struct MizanWristFace: Equatable {
    enum Tone: Equatable { case calm, near, call }

    var symbol: String
    /// The one number or word: «3» · «الآن» · «7/20» · «140/300» · «09:00».
    var big: String
    /// «بعد 3» · «اختبرت 7 من 20» · «140 من 300».
    var line: String
    /// Committee · hall, or the quiet second line.
    var detail: String
    /// A ring from 0 to 1 where the fact has one.
    var progress: Double?
    var tone: Tone
    var dimmed: Bool
    /// A state with no number (waiting, signed out, stale, open on the iPhone).
    var isState: Bool

    static func make(_ m: MizanWristModel, now: Date, text: MizanWatchText) -> MizanWristFace {
        func state(_ symbol: String, _ line: String) -> MizanWristFace {
            MizanWristFace(symbol: symbol, big: "", line: line, detail: "", progress: nil, tone: .calm, dimmed: false, isState: true)
        }
        switch m.kind {
        case .waiting: return state("iphone", text.openPhoneShort)
        case .signedOut: return state("person.crop.circle.badge.exclamationmark", text.signedOut)
        case .stale: return state("clock.arrow.circlepath", text.openPhoneShort)
        case .openOnPhone: return state("iphone", text.openPhoneShort)
        case .content: break
        }
        guard let r = m.reading else { return state("iphone", text.openPhoneShort) }
        let clock = { (d: Date) in WatchKitFreshness.clock(d, zone: m.zone) }
        func place(_ a: String, _ b: String) -> String { [a, b].filter { !$0.isEmpty }.joined(separator: " · ") }
        var f = MizanWristFace(symbol: "scalemass", big: "", line: "", detail: "", progress: nil, tone: .calm, dimmed: m.dimmed, isState: false)
        switch r.role {
        case .participant:
            let t = (r.turn ?? MizanWristReading.Turn()).effective(at: now)
            switch t.phase {
            case .queue:
                let pos = WatchQueuePosition(ahead: t.ahead, startedWith: t.startedWith)
                f.symbol = "person.3.sequence.fill"
                f.big = t.ahead > 0 ? String(t.ahead) : text.nextShort
                f.line = text.ahead(t.ahead)
                f.detail = place(t.committee, t.hall)
                f.progress = pos.fraction
                f.tone = t.ahead <= 2 ? .near : .calm
            case .called:
                f.symbol = "figure.walk"
                f.big = text.nowShort
                f.line = text.goInNow
                f.detail = place(t.committee, t.hall)
                f.progress = 1
                f.tone = .call
            case .scheduled:
                f.symbol = "calendar"
                if let a = t.appointment {
                    f.big = clock(a)
                    f.line = text.appointment(text.kit.when(a, now: now, zone: m.zone))
                    f.tone = a.timeIntervalSince(now) <= 2 * 3600 ? .near : .calm
                } else {
                    f.big = "—"
                    f.line = text.noTurnShort
                }
            case .done:
                f.symbol = "checkmark.circle.fill"
                f.big = "✓"
                f.line = text.tested
            case .idle:
                f.big = "—"
                f.line = text.noTurnShort
            }
        case .judge:
            let s = r.session ?? MizanWristReading.Session()
            f.symbol = "scalemass.fill"
            switch s.phase {
            case .testing, .between:
                f.big = s.total > 0 ? "\(s.done)/\(s.total)" : String(s.done)
                f.line = text.tested(s.done, of: s.total)
                f.detail = text.waitingLine(s.waiting)
                f.progress = s.total > 0 ? min(Double(s.done) / Double(s.total), 1) : nil
            case .paused:
                f.big = "—"
                f.line = text.committeePaused
                f.detail = place(s.committee, s.hall)
            case .idle:
                f.big = "—"
                f.line = text.noSession
            }
        case .operations:
            let o = r.operations ?? MizanWristReading.Operations()
            f.symbol = "chart.bar.fill"
            f.big = o.total > 0 ? "\(o.done)/\(o.total)" : String(o.done)
            f.line = text.testedOf(o.done, o.total)
            f.progress = o.total > 0 ? min(Double(o.done) / Double(o.total), 1) : nil
            if o.frozen { f.detail = text.emergencyPause; f.tone = .call }
            else if o.incidents > 0 { f.detail = text.openIncidents(o.incidents); f.tone = o.critical.isEmpty ? .near : .call }
            else if o.committees.contains(where: \.late) { f.tone = .near }
        case .manager:
            let g = r.manager ?? MizanWristReading.Manager()
            f.symbol = "person.2.fill"
            if g.backlog > 0 {
                f.big = WatchWaiting.shown(g.backlog)
                f.line = text.backlog(g.backlog)
                f.detail = g.status == "live" && g.days > 0 ? text.day(g.day, of: g.days) : text.competitionStatus(g.status)
                f.tone = .near
            } else if g.status == "live", g.days > 0 {
                f.big = "\(g.day)/\(g.days)"
                f.line = text.day(g.day, of: g.days)
                f.progress = min(Double(g.day) / Double(g.days), 1)
                f.detail = text.nothingToReview
            } else {
                f.big = "—"
                f.line = text.competitionStatus(g.status)
                f.detail = text.nothingToReview
            }
        case .phone:
            return state("iphone", text.openPhoneShort)
        }
        return f
    }

    /// What VoiceOver says for a face or the card: the same short lines, and how old the reading is when it is old.
    func spoken(_ m: MizanWristModel, now: Date, text: MizanWatchText) -> String {
        var parts = [text.appName, line, detail]
        if let u = m.updatedLine(now: now, text: text) { parts.append(u) }
        return text.spoken(parts)
    }
}

// MARK: Smart Stack and the face's timeline

enum MizanWristRelevance {
    /// The moments at which what a face says can change: its reading getting old, a slot approaching, a limit passing, midnight.
    static func timelineDates(_ s: WatchSnapshot, from now: Date, limit: Int = 60) -> [Date] {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = s.timeZone
        let midnight = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)) ?? now.addingTimeInterval(24 * 3600)
        var dates: Set<Date> = [midnight]
        if let r = MizanWristWire.reading(from: s), r.role != .phone {
            let t = MizanWristTrust.trust(r)
            for d in [WatchKitFreshness.freshFor, t, t + MizanWristTrust.grace] { dates.insert(s.readAt.addingTimeInterval(d)) }
            if let a = r.turn?.appointment {
                dates.formUnion([-2 * 3600, -3600, -900, 0].map { a.addingTimeInterval($0) })
                if let e = r.turn?.appointmentEnd { dates.insert(e.addingTimeInterval(30 * 60)) }
            }
        }
        let later = dates.filter { $0 > now && $0 <= midnight }.sorted()
        return [now] + later.prefix(max(limit - 1, 0))
    }

    /// How much the Smart Stack should want the card at `date`, from 0 to 1.
    static func weight(_ s: WatchSnapshot, at date: Date) -> Float {
        let m = MizanWristModel.make(s, now: date)
        guard m.kind == .content, let r = m.reading else { return 0 }
        switch r.role {
        case .participant:
            let t = (r.turn ?? MizanWristReading.Turn()).effective(at: date)
            switch t.phase {
            case .called: return 1
            case .queue: return t.ahead <= 2 ? 0.9 : 0.6
            case .scheduled:
                guard let a = t.appointment else { return 0 }
                let lead = a.timeIntervalSince(date)
                if lead < -30 * 60 { return 0 }
                if lead <= 15 * 60 { return 0.9 }
                if lead <= 3600 { return 0.8 }
                if lead <= 2 * 3600 { return 0.6 }
                var cal = Calendar(identifier: .gregorian)
                cal.timeZone = m.zone
                return cal.isDate(a, inSameDayAs: date) ? 0.3 : 0
            case .done, .idle: return 0
            }
        case .judge:
            let sess = r.session ?? MizanWristReading.Session()
            return (sess.phase == .testing || (sess.phase == .between && sess.waiting > 0)) ? 0.5 : 0
        case .operations:
            let o = r.operations ?? MizanWristReading.Operations()
            if o.frozen || !o.critical.isEmpty { return 0.9 }
            return o.committees.contains(where: \.late) ? 0.5 : 0
        case .manager:
            return (r.manager?.backlog ?? 0) > 0 ? 0.4 : 0
        case .phone: return 0
        }
    }

    /// The spans in which the card is worth suggesting.
    static func spans(_ s: WatchSnapshot, from now: Date) -> [DateInterval] {
        guard let r = MizanWristWire.reading(from: s), r.role != .phone else { return [] }
        let end = s.readAt.addingTimeInterval(MizanWristTrust.trust(r) + MizanWristTrust.grace)
        let live = end > now ? [DateInterval(start: now, end: end)] : []
        switch r.role {
        case .participant:
            let t = r.turn ?? MizanWristReading.Turn()
            switch t.phase {
            case .queue, .called: return live
            case .scheduled:
                guard let a = t.appointment else { return [] }
                let stop = (t.appointmentEnd ?? a).addingTimeInterval(30 * 60)
                return stop > now ? [DateInterval(start: max(a.addingTimeInterval(-2 * 3600), now), end: stop)] : []
            case .done, .idle: return []
            }
        case .judge:
            return (r.session?.phase == .testing) ? live : []
        case .operations:
            let o = r.operations ?? MizanWristReading.Operations()
            return (o.frozen || !o.critical.isEmpty) ? live : []
        case .manager:
            return (r.manager?.backlog ?? 0) > 0 ? live : []
        case .phone: return []
        }
    }
}

// MARK: The haptics (three kinds, one tap per event, only at the decisive moment)

struct MizanWristTap: Equatable {
    var kind: WatchHapticKind
    var eventID: String
}

enum MizanWristHaptics {
    /// A reading older than this when it arrives never taps: the moment has passed.
    static let callFreshness: TimeInterval = 120
    static let reminderFreshness: TimeInterval = 300

    private static func dayKey(_ s: WatchSnapshot) -> String { s.dayKey(s.readAt) }

    /// What the arrival of `after` says, given what the watch already had. At most one tap.
    ///  • participant: «تفضّل الآن» is a CALL, the turn getting near («بعد 2» or fewer) is a REMINDER, «تم اختبارك» is silent;
    ///  • operations: an emergency freeze, or a critical incident the watch had not seen, is a CALL;
    ///  • everyone else: nothing (a judge's cues are timed, see `due`).
    static func onArrival(before: WatchSnapshot?, after: WatchSnapshot, now: Date) -> MizanWristTap? {
        guard after.status == .signedIn, let new = MizanWristWire.reading(from: after) else { return nil }
        let age = WatchKitFreshness.age(of: after.readAt, at: now)
        let old = before.flatMap(MizanWristWire.reading(from:))
        // Another person (or role) is signed in on the iPhone now: their first reading is shown, never tapped for a first look.
        let sameEvent = old?.event == new.event && old?.role == new.role
        switch new.role {
        case .participant:
            guard let t = new.turn?.effective(at: now) else { return nil }
            let was = sameEvent ? old?.turn?.effective(at: now) : nil
            if t.phase == .called, was?.phase != .called, age <= callFreshness {
                return MizanWristTap(kind: .call, eventID: "call.\(new.event).\(dayKey(after))")
            }
            let wasNear = was?.phase == .queue && (was?.ahead ?? 99) <= 2
            if t.phase == .queue, t.ahead <= 2, !wasNear, age <= reminderFreshness {
                return MizanWristTap(kind: .reminder, eventID: "near.\(new.event).\(dayKey(after))")
            }
            return nil
        case .operations:
            // A first look at a person's readings (nothing before it) is shown, not tapped.
            guard sameEvent, let o = new.operations, let was = old?.operations, age <= reminderFreshness else { return nil }
            if o.frozen, !was.frozen { return MizanWristTap(kind: .call, eventID: "freeze.\(new.event).\(dayKey(after))") }
            let fresh = Set(o.critical).subtracting(was.critical)
            if !fresh.isEmpty { return MizanWristTap(kind: .call, eventID: "inc.\(new.event).\(MizanWristWire.hash(fresh.sorted().joined(separator: ",")))") }
            return nil
        case .judge, .manager, .phone:
            return nil
        }
    }

    /// The judge's two timed cues (both REMINDER, calm, about the judge's own session; never about a participant):
    /// the running session passed the committee's usual time, and a long run of work could use a short break.
    static func due(_ s: WatchSnapshot, now: Date) -> MizanWristTap? {
        guard s.status == .signedIn, let r = MizanWristWire.reading(from: s), r.role == .judge, let sess = r.session else { return nil }
        // The reading must still be believable: a judge may have finished long ago.
        guard WatchKitFreshness.age(of: s.readAt, at: now) <= MizanWristTrust.trust(r) + MizanWristTrust.grace else { return nil }
        if sess.phase == .testing, let over = sess.overrunAt, let since = sess.since, now >= over, now.timeIntervalSince(over) <= reminderFreshness {
            return MizanWristTap(kind: .reminder, eventID: "over.\(r.event).\(Int(since.timeIntervalSince1970))")
        }
        if sess.phase != .idle, sess.phase != .paused, let brk = sess.breakAt, let run = sess.runSince, now >= brk, now.timeIntervalSince(brk) <= reminderFreshness {
            return MizanWristTap(kind: .reminder, eventID: "break.\(r.event).\(Int(run.timeIntervalSince1970))")
        }
        return nil
    }

    /// The next moment a timed cue could come due after `now` (the watch app wakes itself for it while it is on screen).
    static func nextDue(_ s: WatchSnapshot, after now: Date) -> Date? {
        guard let r = MizanWristWire.reading(from: s), r.role == .judge, let sess = r.session else { return nil }
        let candidates = [sess.phase == .testing ? sess.overrunAt : nil, sess.breakAt].compactMap { $0 }.filter { $0 > now }
        return candidates.min()
    }
}
