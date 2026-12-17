import SwiftUI
import XCTest
import ImageIO
import UniformTypeIdentifiers
@testable import MizanLogic

final class MizanGlanceTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private func data(_ json: String) -> MizanData { MizanData.decode(json)! }
    private func page(_ role: String, _ extra: String, status: String = "live") -> MizanData {
        data(#"{"snapshot":{"v":1,"role":"\#(role)","account":"u1","name":"سالم المطيري","ar":true,"competition":{"id":"c1","name":"مسابقة القرآن","status":"\#(status)","start":"2027-01-12","venue":"المسجد الكبير","day":2,"days":4},\#(extra)}}"#)
    }

    /// The server's JSON (server/widget-reading.ts) decodes into the widget's reading.
    func testServerShape() throws {
        let json = #"{"english":false,"role":"participant","phase":"queue","competition":"مسابقة","ahead":3,"expectedAt":1800000300,"committee":"اللجنة الثانية","hall":"أ","day":2,"days":4,"startDate":"2027-01-12"}"#
        let g = try JSONDecoder().decode(MizanGlance.self, from: Data(json.utf8))
        XCTAssertEqual(g.ahead, 3); XCTAssertEqual(MizanGlanceWords.headline(g), "دورك بعد 3")
        XCTAssertEqual(MizanGlanceWords.support(g), "المتوقع قرابة 11:05 ص")
    }

    func testTheReadingCarriesNoNameNumberScoreOrRank() throws {
        let me = page("participant", #""participant":{"id":"p1","code":"MZ-777","name":"سالم المطيري","status":"in_queue","arrivalSlot":"","committee":{"code":"B","name":"اللجنة الثانية","hall":"القاعة أ","status":"testing"},"queue":{"number":41,"ticket":41,"size":9,"ahead":3,"waitMinutes":20,"expectedAt":""},"result":{"score":93.5,"status":"published","category":"x","sealed":true,"rank":2}}"#)
        let g = try XCTUnwrap(MizanGlance.make(from: me, now: now))
        XCTAssertEqual(g.phase, "queue"); XCTAssertEqual(g.ahead, 3)
        let text = String(data: try JSONEncoder().encode(g), encoding: .utf8)!
        for banned in ["سالم", "MZ-777", "93.5", "41", "rank", "score"] { XCTAssertFalse(text.contains(banned), banned) }
    }

    func testRolesAndPhases() {
        let judge = MizanGlance.make(from: page("judge", #""judge":{"committee":{"code":"B","name":"اللجنة الثانية","hall":"أ","status":"testing","completed":7,"averageMinutes":8},"queue":[],"waiting":12,"inSession":true}"#), now: now)!
        XCTAssertEqual(MizanGlanceWords.headline(judge), "اختبرت 7 من 20")
        let manager = MizanGlance.make(from: page("comp_admin", #""admin":{"total":30,"counts":{"in_queue":5,"tested":8},"committees":[{"status":"testing"},{"status":"testing"},{"status":"paused"}]}"#), now: now)!
        XCTAssertEqual(manager.phase, "manager"); XCTAssertEqual(manager.panels, 2); XCTAssertEqual(manager.paused, 1)
        let approved = MizanGlance.make(from: page("participant", #""participant":{"id":"p1","status":"approved","arrivalSlot":""}"#, status: "registration_open"), now: now)!
        XCTAssertEqual(approved.phase, "idle"); XCTAssertEqual(approved.status, "مقبول"); XCTAssertEqual(MizanGlanceWords.dayLine(approved), "تبدأ 12 يناير")
        let refused = MizanGlance.make(from: page("participant", #""participant":{"id":"p1","status":"rejected"}"#), now: now)!
        XCTAssertNil(refused.status)
        XCTAssertNil(MizanGlance.make(from: data(#"{"snapshot":{"role":"participant","account":""}}"#)))
    }

    func testAgeTenThenThirtyMinutesDuringATurnAndADayOutside() {
        var g = MizanGlance(english: false, role: "participant", phase: "queue", competition: "x", ahead: 2)
        XCTAssertEqual(g.age(checkedAt: now, now: now.addingTimeInterval(9 * 60)), .fresh)
        XCTAssertEqual(g.age(checkedAt: now, now: now.addingTimeInterval(11 * 60)), .old)
        XCTAssertEqual(g.age(checkedAt: now, now: now.addingTimeInterval(31 * 60)), .expired)
        g.phase = "idle"
        XCTAssertEqual(g.age(checkedAt: now, now: now.addingTimeInterval(23 * 3600)), .fresh)
        XCTAssertNil(MizanGlanceState.of(g, checkedAt: now, now: now.addingTimeInterval(49 * 3600)).current)
    }

    func testTheOldSavedReadingStillShows() {
        var b = MizanBriefing(account: "u1", role: "participant", updatedAt: now, headline: "دورك بعد 2", detail: "مسابقة", primary: 2, primaryLabel: "قبلك",
                              secondary: 0, secondaryLabel: "", destination: "journey", turn: "in_queue")
        XCTAssertEqual(MizanGlanceWords.headline(.from(b)), "دورك بعد 2")
        b.role = "judge"; b.turn = nil; b.headline = "اختبرت 3"
        XCTAssertEqual(MizanGlanceWords.headline(.from(b)), "اختبرت 3")
    }

    func testTheChosenCompetitionFallsBackToAutomatic() {
        let list = [MizanCompetitionCard(id: "a", name: "أ", status: "completed", venue: "", startDate: "", day: 0, days: 0, current: true),
                    MizanCompetitionCard(id: "b", name: "ب", status: "live", venue: "", startDate: "", day: 1, days: 2, current: false)]
        XCTAssertEqual(MizanCompetitionCard.pick(nil, from: list).card?.id, "b")
        XCTAssertEqual(MizanCompetitionCard.pick("a", from: list).card?.id, "a")
        XCTAssertTrue(MizanCompetitionCard.pick("gone", from: list).lost)
        XCTAssertNil(MizanCompetitionCard.pick(nil, from: []).card)
    }

    /// PNGs only when GLANCE_GALLERY_DIR names a folder; never committed.
    @MainActor func testGallery() throws {
        guard let dir = ProcessInfo.processInfo.environment["GLANCE_GALLERY_DIR"] else { throw XCTSkip("GLANCE_GALLERY_DIR") }
        let now = self.now
        for en in [false, true] {
            let queue = MizanGlance(english: en, role: "participant", phase: "queue", competition: en ? "National Quran Competition" : "مسابقة الكويت الكبرى للقرآن الكريم",
                                    ahead: 3, expectedAt: 1_800_001_500, committee: en ? "Committee 2" : "اللجنة الثانية", hall: en ? "Grand hall" : "القاعة الكبرى", day: 2, days: 4)
            var long = queue; long.ahead = 128; long.competition += en ? " for young reciters of the Gulf states" : " لناشئة دول مجلس التعاون الخليجي"; long.committee = en ? "Committee for the complete memorisers" : "لجنة خاتمي القرآن الكريم كاملاً"; long.hall = en ? "The second-floor conference hall, east wing" : "قاعة المؤتمرات بالدور الثاني الجناح الشرقي"
            var session = queue; session.phase = "session"
            var idle = queue; idle.phase = "idle"; idle.ahead = nil; idle.expectedAt = nil; idle.status = en ? "Accepted" : "مقبول"; idle.day = nil; idle.startDate = "2027-01-12"
            var judge = queue; judge.role = "judge"; judge.phase = "panel"; judge.done = 7; judge.total = 20; judge.waiting = 12; judge.ahead = nil
            var manager = queue; manager.role = "comp_admin"; manager.phase = "manager"; manager.panels = 4; manager.paused = 1; manager.waiting = 36; manager.ahead = nil; manager.committee = nil
            func state(_ g: MizanGlance, _ age: GlanceAge = .fresh) -> MizanGlanceState { .reading(g, age: age, checkedAt: now) }
            let states: [(String, MizanGlanceState)] = [("normal", state(queue)), ("crowded", state(long)), ("session", state(session)), ("idle", state(idle)),
                                                        ("judge", state(judge)), ("manager", state(manager)), ("old", state(queue, .old)), ("expired", state(queue, .expired)), ("empty", .empty)]
            for (mode, scheme, plain) in [("light", ColorScheme.light, false), ("dark", .dark, false), ("tinted", .dark, true)] {
                func tile<V: View>(_ v: V, _ w: CGFloat, _ h: CGFloat) -> some View {
                    v.padding(14).frame(width: w, height: h)
                        .background { if plain { Color(white: 0.2) } else { LinearGradient(colors: MizanInk.of(scheme, plain: false).ground, startPoint: .top, endPoint: .bottom) } }
                        .clipShape(RoundedRectangle(cornerRadius: 22))
                }
                let sheet = VStack(alignment: .leading, spacing: 12) {
                    ForEach(states, id: \.0) { _, s in
                        HStack(alignment: .top, spacing: 12) {
                            tile(MizanNowFace(state: s, plain: plain), 158, 158)
                            tile(MizanNowFace(state: s, wide: true, plain: plain), 338, 158)
                            tile(MizanAppointmentFace(state: s, size: .small, plain: plain), 158, 158)
                            tile(MizanAppointmentFace(state: s, size: .medium, plain: plain), 338, 158)
                            tile(MizanAppointmentFace(state: s, size: .large, plain: plain), 338, 354)
                            tile(MizanCarFace(state: s, plain: plain), 158, 158)
                        }
                    }
                    let card = MizanCompetitionCard(id: "a", name: queue.competition, status: "live", venue: queue.hall!, startDate: "2027-01-12", day: 2, days: 4, current: true)
                    HStack(spacing: 12) {
                        tile(MizanCompetitionFace(card: card, english: en, plain: plain), 158, 158)
                        tile(MizanCompetitionFace(card: card, english: en, lost: true, age: .old, checkedAt: now, wide: true, plain: plain), 338, 158)
                        tile(MizanCompetitionFace(english: en, plain: plain), 158, 158)
                    }
                }.padding(16).background(Color(white: scheme == .dark ? 0.05 : 0.75))
                    .environment(\.colorScheme, scheme).environment(\.locale, Locale(identifier: en ? "en" : "ar"))
                let r = ImageRenderer(content: sheet); r.scale = 1
                let image = try XCTUnwrap(r.cgImage)
                let url = URL(fileURLWithPath: dir).appendingPathComponent("mizan-\(en ? "en" : "ar")-\(mode).png")
                let d = try XCTUnwrap(CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)); CGImageDestinationAddImage(d, image, nil); CGImageDestinationFinalize(d)
            }
        }
    }
}
