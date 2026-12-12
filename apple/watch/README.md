# MIZAN on Apple Watch

A companion of the iPhone app (not a standalone one): the one number that matters for the person's own role, faces for the watch face,
a Smart Stack card, and «افتح على الآيفون». No sign-in on the wrist and no network call from it.

- `Shared/`  Foundation only; compiled into the iPhone app, the watch app, the widgets and the unit tests:
  `MizanWatchWire` (what crosses), `MizanWatchText` (every wrist string), `MizanWatchLogic` (trust, face, relevance, haptics).
- `Common/`  SwiftUI pieces shared by the watch app and the widgets (style, sample).
- `App/`     the watch app (screens per role, the inbox, the Action-button intent).
- `Widgets/` the faces and the Smart Stack card.
- `../WatchKit/` the shared kit (synced byte-identical from schedule-kw with `node apple/tools/sync-watch-kit.mjs`; never edited here).
- iPhone side: `apple/ios/App/App/WatchLink.swift` and `Screens/Logic/MizanWatchBuild.swift`.

Never on the wrist: results, ranking, «qualified», a question or its position, a contestant's name or code, a judge's mark.
Nothing is checked in, advanced or recorded from the wrist; the judge's session only opens on the iPhone.

Judge cues, deliberately minimal (fairness): the wrist shows the judge's own count and the session timer, and one calm cue «استراحة قصيرة؟»
after 90 minutes of the judge's own work without a 30-minute gap. There is NO «session passed the usual time» cue and the committee's
average is never sent: it comes from a committee-wide aggregate that includes other judges and could pressure scoring. The owner may revisit.
The Action-button intent only has an effect for the judge role.
