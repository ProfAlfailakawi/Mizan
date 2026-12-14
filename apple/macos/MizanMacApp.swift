import AppKit
import SwiftUI

// MARK: - ميزان for macOS
//
// One window: a sidebar of the signed-in account's real sections, native SwiftUI screens (shared with the iPhone and
// iPad app) where a role has them, and the site itself — in the same window — for everything else. See README.md.

final class MacAppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        Task { @MainActor in ShellModel.shared.applyAppearance() }
    }

    /// One window is the whole app: closing it quits, so no page (and no recording or playback in it) lives on unseen.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main
struct MizanMacApp: App {
    @NSApplicationDelegateAdaptor(MacAppDelegate.self) private var delegate
    @StateObject private var model = ShellModel.shared
    @StateObject private var menuStatus = MacMenuStatus.shared
    @State private var showsMenuBarStatus = UserDefaults.standard.object(forKey: MacMenuStatus.key) as? Bool ?? true

    var body: some Scene {
        // A single `Window`, not a `WindowGroup`: there is one page and one session, so ⌘N has nothing to open
        // (it used to open a second window and leave the first one blank). The system restores its frame.
        Window("ميزان", id: "main") {
            MacRoot(model: model, web: model.bridge)
        }
        .defaultSize(width: 1280, height: 840)
        .windowResizability(.contentMinSize)
        .windowToolbarStyle(.unified)
        .commands { MacCommands(model: model, web: model.bridge) }

        Settings {
            MacSettingsView(model: model, web: model.bridge, showsMenuBarStatus: $showsMenuBarStatus)
        }

        // The account's live status in the menu bar (turn, committee, queue, alerts) while the app runs.
        MenuBarExtra(isInserted: $showsMenuBarStatus) {
            MacMenuBarPanel(status: menuStatus, model: model)
        } label: {
            MacMenuBarLabel(status: menuStatus)
        }
        .menuBarExtraStyle(.window)
    }
}

// MARK: - Menu bar

struct MacCommands: Commands {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWeb

    private func say(_ ar: String, _ en: String) -> String { model.english ? en : ar }

    var body: some Commands {
        CommandGroup(replacing: .newItem) {}

        CommandGroup(replacing: .printItem) {
            Button(say("طباعة…", "Print…")) { web.printPage() }
                .keyboardShortcut("p", modifiers: .command)
                .disabled(model.screen != nil)
        }

        CommandGroup(after: .pasteboard) {
            Divider()
            Button(say("بحث…", "Find…")) { model.find() }.keyboardShortcut("f", modifiers: .command)
            Button(say("بحث سريع في الموقع", "Quick Search in the Site")) { model.openPageSearch() }
                .keyboardShortcut("k", modifiers: .command)
                .disabled(!(model.signedIn && model.canSearch))
        }

        SidebarCommands()

        CommandGroup(after: .sidebar) {
            Divider()
            Button(say("تحديث", "Refresh")) { model.refresh() }.keyboardShortcut("r", modifiers: .command)
            Button(model.screen != nil ? say("افتح هذه الشاشة في الويب", "Open This Screen in the Web") : say("العودة إلى الشاشة الأصلية", "Back to the Native Screen")) {
                if model.screen != nil { model.liftWeb() } else { model.lowerWeb() }
            }
            .keyboardShortcut("e", modifiers: [.command, .shift])
            .disabled(!model.hasNativeScreen)
            Divider()
            Button(say("تكبير الصفحة", "Zoom In")) { web.setZoom(web.zoom + 0.1) }.keyboardShortcut("=", modifiers: .command)
            Button(say("تصغير الصفحة", "Zoom Out")) { web.setZoom(web.zoom - 0.1) }.keyboardShortcut("-", modifiers: .command)
            Button(say("الحجم الفعلي", "Actual Size")) { web.setZoom(1) }.keyboardShortcut("0", modifiers: .command)
        }

        CommandMenu(say("انتقال", "Go")) {
            // The signed-in account's own sections, in the sidebar's order: ⌘1…⌘9.
            ForEach(MacSidebar.shortcuts(model.destinations), id: \.item.id) { entry in
                Button(entry.item.label) { model.choose(entry.item.id) }
                    .keyboardShortcut(KeyEquivalent(entry.key), modifiers: .command)
            }
            if !model.signedIn {
                Button(say("سجّل الدخول لتظهر أقسامك", "Sign in to see your sections")) {}.disabled(true)
            }
            Divider()
            Button(say("السابق", "Back")) { web.back() }.keyboardShortcut("[", modifiers: .command).disabled(!web.canGoBack || model.screen != nil)
            Button(say("التالي", "Forward")) { web.forward() }.keyboardShortcut("]", modifiers: .command).disabled(!web.canGoForward || model.screen != nil)
            Divider()
            Button(say("الحساب والإعدادات في الموقع", "Account and Settings in the Site")) { model.openAccount() }
                .keyboardShortcut(",", modifiers: [.command, .shift])
                .disabled(!model.signedIn)
            Button(say("فتح الصفحة في المتصفح", "Open Page in Browser")) { web.openInBrowser() }
                .keyboardShortcut("o", modifiers: [.command, .shift])
        }
    }
}
