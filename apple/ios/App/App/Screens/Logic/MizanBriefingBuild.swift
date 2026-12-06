import Foundation

// The app builds the widget's reading from what the page published (the widget never sees MizanData).
extension MizanBriefing {
    static func make(from data: MizanData, now: Date = Date()) -> MizanBriefing? {
        guard let s = data.snapshot, !s.account.isEmpty else { return nil }
        let unread = data.notifications?.unread ?? 0
        var b = MizanBriefing(account: s.account, role: s.role, name: s.name, updatedAt: now, headline: s.competition?.name ?? "ميزان", detail: "",
                              primary: unread, primaryLabel: unread == 1 ? "تنبيه جديد" : "تنبيهات جديدة", secondary: 0, secondaryLabel: "", destination: "n.alerts")
        if let me = s.participant {
            b.destination = "journey"
            if let q = me.queue {
                b.headline = "قبلك \(q.ahead) في الطابور"
                b.detail = ["انتظار تقريبي \(q.waitMinutes) دقيقة", me.committee?.hall ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                b.secondary = q.ahead; b.secondaryLabel = "قبلك"
            } else {
                b.headline = MizanText.participantStatus(me.status)
                b.detail = [me.code, me.committee?.hall ?? "", me.arrivalSlot].filter { !$0.isEmpty }.joined(separator: " · ")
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
