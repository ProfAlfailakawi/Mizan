import XCTest

/// What must never reach MIZAN's wrist, scanned over every shipped file of the watch app, its widgets, the shared kit and the iPhone's
/// sender and builder (the scan is `WatchGuard`, one file shared with the kit's own tests).
final class MizanWatchGuardTests: XCTestCase {
    private let apple: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private var roots: [URL] {
        [apple.appendingPathComponent("watch"), apple.appendingPathComponent("WatchKit/Sources"),
         apple.appendingPathComponent("ios/App/App/WatchLink.swift"), apple.appendingPathComponent("ios/App/App/Screens/Logic/MizanWatchBuild.swift")]
    }

    func testTheShippedWatchFilesAreFound() throws {
        let names = try WatchGuard.swiftFiles(under: roots).map(\.lastPathComponent)
        for expected in ["MizanWatchApp.swift", "MizanWatchViews.swift", "MizanWatchWidgets.swift", "MizanWatchText.swift", "WatchKitSnapshot.swift", "WatchLink.swift", "MizanWatchBuild.swift"] {
            XCTAssertTrue(names.contains(expected), "\(expected) is scanned")
        }
    }

    func testNoMoneyGradesSpeechLoudEffectsOrNetworkOnTheWrist() throws {
        XCTAssertEqual(try WatchGuard.violations(under: roots), [])
    }

    func testOnlyTheKitsOneFunctionTapsTheWrist() throws {
        XCTAssertEqual(try WatchGuard.deviceCallSites(under: roots), ["WatchKitHapticPlayer.swift": 1])
    }

    /// The competition's fairness rules: the builder never reads a person, a code, a result, a mark, a question or a notification's text.
    func testTheBuilderAndTheSenderNeverTouchPeopleResultsMarksOrQuestions() throws {
        for file in ["ios/App/App/WatchLink.swift", "ios/App/App/Screens/Logic/MizanWatchBuild.swift"] {
            let code = try WatchGuard.code(of: apple.appendingPathComponent(file)).lowercased()
            // A participant's own name or code is never read: only the committee's (`.committee`), checked below.
            XCTAssertFalse(code.contains("participant?.name") || code.contains("me.name") || code.contains("me.code"), "\(file) reads a person")
            for word in ["queuenumber", "result", "score", "rank", "qualif", "winner", "question", "draw", "certificate", "notification", "token", "cookie", "password", "email", "guardian", "scan"] {
                let hits = code.components(separatedBy: word).count - 1
                XCTAssertEqual(hits, 0, "\(file) mentions «\(word)»")
            }
        }
    }

    func testTheWristNeverNamesAnActionThatChangesAnything() throws {
        let files = try WatchGuard.swiftFiles(under: [apple.appendingPathComponent("watch")])
        for f in files {
            let code = try WatchGuard.code(of: f).lowercased()
            for word in ["checkin", "check-in", "check_in", "next(", "submit", "approve", "sendmessage(\"", "urlsession"] {
                XCTAssertFalse(code.contains(word), "\(f.lastPathComponent) must not contain \(word)")
            }
        }
    }
}
