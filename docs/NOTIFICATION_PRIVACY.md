# Notification privacy

Regular (iOS APNs) pushes carry fixed words only. The title, body, names, scores, round and competition details are never in the push; the full text stays in the in-app notification center (behind login) and is fetched after opening. Source: `server/native-push.ts` (`PUSH_PRIVACY_TEXT`, `pushTextFor`), the single choke point `deliver`.

| Category | Push title | Push body |
|---|---|---|
| admin, system, identity, any unknown | تحديث جديد في حسابك | افتح ميزان. |
| support | رد جديد على طلبك | افتح ميزان. |
| competition | إشعار جديد من المسابقات | افتح ميزان. |

Unchanged: recipients (personal targets only), `url` route, `thread-id` (category), collapse id (notification id), Live Activity alerts. Any future widening of `personalRecipients` to roles or organizations must keep going through this table.
