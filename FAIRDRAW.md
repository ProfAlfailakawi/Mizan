# FairDraw

FairDraw does not claim philosophical or absolute fairness. It proves that a draw satisfied the competition's configured constraints.

Current implementation (`src/lib/fairdraw.ts`) uses:
- approved question pool only;
- riwaya/scope filtering when data exists;
- configured question count;
- target difficulty and tolerance metadata;
- diversity across surahs/juz when requested;
- secure random tie-breaking when Web Crypto is available;
- SHA-256 commitment containing the selected set, participant, policy version and a random seed.

Production extensions:
- expert difficulty vectors beyond a single scalar;
- historical difficulty as supplemental evidence, never the only authority;
- explicit repeat exclusion per round;
- independent audit tool that validates the stored draw context without exposing future seeds.

## Live-draw seed scheme (versioned)

The in-hall draw seeds two things: the delivery-Mushaf question pool (`buildDeliveryQuestionPool` `seedBase`) and the allocation engine (`QuestionAllocationEngine` `seed`).

- **Scheme 1 (legacy, no `drawSeedScheme` field):** both seeds were `${competitionId}:${participantId}`. Anyone who knew the two ids could compute the pool, and through the public `GET /api/public/kfgqpc/fairdraw/:readingId` endpoint also the passages, before the draw. Records without the field are read with this scheme, exactly as before.
- **Scheme 2 (`drawSeedScheme: 'MIZAN-DRAW-SEED-2'`):** a fresh 256-bit secret is generated when the draw runs. It is mixed into both seeds (`${competitionId}:${participantId}:${secret}`, see `liveDrawSeedBase` in `src/lib/fairdraw.ts`) and is the same seed that the selection commits to (`seedCommitmentHash = SHA256(secret)`, inside `publicCommitmentHash`) and reveals in its receipt (`seedReveal`). A verifier rebuilds the engine with `liveDrawSeedBase({competitionId, participantId, drawSeedScheme, seedReveal})` and replays the draw.

**Server-committed seed (2026-12-20).** In production the seed is no longer chosen by the operator's device. `POST /api/integrity/fairdraw/live-seed` makes the integrity authority generate a 256-bit seed per (competition, participant), store it in its durable ledger together with `SHA256(seed)`, and return it. A second request for the same participant returns the same seed (`reused: true`), so the operator cannot re-roll until a result suits them. Auditors list the committed hashes with `GET /api/integrity/fairdraw/live-seeds` (hashes only) and compare them to `seedCommitmentHash` in each draw receipt; every receipt carries `seedSource: 'server_committed'`. Re-verification is unchanged: the seed is revealed in the receipt (`seedReveal`) and `liveDrawSeedBase` rebuilds the pool and engine from it.

Remaining limit: the demo environment and offline operation (no reachable server) fall back to a device-generated seed and the receipt is stamped `seedSource: 'client_local'`, so a downgrade is visible to auditors, never silent. Pre-generated model batches use their own batch seed and are unchanged.
