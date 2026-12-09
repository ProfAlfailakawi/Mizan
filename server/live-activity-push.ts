/**
 * تحديث بطاقة «دورك في الطابور» (Live Activity في تطبيق iOS) من الخادم عبر APNs، والتطبيق مغلق.
 *
 * التطبيق يبدأ البطاقة محليًا كما كان، ويطلب لها توكن ActivityKit، ثم يسلّمه إلى الصفحة التي تملك جلسة
 * Firebase، فتسجّله هنا بجلسة المتسابق نفسه. لا يُقبل التسجيل إلا لوثيقة متسابق بريدُها بريدُ الجلسة: لا
 * معرّف يُخمَّن. وبعدها يقرأ الخادم دوريًا وثيقة المتسابق ولجنته وطابورها (Firestore بصلاحية الخادم) ويرسل
 * إلى البطاقة الحالة نفسها التي تبنيها الشاشة الأصلية (MizanLiveState في apple/ios/App/Shared/MizanBriefing.swift).
 *
 * سلامة المسابقة والخصوصية: البطاقة لا تحمل إلا القاعة وعدد من قبله ووقتًا متوقعًا. لا سؤال ولا موضع قراءة
 * ولا درجة (ولا حتى منشورة) ولا اسم ولا رمز وصول ولا شيء من بيانات اللجنة أو المحكّمين. والإرسال صامت:
 * لا alert ولا صوت، فلا شيء يُعلَن أو يُنطق.
 *
 * المفتاح: متغيرات APNS_* نفسها التي يستعملها server/apns-push.ts (من Secret Manager عبر ربط Cloud Run).
 * بغيابها لا يُرسل شيء ولا يُقرأ شيء.
 */
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import { APNS_TOKEN_PATTERN, type ApnsSender } from './apns-push';
import { estimateQueueWait } from '../src/lib/session-start-core';

type AppLike = { post: (path: string, ...handlers: RequestHandler[]) => unknown };

export const LIVE_COLLECTION = 'native_live_activities';
/** Devices of one participant that may follow their turn (a phone and an iPad, with room for a reinstall). */
export const MAX_LIVE_ACTIVITIES_PER_USER = 4;
/** A registration older than this is forgotten: no competition day keeps one person in a queue longer. */
export const LIVE_REGISTRATION_TTL_MS = 12 * 60 * 60 * 1000;
/** How often the server looks at the registered turns. */
export const LIVE_POLL_MS = 60_000;
/** Same windows as the app's own card (MizanLiveState.staleDate). */
export const QUEUE_STALE_SECONDS = 20 * 60;
export const SESSION_STALE_SECONDS = 30 * 60;

/** Swift's default `Date` Codable form: seconds since 2001-01-01 (ActivityKit decodes the content state that way). */
const APPLE_REFERENCE_EPOCH_SECONDS = 978_307_200;
export const appleReferenceSeconds = (ms: number) => Math.round(ms / 1000) - APPLE_REFERENCE_EPOCH_SECONDS;

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const ACTIVITY_ID = /^[A-Za-z0-9-]{8,160}$/;

/** The card's state, field for field the Swift `MizanLiveState` (participant kinds only). */
export type LiveCardState = { kind: 'queue' | 'session'; english: boolean; place: string; count: number; done: number; expected?: number; asOf: number };
export type LivePlan = { event: 'update' | 'end'; state: LiveCardState; staleSeconds: number; fingerprint: string };

type Rec = Record<string, any>;
const str = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const queueOrderValue = (p: Rec) => num(p.queueOrderKey ?? p.queueNumber ?? Number.MAX_SAFE_INTEGER);

/**
 * What to push for one registered card, or `null` for «push nothing now».
 * - `participant === undefined` (the read failed) or a turn whose committee/queue could not be read: nothing (a failed read proves nothing);
 * - the participant document is gone, the competition is not live, or the turn is over: end;
 * - waiting in the queue: how many are before them, the hall, and the expected time (the page's own estimate rule);
 * - inside the committee: «دورك الآن».
 * The fingerprint ignores the clock, so the same turn is not pushed again every minute.
 */
export function planQueueLivePush(input: {
  participant: Rec | null | undefined;
  committee: Rec | null | undefined;
  committeeQueue: Rec[] | null | undefined;
  competition: Rec | null | undefined;
  english: boolean;
  now: number;
}): LivePlan | null {
  const { participant, committee, competition, english, now } = input;
  if (participant === undefined) return null;
  const asOf = appleReferenceSeconds(now);
  const place = str(committee?.venueHall);
  const end = (): LivePlan => {
    const state: LiveCardState = { kind: 'session', english, place: '', count: 0, done: 0, asOf };
    return { event: 'end', state, staleSeconds: 0, fingerprint: 'end' };
  };
  if (participant === null) return end();
  const compStatus = str(competition?.status);
  if (compStatus && compStatus !== 'live') return end();
  const status = str(participant.status);
  if (status === 'in_session') {
    const state: LiveCardState = { kind: 'session', english, place, count: 0, done: 0, asOf };
    return { event: 'update', state, staleSeconds: SESSION_STALE_SECONDS, fingerprint: JSON.stringify(['session', place, english]) };
  }
  if (status !== 'in_queue') return end();
  if (!committee || !input.committeeQueue) return null;
  const queue = input.committeeQueue
    .filter(p => str(p.status) === 'in_queue' && str(p.assignedCommitteeId) === str(committee.id))
    .sort((a, b) => queueOrderValue(a) - queueOrderValue(b));
  // The person must be in the queue that was read; otherwise the read raced a move and says nothing yet.
  if (!queue.some(p => str(p.id) === str(participant.id))) return null;
  const estimate = estimateQueueWait({
    participant: participant as any, committee: committee as any, committeeQueueInOrder: queue as any,
    fallbackSessionMinutes: num(competition?.ruleSet?.questionDurationMinutes), now,
  });
  if (!estimate) return null;
  const expectedMs = Date.parse(estimate.expectedTurnAt);
  const state: LiveCardState = {
    kind: 'queue', english, place, count: Math.max(0, estimate.ahead), done: 0, asOf,
    ...(Number.isFinite(expectedMs) ? { expected: appleReferenceSeconds(expectedMs) } : {}),
  };
  return { event: 'update', state, staleSeconds: QUEUE_STALE_SECONDS, fingerprint: JSON.stringify(['queue', place, english, state.count, estimate.estimatedWaitMinutes]) };
}

// MARK: - Storage (server-only collection; firestore.rules deny every client)

export interface LiveRepo {
  get(path: string): Promise<Record<string, unknown> | null>;
  commitAtomically(input: { upserts?: Array<{ path: string; data: Record<string, unknown> }>; deletes?: string[] }): Promise<void>;
  delete(path: string): Promise<void>;
  /** Ordered by document path; `after` continues past that path (paging). */
  queryEquals(collectionPath: string, equals: Record<string, string | number | boolean>, limit?: number, after?: string): Promise<{ path: string; data: Record<string, unknown> }[]>;
  /** Writes only the named fields, and only if the document still exists (throws FIRESTORE_NOT_FOUND otherwise). */
  patchFields(path: string, fields: Record<string, unknown>): Promise<void>;
}

/** Registrations read per page by the periodic look (it pages through all of them). */
export const LIVE_PAGE_SIZE = 300;

export type LiveIdentity = { uid: string; email?: string; organizationId: string; competitionId?: string };
export type LiveRegistration = {
  uid: string; activityId: string; token: string; organizationId: string; competitionId: string; participantId: string;
  language: 'ar' | 'en'; createdAt: string; updatedAt: string; lastFingerprint: string; lastPushAt: string;
  /** sha256 of the participant document's email at registration: the card follows that person only. */
  emailHash: string;
};

const emailHash = (email: unknown) => crypto.createHash('sha256').update(str(email).trim().toLowerCase()).digest('hex');

const docPath = (activityId: string) => `${LIVE_COLLECTION}/${crypto.createHash('sha256').update(activityId).digest('hex')}`;

export class LiveActivityError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

export function createLiveActivityService(deps: { repo: LiveRepo; sender: ApnsSender; now?: () => number; log?: (msg: string) => void }) {
  const clock = deps.now || Date.now;
  const log = deps.log || (m => console.warn(m));
  const { repo, sender } = deps;
  let running = false;

  async function register(identity: LiveIdentity, body: Rec) {
    const token = str(body?.token).trim().toLowerCase();
    const activityId = str(body?.activityId).trim();
    const participantId = str(body?.participantId).trim();
    const competitionId = str(identity.competitionId || body?.competitionId).trim();
    const organizationId = str(identity.organizationId).trim();
    if (!APNS_TOKEN_PATTERN.test(token) || !ACTIVITY_ID.test(activityId) || !ID.test(participantId) || !ID.test(competitionId) || !ID.test(organizationId)) {
      throw new LiveActivityError(400, 'LIVE_ACTIVITY_INVALID');
    }
    const email = str(identity.email).trim().toLowerCase();
    // Proof of ownership: the participant document of the signed-in person's own competition, with their own email.
    // One answer for «no such participant» and «someone else's»: nothing can be learnt by trying ids.
    const participant = await repo.get(`organizations/${organizationId}/competitions/${competitionId}/participants/${participantId}`);
    if (!email || !participant || str(participant.email).trim().toLowerCase() !== email) throw new LiveActivityError(403, 'LIVE_ACTIVITY_NOT_YOURS');
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (existing && str(existing.uid) !== identity.uid) throw new LiveActivityError(403, 'LIVE_ACTIVITY_NOT_YOURS');
    // At most a few devices per person: the oldest registration gives way (a new phone, a reinstall).
    const mine = (await repo.queryEquals(LIVE_COLLECTION, { uid: identity.uid }, 50)).filter(r => r.path !== path)
      .sort((a, b) => str(a.data.updatedAt).localeCompare(str(b.data.updatedAt)));
    const drop = mine.slice(0, Math.max(0, mine.length - (MAX_LIVE_ACTIVITIES_PER_USER - 1))).map(r => r.path);
    const at = new Date(clock()).toISOString();
    const row: LiveRegistration = {
      uid: identity.uid, activityId, token, organizationId, competitionId, participantId,
      language: body?.language === 'en' ? 'en' : 'ar',
      createdAt: existing && str(existing.token) === token ? str(existing.createdAt) || at : at,
      updatedAt: at,
      // A new token has never been pushed to: forget the last state so the next look sends it.
      lastFingerprint: existing && str(existing.token) === token ? str(existing.lastFingerprint) : '',
      lastPushAt: existing ? str(existing.lastPushAt) : '',
      emailHash: emailHash(email),
    };
    await repo.commitAtomically({ upserts: [{ path, data: row }], deletes: drop });
    return { ok: true };
  }

  async function unregister(identity: LiveIdentity, body: Rec) {
    const activityId = str(body?.activityId).trim();
    if (!ACTIVITY_ID.test(activityId)) throw new LiveActivityError(400, 'LIVE_ACTIVITY_INVALID');
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (!existing || str(existing.uid) !== identity.uid) return { ok: true, removed: 0 };
    await repo.delete(path);
    return { ok: true, removed: 1 };
  }

  /** Account deleted: nothing of the person stays. */
  async function purgeUser(uid: string) {
    const rows = await repo.queryEquals(LIVE_COLLECTION, { uid }, 50);
    if (rows.length) await repo.commitAtomically({ deletes: rows.map(r => r.path) });
  }

  /** One look at every registered card. Never overlaps itself; a failed read pushes nothing. */
  async function tick() {
    if (running || !sender.configured()) return { pushed: 0, ended: 0, skipped: true };
    running = true;
    const report = { pushed: 0, ended: 0, skipped: false };
    try {
      const now = clock();
      // Every registration, page by page in document order, so expiry and pushes reach all of them.
      const rows: { path: string; data: Record<string, unknown> }[] = [];
      for (let after: string | undefined; ;) {
        const page = await repo.queryEquals(LIVE_COLLECTION, {}, LIVE_PAGE_SIZE, after);
        rows.push(...page);
        if (page.length < LIVE_PAGE_SIZE) break;
        after = page[page.length - 1].path;
      }
      const cache = new Map<string, Promise<any>>();
      const once = <T>(key: string, read: () => Promise<T>): Promise<T> => {
        if (!cache.has(key)) cache.set(key, read().catch(() => undefined));
        return cache.get(key)!;
      };
      for (const { path, data } of rows) {
        const reg = data as Partial<LiveRegistration>;
        const created = Date.parse(str(reg.createdAt));
        if (!Number.isFinite(created) || now - created > LIVE_REGISTRATION_TTL_MS || !APNS_TOKEN_PATTERN.test(str(reg.token))) {
          // A registration forgotten for its age still has a card on the person's Lock Screen: end it first, with the same
          // immediate dismissal as every other end (the app ends its own card with `.immediate` too), so it is not left to go stale.
          // A token that is not a token cannot be reached, so that row is only removed. One try: the row goes either way.
          if (APNS_TOKEN_PATTERN.test(str(reg.token))) {
            const state: LiveCardState = { kind: 'session', english: reg.language === 'en', place: '', count: 0, done: 0, asOf: appleReferenceSeconds(now) };
            const result = await sender.sendLiveActivity(str(reg.token), { event: 'end', contentState: state as unknown as Record<string, unknown>, staleSeconds: 0, dismissAfterSeconds: 0 }).catch(() => null);
            if (result?.ok) report.ended++;
          }
          await repo.delete(path).catch(() => undefined);
          continue;
        }
        const root = `organizations/${str(reg.organizationId)}/competitions/${str(reg.competitionId)}`;
        const read = await once(`p:${root}/${str(reg.participantId)}`, () => repo.get(`${root}/participants/${str(reg.participantId)}`));
        // Only the registered person is followed: a document now carrying someone else's email ends the card.
        const participant = read && emailHash(read.email) !== str(reg.emailHash) ? null : read;
        const competitionDoc = await once(`c:${root}`, () => repo.get(root));
        const competition = competitionDoc === undefined ? undefined : ((competitionDoc as Rec | null)?.competition ?? competitionDoc ?? null);
        let committee: Rec | null | undefined = null;
        let committeeQueue: Rec[] | null | undefined = null;
        const committeeId = str((participant as Rec | null | undefined)?.assignedCommitteeId);
        const turnStatus = participant ? str(participant.status) : '';
        if (turnStatus === 'in_queue' || turnStatus === 'in_session') {
          if (ID.test(committeeId)) {
            const c = await once(`m:${root}/${committeeId}`, () => repo.get(`${root}/committees/${committeeId}`));
            committee = c ? { ...c, id: committeeId } : c;
            if (turnStatus === 'in_queue') {
              committeeQueue = await once(`q:${root}/${committeeId}`, () =>
                repo.queryEquals(`${root}/participants`, { assignedCommitteeId: committeeId, status: 'in_queue' }, 400)
                  .then(list => list.map(r => ({ ...r.data, id: r.path.split('/').pop() }))));
            }
          }
        }
        const plan = planQueueLivePush({
          participant: participant === undefined ? undefined : participant === null ? null : { ...participant, id: str(reg.participantId) },
          committee: committee === undefined ? undefined : committee,
          committeeQueue,
          competition: competition === undefined ? undefined : competition,
          english: reg.language === 'en',
          now,
        });
        if (!plan || plan.fingerprint === str(reg.lastFingerprint)) continue;
        // Claim before sending, so a second look while this one is in flight does not send the same state again. Only these two
        // fields are written, and only if the row still exists: a row removed meanwhile (unregister, account deletion) is never
        // brought back, and a token re-registered meanwhile is never overwritten. A row that is gone (or cannot be claimed) is skipped.
        try {
          await repo.patchFields(path, { lastFingerprint: plan.fingerprint, lastPushAt: new Date(now).toISOString() });
        } catch { continue; }
        const result = await sender.sendLiveActivity(str(reg.token), {
          event: plan.event, contentState: plan.state as unknown as Record<string, unknown>,
          staleSeconds: plan.staleSeconds, dismissAfterSeconds: 0,
        });
        if (result.skipped) continue;
        if (result.ok && plan.event === 'end') { report.ended++; await repo.delete(path).catch(() => undefined); continue; }
        if (result.ok) { report.pushed++; continue; }
        if (result.gone) { await repo.delete(path).catch(() => undefined); continue; }
        // Not delivered: forget the claim so the next look tries again.
        await repo.patchFields(path, { lastFingerprint: str(reg.lastFingerprint) }).catch(() => undefined);
        log(`[live-activity] ${crypto.createHash('sha256').update(str(reg.token)).digest('hex').slice(0, 8)} → ${result.status}${result.error ? ` ${result.error}` : ''}`);
      }
    } catch (error) {
      log(`[live-activity] look failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      running = false;
    }
    return report;
  }

  return { register, unregister, purgeUser, tick, configured: () => sender.configured() };
}
export type LiveActivityService = ReturnType<typeof createLiveActivityService>;

/** POST /api/live-activity/register and /unregister, for the signed-in participant only, rate-limited by the caller. */
export function registerLiveActivityRoutes(app: AppLike, deps: { requireParticipant: RequestHandler; rateLimit: RequestHandler; service: () => LiveActivityService | null }) {
  const identityOf = (req: any): LiveIdentity => {
    const id = req.mizanIdentity || {};
    return { uid: str(id.uid), email: id.email ? str(id.email) : undefined, organizationId: str(id.organizationId), competitionId: id.competitionId ? str(id.competitionId) : undefined };
  };
  const handle = (fn: (s: LiveActivityService, identity: LiveIdentity, body: Rec) => Promise<unknown>): RequestHandler => async (req, res) => {
    const service = deps.service();
    res.setHeader('Cache-Control', 'no-store');
    // No APNs key bound: nothing could ever be pushed, so nothing is stored either.
    if (!service || !service.configured()) return res.status(503).json({ code: 'LIVE_ACTIVITY_NOT_CONFIGURED' });
    const identity = identityOf(req);
    if (!identity.uid) return res.status(401).json({ code: 'IDENTITY_REQUIRED' });
    try { return res.json(await fn(service, identity, req.body || {})); } catch (error) {
      if (error instanceof LiveActivityError) return res.status(error.status).json({ code: error.code });
      return res.status(503).json({ code: 'LIVE_ACTIVITY_UNAVAILABLE' });
    }
  };
  // The limit comes after the session check, so it counts per participant (uid), not per shared hall Wi-Fi address.
  app.post('/api/live-activity/register', deps.requireParticipant, deps.rateLimit, handle((s, i, b) => s.register(i, b)));
  app.post('/api/live-activity/unregister', deps.requireParticipant, deps.rateLimit, handle((s, i, b) => s.unregister(i, b)));
}
