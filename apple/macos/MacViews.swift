import AppKit
import SwiftUI
import WebKit

private func say(_ ar: String, _ en: String) -> String { KitConfig.say(ar, en) }

// MARK: - The window

struct MacRoot: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWeb
    @State private var columns: NavigationSplitViewVisibility = .all

    var body: some View {
        NavigationSplitView(columnVisibility: $columns) {
            MacSidebarView(model: model, web: web)
                .navigationSplitViewColumnWidth(min: 228, ideal: 268, max: 340)
        } detail: {
            MacDetail(model: model, web: web)
        }
        .navigationSplitViewStyle(.balanced)
        .frame(minWidth: 920, minHeight: 620)
        .tint(KitTheme.accent)
        .environment(\.layoutDirection, model.english ? .leftToRight : .rightToLeft)
        .environment(\.locale, Locale(identifier: model.english ? "en" : "ar-u-nu-latn"))
        .sheet(item: $web.popup) { popup in
            MacPopupSheet(popup: popup)
                .environment(\.layoutDirection, model.english ? .leftToRight : .rightToLeft)
        }
        .onAppear { model.applyAppearance() }
    }
}

// MARK: - Sidebar

struct MacSidebarView: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWeb
    @ObservedObject private var native = MizanNative.shared
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(spacing: 0) {
            MacBrandHeader(model: model)
            if model.signedIn {
                List(selection: Binding(get: { model.selection }, set: { id in if let id { model.choose(id) } })) {
                    let shortcuts = Dictionary(MacSidebar.shortcuts(model.destinations).map { ($0.item.id, $0.key) }, uniquingKeysWith: { first, _ in first })
                    ForEach(MacSidebar.grouped(model.destinations), id: \.title) { group in
                        Section(group.title.isEmpty ? say("الأقسام", "Sections") : group.title) {
                            ForEach(group.items) { item in
                                MacSidebarRow(item: item, shortcut: shortcuts[item.id], selected: model.selection == item.id)
                                    .tag(Optional(item.id))
                            }
                        }
                    }
                }
                .listStyle(.sidebar)
                .scrollContentBackground(.hidden)
                .animation(nil, value: model.destinations)
                MacAccountCard(model: model)
            } else {
                MacSignedOutPanel(web: web)
            }
        }
        .background(
            ZStack {
                LinearGradient(colors: [MizanMacBrand.sidebarTop, MizanMacBrand.sidebarBottom], startPoint: .top, endPoint: .bottom)
                MizanStarLattice(cell: 40, color: MizanMacBrand.gold.opacity(scheme == .dark ? 0.10 : 0.16))
                    .mask(LinearGradient(colors: [.clear, .black.opacity(0.5), .black], startPoint: .top, endPoint: .bottom))
            }
            .ignoresSafeArea()
        )
    }
}

/// The mark as it is (the app's own icon), the name, and where the person is: their competition, or a welcome.
private struct MacBrandHeader: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        let competition = native.snapshot?.competition
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 11) {
                Image(nsImage: NSApplication.shared.applicationIconImage)
                    .resizable().interpolation(.high).scaledToFit()
                    .frame(width: 40, height: 40)
                    .shadow(color: .black.opacity(0.18), radius: 5, y: 2)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(say("ميزان", "Mizan")).font(.system(size: 19, weight: .bold)).foregroundStyle(MizanMacBrand.ink)
                    Text(say("منظومة المسابقات القرآنية", "Quran competition system"))
                        .font(.system(size: 11)).foregroundStyle(KitTheme.textSecondary).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            if model.signedIn, let c = competition, !c.name.isEmpty {
                VStack(alignment: .leading, spacing: 5) {
                    Text(c.name).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(KitTheme.textPrimary)
                        .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 6) {
                        Circle().fill(MizanTone.competition(c.status)).frame(width: 6, height: 6)
                        Text(MizanText.competitionStatus(c.status)).font(.system(size: 11)).foregroundStyle(KitTheme.textSecondary)
                        if c.days > 0 {
                            Text("·").foregroundStyle(KitTheme.textSecondary)
                            Text(say("اليوم \(max(1, c.day)) من \(c.days)", "Day \(max(1, c.day)) of \(c.days)"))
                                .font(.system(size: 11).monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
                        }
                    }
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(KitTheme.surface.opacity(0.72), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(MizanMacBrand.gold.opacity(0.35), lineWidth: 0.6))
                .accessibilityElement(children: .combine)
                .transition(.opacity)
            }
            // The balance beam: a gold hairline that fades at both ends.
            LinearGradient(colors: [.clear, MizanMacBrand.gold.opacity(0.75), .clear], startPoint: .leading, endPoint: .trailing)
                .frame(height: 1)
        }
        .padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 6)
    }
}

private struct MacSidebarRow: View {
    let item: ShellNavItem
    var shortcut: Character?
    var selected: Bool
    @State private var hovering = false

    var body: some View {
        HStack(spacing: 9) {
            MacIconTile(symbol: item.symbol, selected: selected)
            Text(item.label).font(.system(size: 13, weight: selected ? .semibold : .regular)).lineLimit(1)
            Spacer(minLength: 6)
            if item.badge > 0 {
                Text(item.badge > 99 ? "99+" : "\(item.badge)")
                    .font(.system(size: 10.5, weight: .bold).monospacedDigit())
                    .padding(.horizontal, 6).padding(.vertical, 1.5)
                    .foregroundStyle(.white)
                    .background(Capsule().fill(MizanMacBrand.green))
                    .accessibilityLabel(say("\(item.badge) جديدة", "\(item.badge) new"))
            } else if hovering, let shortcut {
                // The keyboard way to the same place, shown only under the pointer.
                Text("⌘\(String(shortcut))").font(.system(size: 10.5, design: .rounded)).foregroundStyle(.tertiary)
                    .environment(\.layoutDirection, .leftToRight)
                    .transition(.opacity)
                    .accessibilityHidden(true)
            }
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        .onHover { hovering = $0 }
        .help(shortcut.map { item.label + "  ⌘" + String($0) } ?? item.label)
    }
}

/// Who is signed in, at the foot of the sidebar; a click opens the page's own account sheet (theme, language, sign out).
private struct MacAccountCard: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var native = MizanNative.shared

    var body: some View {
        let name = native.snapshot?.name ?? ""
        let role = MacRole.title(native.role, english: model.english)
        Button { model.openAccount() } label: {
            HStack(spacing: 10) {
                ZStack {
                    Circle().fill(LinearGradient(colors: [MizanMacBrand.green.opacity(0.85), MizanMacBrand.deepGreen], startPoint: .top, endPoint: .bottom))
                    Text(String(name.trimmingCharacters(in: .whitespaces).prefix(1))).font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                    if name.isEmpty { Image(systemName: "person.fill").font(.system(size: 12, weight: .semibold)).foregroundStyle(.white) }
                }
                .frame(width: 30, height: 30)
                .overlay(Circle().strokeBorder(MizanMacBrand.gold.opacity(0.7), lineWidth: 1))
                VStack(alignment: .leading, spacing: 1) {
                    Text(name.isEmpty ? say("الحساب", "Account") : name).font(.system(size: 12.5, weight: .semibold)).lineLimit(1)
                        .foregroundStyle(KitTheme.textPrimary)
                    Text(role.isEmpty ? say("الحساب والإعدادات", "Account and settings") : role)
                        .font(.system(size: 11)).foregroundStyle(KitTheme.textSecondary).lineLimit(1)
                }
                Spacer(minLength: 4)
                Image(systemName: "gearshape").font(.system(size: 12)).foregroundStyle(KitTheme.textSecondary)
            }
            .padding(.horizontal, 10).padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .macHover(radius: 10)
        .padding(.horizontal, 8).padding(.bottom, 8)
        .help(say("الحساب والإعدادات كما في الموقع", "Account and settings, as on the site"))
        .accessibilityLabel(say("الحساب والإعدادات", "Account and settings"))
    }
}

/// Signed out there are no sections to list (none are invented): the sidebar says so, and what happens next.
private struct MacSignedOutPanel: View {
    @ObservedObject var web: MacWeb

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Spacer(minLength: 8)
            HStack { Spacer(); MizanEmblem(size: 112); Spacer() }
            Text(say("أهلًا بك في ميزان", "Welcome to Mizan")).font(.system(size: 16, weight: .bold)).foregroundStyle(MizanMacBrand.ink)
            Text(say("سجّل الدخول من الصفحة المجاورة ببريدك وكلمة المرور. بعدها تظهر هنا أقسامك بحسب دورك: دورك وسجلّك، لجنتك، أو مسابقتك.",
                     "Sign in on the page beside this panel with your email and password. Your sections then appear here by role: your turn and record, your committee, or your competition."))
                .font(.system(size: 12)).foregroundStyle(KitTheme.textSecondary).fixedSize(horizontal: false, vertical: true)
            VStack(alignment: .leading, spacing: 8) {
                step("person.badge.key", say("الدخول والتحقق بخطوتين يتمّان في الصفحة نفسها.", "Sign-in and two-step verification happen in the page itself."))
                step("rectangle.split.2x1", say("أقسامك تُعرض بشاشات Mac أصلية حيث توجد.", "Your sections open as native Mac screens where they exist."))
                step("lock.shield", say("لا يحتفظ التطبيق بكلمة مرورك.", "The app never keeps your password."))
            }
            Spacer()
            HStack(spacing: 7) {
                Circle().fill(web.failure == nil ? KitTheme.success : KitTheme.warning).frame(width: 7, height: 7)
                Text(web.failure == nil ? (web.loading ? say("جارٍ الاتصال…", "Connecting…") : say("اتصال آمن", "Secure connection")) : say("تعذّر الاتصال", "Cannot connect"))
                    .font(.system(size: 11, weight: .medium)).foregroundStyle(KitTheme.textSecondary)
            }
            .accessibilityElement(children: .combine)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func step(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Image(systemName: symbol).font(.system(size: 12, weight: .semibold)).foregroundStyle(MizanMacBrand.gold).frame(width: 18)
            Text(text).font(.system(size: 11.5)).foregroundStyle(KitTheme.textPrimary).fixedSize(horizontal: false, vertical: true)
        }
    }
}

// MARK: - Detail: the page, or the native screen of the same destination above it

struct MacDetail: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWeb
    @ObservedObject private var native = MizanNative.shared
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let screen = model.screen
        ZStack {
            // The page never leaves the window: sign-in, live judging, recording and printing keep their state under a native screen.
            MacWebContainer(webView: web.webView)
                .allowsHitTesting(screen == nil)
                .accessibilityHidden(screen != nil)
            if let screen {
                MizanScreens.view(screen, model: model, openWeb: { model.liftWeb() }, embedded: false)
                    .background(KitTheme.background)
                    .id(screen)
                    .transition(KitMotion.page(reduce: reduceMotion))
            } else if let failure = web.failure {
                MacLoadFailed(error: failure) { web.loadHome() }
                    .transition(.opacity)
            } else if !model.pageReady {
                MacCurtain(progress: web.progress)
                    .transition(reduceMotion ? .opacity : .opacity.combined(with: .scale(scale: 1.02)))
            }
        }
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: screen)
        .animation(KitMotion.animation(KitMotion.appear, reduce: reduceMotion), value: model.pageReady)
        .overlay(alignment: .top) {
            if screen == nil, web.loading, model.pageReady, web.failure == nil {
                ProgressView(value: max(0.05, web.progress)).progressViewStyle(.linear).tint(MizanMacBrand.gold)
                    .frame(height: 2).accessibilityLabel(say("جارٍ التحميل", "Loading"))
            }
        }
        .overlay(alignment: .topTrailing) {
            if web.findVisible, screen == nil { MacFindBar(web: web).padding(12).transition(.move(edge: .top).combined(with: .opacity)) }
        }
        .overlay(alignment: .bottom) {
            if let toast = web.toast { MacToastView(toast: toast) { web.toast = nil }.padding(.bottom, 18).transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .animation(KitMotion.animation(KitMotion.spring, reduce: reduceMotion), value: web.toast)
        .animation(KitMotion.animation(KitMotion.quick, reduce: reduceMotion), value: web.findVisible)
        .navigationTitle(screen?.title ?? model.label(for: model.signedIn ? model.selection : nil))
        .toolbar {
            // A native screen brings its own toolbar (refresh, open in the web, its search field). These are the page's.
            if screen == nil {
                ToolbarItemGroup(placement: .navigation) {
                    Button { web.back() } label: { Label(say("السابق", "Back"), systemImage: "chevron.backward") }
                        .disabled(!web.canGoBack).help(say("السابق  ⌘[", "Back  ⌘["))
                    Button { web.forward() } label: { Label(say("التالي", "Forward"), systemImage: "chevron.forward") }
                        .disabled(!web.canGoForward).help(say("التالي  ⌘]", "Forward  ⌘]"))
                }
                ToolbarItemGroup(placement: .primaryAction) {
                    if model.hasNativeScreen {
                        Button { model.lowerWeb() } label: { Label(say("الشاشة الأصلية", "Native screen"), systemImage: "rectangle.on.rectangle.angled") }
                            .help(say("العودة إلى الشاشة الأصلية  ⇧⌘E", "Back to the native screen  ⇧⌘E"))
                    }
                    if model.signedIn, model.canSearch {
                        Button { model.openPageSearch() } label: { Label(say("بحث سريع", "Quick search"), systemImage: "magnifyingglass") }
                            .help(say("بحث سريع في الموقع  ⌘K", "Quick search in the site  ⌘K"))
                    }
                    Button { model.refresh() } label: { Label(say("تحديث", "Refresh"), systemImage: "arrow.clockwise") }
                        .help(say("تحديث  ⌘R", "Refresh  ⌘R"))
                    Button { web.openInBrowser() } label: { Label(say("فتح في المتصفح", "Open in browser"), systemImage: "safari") }
                        .help(say("فتح هذه الصفحة في المتصفح الافتراضي", "Open this page in the default browser"))
                }
            }
        }
    }
}

/// The single web view, placed once.
struct MacWebContainer: NSViewRepresentable {
    let webView: WKWebView?
    func makeNSView(context: Context) -> NSView { webView ?? NSView() }
    func updateNSView(_ nsView: NSView, context: Context) {}
}

// MARK: - States

/// Until the page has drawn: the stage, the emblem, and how far the load has come. No second logo, no spinner.
private struct MacCurtain: View {
    let progress: Double
    var body: some View {
        ZStack {
            MizanStage()
            VStack(spacing: 22) {
                MizanEmblem(size: 150).kitReveal()
                VStack(spacing: 6) {
                    Text(say("ميزان", "Mizan")).font(.system(size: 30, weight: .bold)).foregroundStyle(MizanMacBrand.ink)
                    Text(say("نجهّز مساحتك…", "Preparing your workspace…")).font(.system(size: 13)).foregroundStyle(KitTheme.textSecondary)
                }
                .kitReveal(delay: 0.08)
                ProgressView(value: min(1, max(0.04, progress))).progressViewStyle(.linear).tint(MizanMacBrand.gold)
                    .frame(width: 220)
                    .accessibilityLabel(say("جارٍ التحميل", "Loading"))
            }
            .padding(40)
        }
    }
}

private struct MacLoadFailed: View {
    let error: KitError
    var retry: () -> Void
    var body: some View {
        ZStack {
            MizanStage()
            VStack(spacing: 16) {
                Image(systemName: error == .offline || error == .timeout ? "wifi.slash" : "exclamationmark.triangle")
                    .font(.system(size: 40, weight: .light)).foregroundStyle(MizanMacBrand.gold)
                Text(say("تعذّر فتح ميزان", "Mizan could not be opened")).font(.system(size: 22, weight: .bold)).foregroundStyle(MizanMacBrand.ink)
                Text(error.message + " " + say("لم يُفقد شيء من عملك: أعد المحاولة حين يعود الاتصال.", "Nothing of your work is lost: try again when the connection is back."))
                    .font(.system(size: 13)).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.center).frame(maxWidth: 420)
                Button(action: retry) { Label(say("أعد المحاولة", "Try again"), systemImage: "arrow.clockwise").padding(.horizontal, 8) }
                    .buttonStyle(.borderedProminent).tint(MizanMacBrand.green).controlSize(.large)
                    .keyboardShortcut(.defaultAction)
            }
            .padding(36)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(MizanMacBrand.gold.opacity(0.35), lineWidth: 0.7))
            .shadow(color: .black.opacity(0.14), radius: 30, y: 14)
            .kitReveal()
        }
        .accessibilityElement(children: .contain)
    }
}

private struct MacToastView: View {
    let toast: MacToast
    var dismiss: () -> Void
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: toast.symbol).foregroundStyle(toast.isError ? KitTheme.danger : KitTheme.success)
            Text(toast.message).font(.system(size: 12.5, weight: .medium)).lineLimit(2)
            if let file = toast.file {
                Button(say("إظهار في Finder", "Show in Finder")) { NSWorkspace.shared.activateFileViewerSelecting([file]); dismiss() }
                    .buttonStyle(.link).font(.system(size: 12.5, weight: .semibold))
            }
            Button(action: dismiss) { Image(systemName: "xmark").font(.system(size: 10, weight: .bold)) }
                .buttonStyle(.plain).foregroundStyle(.secondary).accessibilityLabel(say("إغلاق", "Close"))
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .background(.regularMaterial, in: Capsule())
        .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.6))
        .shadow(color: .black.opacity(0.16), radius: 14, y: 6)
    }
}

/// ⌘F over the page: the system's own text search of the web view.
private struct MacFindBar: View {
    @ObservedObject var web: MacWeb
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
            TextField(say("ابحث في الصفحة", "Find in page"), text: $text)
                .textFieldStyle(.plain).frame(width: 200).focused($focused)
                .onSubmit { web.find(text) }
            if web.findMissed { Text(say("لا نتائج", "No matches")).font(.system(size: 11)).foregroundStyle(KitTheme.danger) }
            Button { web.find(text, backwards: true) } label: { Image(systemName: "chevron.up") }.help(say("السابق", "Previous"))
            Button { web.find(text) } label: { Image(systemName: "chevron.down") }.help(say("التالي", "Next"))
            Button { web.closeFind() } label: { Image(systemName: "xmark") }.keyboardShortcut(.cancelAction).help(say("إغلاق", "Close"))
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, 10).padding(.vertical, 7)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(KitTheme.separator, lineWidth: 0.6))
        .shadow(color: .black.opacity(0.14), radius: 12, y: 5)
        .onAppear { focused = true }
    }
}

// MARK: - A page's pop-up window, as a sheet

struct MacPopupSheet: View {
    @ObservedObject var popup: MacPopup

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Image(systemName: popup.secure ? "lock.fill" : "exclamationmark.triangle.fill")
                    .font(.system(size: 11)).foregroundStyle(popup.secure ? KitTheme.success : KitTheme.warning)
                VStack(alignment: .leading, spacing: 0) {
                    Text(popup.title.isEmpty ? say("نافذة من ميزان", "A Mizan window") : popup.title).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    // Always the real host, left to right: the person sees where a sign-in page really is.
                    Text(popup.host).font(.system(size: 11, design: .monospaced)).foregroundStyle(.secondary).lineLimit(1)
                        .environment(\.layoutDirection, .leftToRight)
                }
                Spacer()
                if popup.loading { ProgressView().controlSize(.small) }
                Button { popup.webView.reload() } label: { Image(systemName: "arrow.clockwise") }.help(say("تحديث", "Reload"))
                Button { MacPrinter.print(popup.webView) } label: { Image(systemName: "printer") }.help(say("طباعة", "Print"))
                Button(say("إغلاق", "Close")) { popup.close() }.keyboardShortcut(.cancelAction)
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(.bar)
            Divider()
            MacWebContainer(webView: popup.webView)
        }
        .frame(minWidth: 640, idealWidth: 920, minHeight: 480, idealHeight: 680)
    }
}

// MARK: - Settings (⌘,)

struct MacSettingsView: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWeb
    @Binding var showsMenuBarStatus: Bool

    var body: some View {
        Form {
            Section {
                Picker(say("المظهر", "Appearance"), selection: Binding(get: { model.theme }, set: { model.setTheme($0) })) {
                    Text(say("تلقائي", "Automatic")).tag(KitThemeMode.auto)
                    Text(say("نهاري", "Light")).tag(KitThemeMode.light)
                    Text(say("ليلي", "Dark")).tag(KitThemeMode.dark)
                }
                .pickerStyle(.segmented)
                Text(say("«تلقائي» يتبع مظهر جهازك. الاختيار نفسه يسري على الصفحة والشاشات الأصلية، ويتبع ما تختاره من قائمة الحساب في الموقع.",
                         "“Automatic” follows your Mac. The same choice applies to the page and the native screens, and follows what you pick in the site's account menu."))
                    .font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            Section {
                Toggle(say("إظهار حالتك في شريط القوائم", "Show your status in the menu bar"), isOn: $showsMenuBarStatus)
            }
            Section {
                HStack {
                    Text(say("حجم الصفحة", "Page size"))
                    Spacer()
                    Button { web.setZoom(web.zoom - 0.1) } label: { Image(systemName: "minus") }.help(say("تصغير  ⌘−", "Zoom out  ⌘−"))
                    Text("\(Int((web.zoom * 100).rounded()))%").font(.body.monospacedDigit()).frame(minWidth: 52)
                    Button { web.setZoom(web.zoom + 0.1) } label: { Image(systemName: "plus") }.help(say("تكبير  ⌘=", "Zoom in  ⌘="))
                    Button(say("الحجم الفعلي", "Actual size")) { web.setZoom(1) }
                }
            }
            Section {
                Text(say("الميكروفون يُطلب عند تسجيل التلاوة فقط، والكاميرا عند مسح رمز الحضور فقط، وبضغطة منك. يمكنك تغيير الإذن من إعدادات النظام ‹ الخصوصية والأمن.",
                         "The microphone is requested only when you record a recitation, and the camera only to scan an attendance code, on your click. You can change either in System Settings > Privacy & Security."))
                    .font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                Button(say("فتح إعدادات الخصوصية", "Open Privacy Settings")) {
                    if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone") { NSWorkspace.shared.open(url) }
                }
            }
            Section {
                HStack {
                    Text(say("الإصدار", "Version")); Spacer()
                    Text(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "—")
                        .font(.body.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
        }
        .formStyle(.grouped)
        .frame(width: 480)
        .fixedSize(horizontal: false, vertical: true)
        .environment(\.layoutDirection, model.english ? .leftToRight : .rightToLeft)
        .environment(\.locale, Locale(identifier: model.english ? "en" : "ar-u-nu-latn"))
        .onChange(of: showsMenuBarStatus) { value in
            UserDefaults.standard.set(value, forKey: MacMenuStatus.key)
        }
    }
}
