# Android live notification — Mizan

The Android shell currently has no role card. The iPhone contract includes participant queue/turn/completion and judge queue; neither result, ranking, draw nor score belongs on the lock screen. `LiveKit` is linked, but no native notification, FCM token registration or server delivery is yet implemented. The shared module by itself displays nothing.

Before release, the fairness policy and iPhone contract must be checked, with a single active card, event-bound hide, a generic lock-screen version, and tests that use a fake sender. No real device or FCM delivery has been tested. Rolling back this PR removes the unused shared module; it does not change contest records or the draw.
