# ميزان for macOS

A real Mac app in one window, not a web page in a frame.

- **Sidebar** (`NavigationSplitView`): the signed-in account's real sections. They are the destinations the site itself
  publishes for that account (`window.__nativeNav`, the same contract the iPhone/iPad shell reads) plus the role's
  read-only native screens. Signed out, the sidebar lists nothing and says so; no section is invented.
- **Native screens**: the SwiftUI screens and logic of the iOS app, compiled into this target as they are
  (`../ios/App/App/NativeKit`, `Screens`, `Screens/Logic`): دورك and سجلّك (participant), لجنتي (judge), نظرة عامة /
  المشاركون / النتائج (competition manager and organization roles), المسابقات, التنبيهات, بحث. Their data is the page's
  own read-only snapshot (`window.__nativeData`), read through `MizanNative`, cached sealed per account. Nothing is mocked.
- **Everything else** (sign-in and two-step verification, live judging, the Mushaf, practice recording, admin actions,
  certificates, printing) is the site, in the same window, under the native screen of the same destination.
- **Menu bar**: انتقال ⌘1…⌘9, تحديث ⌘R, بحث ⌘F, بحث سريع ⌘K, طباعة ⌘P, back/forward ⌘[ ⌘], zoom ⌘= ⌘− ⌘0,
  native ⇄ web ⇧⌘E, Settings ⌘, (المظهر: تلقائي / نهاري / ليلي).

## Files

| File | What |
|---|---|
| `MizanMacApp.swift` | `@main`, the single `Window` scene, Settings scene, menu commands |
| `MacShell.swift` | `ShellModel` for the Mac (what the shared screens talk to), theme, Dock badge |
| `MacWeb.swift` | the web view: dialogs, file pickers, pop-up sheets, downloads, printing, capture permission |
| `MacPolicy.swift` | the pure rules (main-frame allowlist, pop-ups, capture, file names, sidebar) — unit-tested in `../NativeTests` |
| `MacViews.swift` | sidebar, detail, loading / error / signed-out states, find bar, Settings |
| `MacDesign.swift` | ميزان's palette and motifs (star lattice, mihrab arch) |

## Sign-in

Email + password (and the authenticator code) in the page, exactly as in the iOS app; the session is the page's own
Firebase session, so the native screens never hold a credential. The site treats the Mac app as an Apple shell
(`src/lib/appleNativeShell.ts`: `window.__mizanMacShell` + the `nativeShell` handler), so it publishes its snapshot to
the native screens and hides plans, prices and payment, as on iOS. Organization SSO is not offered inside the Apple
apps; a page pop-up that is opened anyway becomes a real child web view in a sheet.

## Rules that are easy to break

- The main-frame allowlist is `mizan-quran.web.app` and `mizan-f2ce3.firebaseapp.com` only, and applies to main-frame
  navigations only. Other https links open in the default browser. No ATS exception; plain http never loads.
- No private API or KVC. No audio starts by itself (`mediaTypesRequiringUserActionForPlayback = .audio`).
- Bundle id and marketing version are the iOS app's (universal purchase). `AppIcon.icns` is frozen.
- Shared files must keep building for iOS: guard platform differences with `#if os(iOS)` / `#if os(macOS)`.

## Build and test

```sh
xcodebuild -project apple/macos/MizanMac.xcodeproj -scheme MizanMac -destination 'platform=macOS' CODE_SIGNING_ALLOWED=NO build
cd apple/NativeTests && swift test
```
