# Android live notification — Mizan

The Android shell currently has no role card. The iPhone contract includes participant queue/turn/completion and judge queue; neither result, ranking, draw nor score belongs on the lock screen. `LiveKit` is linked, but no native notification, FCM token registration or server delivery is yet implemented. The shared module by itself displays nothing.

## A4 decision after policy review

Reviewed `FAIRDRAW.md` and `apple/LIVE_ACTIVITY.md` on 2026-12-13. FairDraw proves configured draw constraints; it does not claim absolute fairness. Its live-draw seed is deliberately unpredictable before the draw, and the iPhone contract prohibits names, access codes, queue numbers, questions, scores, results, ranking, and anything implying an outcome. No draw or competition-result content will appear in an Android card.

The only Android card candidates are a participant's own waiting/turn/completed state and an authenticated judge queue. They can be useful and calm only after the server can send a privacy-safe, account-bound, expiring data message to that device, with a fake sender in tests. That A2 delivery contract is not present yet. **Decision: defer building or enabling Mizan cards until that server contract and device ownership validation are implemented and reviewed.** No broadcast queue, ranking, draw seed, result, or score will be sent to Android.

If implemented later, use one fixed notification ID, event-bound hide, a generic lock-screen public version (“Mizan · لديك تحديث” / “Mizan · You have an update”), and no success colors or celebration. No real device or FCM delivery has been tested in this foundation PR. Rolling back this PR removes the unused shared module; it does not change contest records or the draw.
