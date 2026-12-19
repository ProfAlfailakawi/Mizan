# Notification text on the Lock Screen

Regular (iOS APNs) pushes say what happened, short and visual: an icon, a title (at most 60 characters) and one line (at most 140), built from the stored notification title/body with links and long ids removed. The full text stays in the in-app notification center (behind login). Source: `server/native-push.ts` (`pushTextFor`, `ROLE_LABEL_AR`), the single choke point `deliver`.

| Case | Push title | Push body |
|---|---|---|
| Manual message from an authorized sender (`senderName` set, not the system) | 📩 {sender} | {message title} — {message text} |
| Reply to a message (`isReply` set by `POST /api/notifications` when `replyToNotificationId` is used; optional field, no schema change) | ↩️ رد من {sender} | {message title} — {message text} |
| Role activation (system, `Grant` context) | ✅ تم تفعيل دخولك | {role in Arabic} · {organization name when known} (never the raw role code) |
| Other system notices (invoice reminders, support, identity) | the stored title | the stored text |
| Empty title and text | تحديث جديد في حسابك | افتح ميزان. |
| **competition** (always) | إشعار جديد من المسابقات | افتح ميزان. |

The `competition` category stays fixed words with no title, text, name or result, whoever sent it: nothing about a competition or its results reaches a Lock Screen before official publication. The reply notice is a manual message to the original sender and reads the same way (the notification record does not mark replies).

Unchanged: recipients (`personalRecipients`: personal user/users targets only; role, organization, competition and "all" targets stay in-app), `url` route, `thread-id` (category), collapse id (notification id), Live Activity alerts. Any widening of `personalRecipients` must come with its own decision and a row in this table. Tests: `tests/native-apns-push.test.ts`.
