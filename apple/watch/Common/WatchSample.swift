import Foundation

// MARK: - The gallery's sample, and the debug demo (never real data)

extension MizanWristReading {
    /// One reading per role for the widget gallery and, in debug builds only, for reviewing the screens on a simulator.
    static func sample(_ role: MizanWristRole, now: Date) -> MizanWristReading {
        var r = MizanWristReading(role: role, event: "sample")
        switch role {
        case .participant:
            r.turn = Turn(phase: .queue, ahead: 3, startedWith: 8, expected: now.addingTimeInterval(25 * 60), committee: "لجنة 1", hall: "قاعة 2")
        case .judge:
            r.session = Session(phase: .testing, committee: "لجنة 1", hall: "قاعة 2", done: 7, waiting: 4, total: 12,
                                since: now.addingTimeInterval(-4 * 60), overrunAt: now.addingTimeInterval(6 * 60),
                                runSince: now.addingTimeInterval(-50 * 60), breakAt: now.addingTimeInterval(40 * 60))
        case .operations:
            r.operations = Operations(done: 140, total: 300, frozen: false, incidents: 1, critical: ["sample"],
                                      committees: [Committee(name: "لجنة 3", status: "paused", queue: 6, late: true),
                                                   Committee(name: "لجنة 1", status: "testing", queue: 9, late: false),
                                                   Committee(name: "لجنة 2", status: "ready", queue: 2, late: false)])
        case .manager:
            r.manager = Manager(day: 2, days: 5, status: "live", backlog: 8)
        case .phone:
            break
        }
        return r
    }

    static func sampleSnapshot(_ role: MizanWristRole, now: Date, readAt: Date? = nil) -> WatchSnapshot {
        MizanWristWire.snapshot(sample(role, now: now), readAt: readAt ?? now, sentAt: now, zone: MizanWristReading.kuwait)
    }
}
