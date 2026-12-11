// swift-tools-version:5.9
// Unit tests for the native screens' logic (decoding, cache, widget reading, links, search, privacy of the reading).
// The sources are symlinks to the app's own files, so the tests run the code that ships.
// Run: cd apple/NativeTests && swift test
import PackageDescription

let package = Package(
    name: "NativeCore",
    platforms: [.macOS(.v13), .iOS(.v16)],
    targets: [
        .target(name: "NativeKit", path: "Sources/NativeKit"),
        .target(name: "MizanLogic", dependencies: ["NativeKit"], path: "Sources/MizanLogic"),
        .testTarget(name: "NativeCoreTests", dependencies: ["NativeKit", "MizanLogic"], path: "Tests/NativeCoreTests", exclude: ["live-activity-states.json"]),
    ]
)
