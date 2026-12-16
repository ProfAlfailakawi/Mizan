/**
 * تحديث بطاقة ميزان (Live Activity في تطبيق iOS) من الخادم عبر APNs، والتطبيق مغلق.
 *
 * ثلاثة طرق للتسجيل:
 *  1. بطاقة بدأها التطبيق: يسلّم توكن ActivityKit إلى الصفحة التي تملك جلسة Firebase فتسجّله بجلسة صاحبها
 *     (متسابق على وثيقته، أو محكّم على لجنته).
 *  2. بطاقة بدأها الخادم (push-to-start) حين يقترب دور المتسابق: تعود الصفاتُ برمز استلام عشوائي لمرّة،
 *     فيسجّل به التطبيق توكن البطاقة من غير WebView.
 *  3. إلغاء التسجيل من التطبيق مباشرة: من يملك التوكن نفسه يلغي تسجيله، ولا شيء غير ذلك.
 *
 * يُوقَظ الإرسال بأحداث Firestore وبمهمّة نبضٍ (server/live-activity-wake.ts). والقرار في
 * server/live-activity-plan.ts: قراءة فقط، لا مساس بالقرعة ولا التحكيم.
 *
 * المفتاح: متغيرات APNS_* نفسها التي يستعملها server/apns-push.ts. بغيابها لا يُرسل شيء ولا يُقرأ شيء.
 */
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import { APNS_TOKEN_PATTERN, type ApnsSender } from './apns-push';
import { mizanAndroidLiveData, type AndroidLiveFcmSender } from './live-activity-fcm';
import {
  START_WHEN_AHEAD, judgeSitsOn, liveAlert, liveRelevance, liveUrgent, planJudgeLivePush, planManagerLivePush, planQueueLivePush, startAlert,
  appleReferenceSeconds, type LiveCardState, type LivePlan,
} from './live-activity-plan';

export * from './live-activity-plan';

type AppLike = { get: (path: string, ...handlers: RequestHandler[]) => unknown; post: (path: string, ...handlers: RequestHandler[]) => unknown };

export const LIVE_COLLECTION = 'native_live_activities';
/** Push-to-start tokens, one per device. */
export const START_TOKEN_COLLECTION = 'native_live_start_tokens';
/** One remote start per device, participant and day. */
export const START_LEDGER_COLLECTION = 'native_live_starts';
/** What a server-started card may register itself with. */
export const CLAIM_COLLECTION = 'native_live_claims';
/** Devices of one person that may follow (a phone and an iPad, with room for a reinstall). */
export const MAX_LIVE_ACTIVITIES_PER_USER = 4;
/** A registration older than this is forgotten: no competition day keeps one person in a queue longer. */
export const LIVE_REGISTRATION_TTL_MS = 12 * 60 * 60 * 1000;
/** ActivityKit ends a card after eight hours; nothing is refreshed past that. */
export const LIVE_ACTIVITY_MAX_MS = 8 * 60 * 60 * 1000;
export const START_TOKEN_TTL_MS = 60 * 24 * 60 * 60 * 1000;
/** The in-request timer's look, when the instance happens to have CPU. */
export const LIVE_POLL_MS = 60_000;
/** An unchanged card is sent again after this long, so its stale date keeps moving. */
export const LIVE_HEARTBEAT_AFTER_MS = 4 * 60 * 1000;
/** Manager aggregates may read entire competitions. Refresh at most every two minutes per instance. */
export const MANAGER_REFRESH_MS = 2 * 60 * 1000;
const START_TOKEN_CACHE_MS = 60_000;

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const ACTIVITY_ID = /^[A-Za-z0-9-]{8,160}$/;
const FCM_TOKEN = /^[A-Za-z0-9_:-]{80,4096}$/;
const DEVICE_ID = /^[A-Za-z0-9-]{16,80}$/;
const CLAIM = /^[A-Za-z0-9_-]{20,64}$/;
const JUDGE_ROLES = ['judge', 'head_judge'];

type Rec = Record<string, any>;
const str = (v: unknown) => (v == null ? '' : String(v));
const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

// MARK: - Storage (server-only collections; firestore.rules deny every client)

export interface LiveRepo {
  get(path: string): Promise<Record<string, unknown> | null>;
  commitAtomically(input: { upserts?: Array<{ path: string; data: Record<string, unknown> }>; deletes?: string[] }): Promise<void>;
  /** Fails with FIRESTORE_CONFLICT when a document already exists. */
  createAtomically(documents: { path: string; data: Record<string, unknown> }[]): Promise<void>;
  delete(path: string): Promise<void>;
  /** Ordered by document path; `after` continues past that path (paging). */
  queryEquals(collectionPath: string, equals: Record<string, string | number | boolean>, limit?: number, after?: string): Promise<{ path: string; data: Record<string, unknown>; version?: string }[]>;
  /**
   * Writes only the named fields, and only if the document still exists (throws FIRESTORE_NOT_FOUND otherwise).
   * With `ifVersion` (the `version` a query returned) it also fails with FIRESTORE_CONFLICT when the document changed since.
   */
  patchFields(path: string, fields: Record<string, unknown>, ifVersion?: string): Promise<void>;
}

/** Registrations read per page by a look (it pages through all of them). */
export const LIVE_PAGE_SIZE = 300;

export type LiveIdentity = { uid: string; email?: string; role?: string; organizationId: string; competitionId?: string };
export type LiveRegistration = {
  uid: string; activityId: string; token: string; organizationId: string; competitionId: string; participantId: string;
  language: 'ar' | 'en'; createdAt: string; updatedAt: string; lastFingerprint: string; lastPushAt: string;
  /** sha256 of the participant document's email at registration: the card follows that person only. */
  emailHash: string;
  /** Judge cards: the committee they sat on at registration (membership is checked again at every look). */
  committeeId?: string;
  manager?: boolean;
  managerCheckedAt?: string;
  /** The app's version of the content state ("2" knows committee, total, session time and «تم اختبارك»). */
  v?: string;
  lastKind?: string;
  lastState?: string;
  /** Android uses a Firebase token; iOS remains the default for older registrations. */
  platform?: 'ios' | 'android';
  deviceIdHash?: string;
};

export type LiveChange = { organizationId: string; competitionId: string };

const emailHash = (email: unknown) => sha(str(email).trim().toLowerCase());

const docPath = (activityId: string) => `${LIVE_COLLECTION}/${sha(activityId)}`;
const startTokenPath = (deviceId: string) => `${START_TOKEN_COLLECTION}/${sha(deviceId)}`;
const ledgerPath = (deviceId: string, participantId: string, now: number) =>
  `${START_LEDGER_COLLECTION}/${sha(`${deviceId}|${participantId}|${new Date(now).toISOString().slice(0, 10)}`)}`;

export class LiveActivityError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
const invalid = () => new LiveActivityError(400, 'LIVE_ACTIVITY_INVALID');
const notYours = () => new LiveActivityError(403, 'LIVE_ACTIVITY_NOT_YOURS');

export function createLiveActivityService(deps: {
  repo: LiveRepo; sender: ApnsSender; androidSender?: AndroidLiveFcmSender; now?: () => number; log?: (msg: string) => void;
  /** The ids this signed-in account may appear under in a committee's `judgeIds` (empty: not a judge any more). */
  judgeKeys?: (uid: string) => string[];
  /** Revalidate the active competition-scoped manager grant on every push. */
  managerAllowed?: (uid: string, organizationId: string, competitionId: string) => boolean;
  /** Called after a card registers, so a heartbeat is booked even if nothing else changes (best effort). */
  onRegistered?: () => void;
  /** Android needs its first server-authored state immediately after the session-bound token is saved. */
  onAndroidRegistered?: () => void;
}) {
  const clock = deps.now || Date.now;
  const log = deps.log || (m => console.warn(m));
  const { repo, sender } = deps;
  const androidSender = deps.androidSender;
  const judgeKeys = deps.judgeKeys || ((uid: string) => [uid]);
  let running = false;
  const startTokenCache = new Map<string, { at: number; rows: { path: string; data: Record<string, unknown> }[] }>();
  const managerCountsCache = new Map<string, { at: number; participants: Rec[]; committees: Rec[] }>();

  const competitionRoot = (organizationId: string, competitionId: string) => `organizations/${organizationId}/competitions/${competitionId}`;

  async function queryAll(collection: string, equals: Record<string, string | number | boolean>) {
    const rows: { path: string; data: Record<string, unknown>; version?: string }[] = [];
    for (let after: string | undefined; ;) {
      const page = await repo.queryEquals(collection, equals, LIVE_PAGE_SIZE, after);
      rows.push(...page);
      if (page.length < LIVE_PAGE_SIZE) return rows;
      after = page[page.length - 1].path;
    }
  }
  const withIds = (rows: { path: string; data: Record<string, unknown> }[]): Rec[] => rows.map(r => ({ ...r.data, id: r.path.split('/').pop() }));

  async function ownParticipant(identity: LiveIdentity, organizationId: string, competitionId: string, participantId: string) {
    const email = str(identity.email).trim().toLowerCase();
    // Proof of ownership: the participant document of the signed-in person's own competition, with their own email.
    // One answer for «no such participant» and «someone else's»: nothing can be learnt by trying ids.
    const participant = await repo.get(`${competitionRoot(organizationId, competitionId)}/participants/${participantId}`);
    if (!email || !participant || str(participant.email).trim().toLowerCase() !== email) throw notYours();
    return { email, status: str(participant.status) };
  }

  async function store(row: LiveRegistration, existing: Record<string, unknown> | null, uid: string) {
    const path = docPath(row.activityId);
    // At most a few devices per person: the oldest registration gives way (a new phone, a reinstall).
    const mine = (await repo.queryEquals(LIVE_COLLECTION, { uid }, 50)).filter(r => r.path !== path)
      .sort((a, b) => str(a.data.updatedAt).localeCompare(str(b.data.updatedAt)));
    const drop = mine.slice(0, Math.max(0, mine.length - (MAX_LIVE_ACTIVITIES_PER_USER - 1))).map(r => r.path);
    const same = existing && str(existing.token) === row.token
      && str(existing.competitionId) === row.competitionId
      && str(existing.participantId) === row.participantId
      && str(existing.committeeId) === str(row.committeeId)
      && str(existing.platform || 'ios') === str(row.platform || 'ios');
    await repo.commitAtomically({
      upserts: [{ path, data: {
        ...row,
        createdAt: same ? str(existing!.createdAt) || row.createdAt : row.createdAt,
        // A new token has never been pushed to: forget the last state so the next look sends it. What the card showed
        // is kept either way, so «تفضّل الآن» alerts exactly once.
        lastFingerprint: same && str(existing!.language) === row.language ? str(existing!.lastFingerprint) : '',
        lastPushAt: existing ? str(existing.lastPushAt) : '',
        lastKind: str(existing?.lastKind) || row.lastKind || '',
        lastState: same ? str(existing!.lastState) : '',
      } }],
      deletes: drop,
    });
  }

  async function register(identity: LiveIdentity, body: Rec) {
    const token = str(body?.token).trim().toLowerCase();
    const activityId = str(body?.activityId).trim();
    const judge = JUDGE_ROLES.includes(str(identity.role));
    const manager = identity.role === 'comp_admin';
    const participantId = judge || manager ? '' : str(body?.participantId).trim();
    const competitionId = str(identity.competitionId || body?.competitionId).trim();
    const organizationId = str(identity.organizationId).trim();
    if (!APNS_TOKEN_PATTERN.test(token) || !ACTIVITY_ID.test(activityId) || !(judge || manager || ID.test(participantId)) || !ID.test(competitionId) || !ID.test(organizationId)) throw invalid();
    let email = '';
    let committeeId: string | undefined;
    // What the app's card shows as it registers, so a turn that comes before the first push still alerts.
    let shown = '';
    if (manager) {
      if (str(body?.v) !== '3' || !identity.competitionId || identity.competitionId !== competitionId ||
          (body?.competitionId && str(body.competitionId) !== competitionId) || !deps.managerAllowed?.(identity.uid, organizationId, competitionId)) throw notYours();
      const competition = await competitionOf(async (_key, read) => read(), competitionRoot(organizationId, competitionId));
      if (str(competition?.status) !== 'live') throw notYours();
      shown = 'manager';
    } else if (judge) {
      const keys = judgeKeys(identity.uid);
      const committees = withIds(await repo.queryEquals(`${competitionRoot(organizationId, competitionId)}/committees`, {}, 200));
      const mine = committees.filter(c => judgeSitsOn(c, keys));
      const committee = mine.find(c => str(c.status) === 'testing') || mine[0];
      if (!committee) throw notYours();
      committeeId = str(committee.id);
      shown = 'panel';
    } else {
      const own = await ownParticipant(identity, organizationId, competitionId, participantId);
      email = own.email;
      shown = own.status === 'in_queue' ? 'queue' : own.status === 'in_session' ? 'session' : '';
    }
    const existing = await repo.get(docPath(activityId));
    if (existing && str(existing.uid) !== identity.uid) throw notYours();
    const at = new Date(clock()).toISOString();
    await store({
      uid: identity.uid, activityId, token, organizationId, competitionId, participantId,
      language: body?.language === 'en' ? 'en' : 'ar', createdAt: at, updatedAt: at,
      lastFingerprint: '', lastPushAt: '', lastKind: shown, emailHash: emailHash(email),
      ...(committeeId ? { committeeId } : {}), ...(manager ? { manager: true, v: '3' } : str(body?.v) === '2' ? { v: '2' } : {}),
    }, existing, identity.uid);
    // This device has its card: the server does not start a second one today (also after «إخفاء»).
    const deviceId = str(body?.deviceId).trim();
    if (participantId && deviceId && deviceId.length <= 80) {
      await repo.createAtomically([{ path: ledgerPath(deviceId, participantId, clock()), data: { at } }]).catch(() => undefined);
    }
    deps.onRegistered?.();
    return { ok: true };
  }

  /** Android installs register their native token through the already authenticated follower session. */
  async function registerAndroid(identity: LiveIdentity, body: Rec) {
    if (!androidSender?.configured()) throw new LiveActivityError(503, 'LIVE_ACTIVITY_NOT_CONFIGURED');
    const token = str(body?.token).trim();
    const deviceId = str(body?.deviceId).trim();
    const judge = JUDGE_ROLES.includes(str(identity.role));
    const manager = identity.role === 'comp_admin';
    const participantId = judge || manager ? '' : str(body?.participantId).trim();
    const competitionId = str(identity.competitionId || body?.competitionId).trim();
    const organizationId = str(identity.organizationId).trim();
    if (!FCM_TOKEN.test(token) || !DEVICE_ID.test(deviceId) || !(judge || manager || ID.test(participantId))
        || !ID.test(competitionId) || !ID.test(organizationId)) throw invalid();
    let email = '';
    let committeeId: string | undefined;
    let shown = '';
    if (manager) {
      if (str(body?.v) !== '3' || !identity.competitionId || identity.competitionId !== competitionId ||
          (body?.competitionId && str(body.competitionId) !== competitionId) || !deps.managerAllowed?.(identity.uid, organizationId, competitionId)) throw notYours();
      const competition = await competitionOf(async (_key, read) => read(), competitionRoot(organizationId, competitionId));
      if (str(competition?.status) !== 'live') throw notYours();
      shown = 'manager';
    } else if (judge) {
      const keys = judgeKeys(identity.uid);
      const committees = withIds(await repo.queryEquals(`${competitionRoot(organizationId, competitionId)}/committees`, {}, 200));
      const committee = committees.find(c => str(c.status) === 'testing' && judgeSitsOn(c, keys))
        || committees.find(c => judgeSitsOn(c, keys));
      if (!committee) throw notYours();
      committeeId = str(committee.id);
      shown = 'panel';
    } else {
      const own = await ownParticipant(identity, organizationId, competitionId, participantId);
      email = own.email;
      shown = own.status === 'in_queue' ? 'queue' : own.status === 'in_session' ? 'session' : '';
      if (!shown) throw notYours();
    }
    const activityId = `android-${sha(`${identity.uid}|${deviceId}`).slice(0, 48)}`;
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (existing && str(existing.uid) !== identity.uid) throw notYours();
    const at = new Date(clock()).toISOString();
    await store({
      uid: identity.uid, activityId, token, organizationId, competitionId, participantId,
      language: body?.language === 'en' ? 'en' : 'ar', createdAt: at, updatedAt: at,
      lastFingerprint: '', lastPushAt: '', lastKind: shown, emailHash: emailHash(email),
      platform: 'android', deviceIdHash: sha(deviceId), ...(committeeId ? { committeeId } : {}), ...(manager ? { manager: true, v: '3' } : { v: '2' }),
    }, existing, identity.uid);
    deps.onAndroidRegistered?.();
    deps.onRegistered?.();
    return { ok: true };
  }

  async function unregisterAndroid(identity: LiveIdentity, body: Rec) {
    const deviceId = str(body?.deviceId).trim();
    if (!DEVICE_ID.test(deviceId)) throw invalid();
    const activityId = `android-${sha(`${identity.uid}|${deviceId}`).slice(0, 48)}`;
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (!existing || str(existing.uid) !== identity.uid || str(existing.platform) !== 'android'
        || str(existing.deviceIdHash) !== sha(deviceId)) return { ok: true, removed: 0 };
    await repo.delete(path);
    return { ok: true, removed: 1 };
  }

  /** A card the server started registers with the random claim carried in its own attributes. No session needed. */
  async function registerStarted(body: Rec) {
    const token = str(body?.token).trim().toLowerCase();
    const activityId = str(body?.activityId).trim();
    const claim = str(body?.claim).trim();
    if (!APNS_TOKEN_PATTERN.test(token) || !ACTIVITY_ID.test(activityId) || !CLAIM.test(claim)) throw invalid();
    const claimPath = `${CLAIM_COLLECTION}/${sha(claim)}`;
    const grant = await repo.get(claimPath);
    if (!grant || clock() - Date.parse(str(grant.createdAt)) > LIVE_REGISTRATION_TTL_MS) throw notYours();
    // One claim, one card: a rotated token of that same card is fine, another card is not.
    if (grant.activityId && str(grant.activityId) !== activityId) throw notYours();
    const existing = await repo.get(docPath(activityId));
    if (existing && str(existing.uid) !== str(grant.uid)) throw notYours();
    if (!grant.activityId) await repo.patchFields(claimPath, { activityId });
    const at = new Date(clock()).toISOString();
    await store({
      uid: str(grant.uid), activityId, token, organizationId: str(grant.organizationId), competitionId: str(grant.competitionId),
      participantId: str(grant.participantId), language: body?.language === 'en' ? 'en' : 'ar', createdAt: at, updatedAt: at,
      lastFingerprint: '', lastPushAt: '', emailHash: str(grant.emailHash), v: '2', lastKind: str(grant.kind),
    }, existing, str(grant.uid));
    deps.onRegistered?.();
    return { ok: true };
  }

  async function unregister(identity: LiveIdentity, body: Rec) {
    const activityId = str(body?.activityId).trim();
    if (!ACTIVITY_ID.test(activityId)) throw invalid();
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (!existing || str(existing.uid) !== identity.uid) return { ok: true, removed: 0 };
    await repo.delete(path);
    return { ok: true, removed: 1 };
  }

  /** From the app itself, in the background, with no session: whoever holds the token may end its pushes. */
  async function release(body: Rec) {
    const activityId = str(body?.activityId).trim();
    const token = str(body?.token).trim().toLowerCase();
    if (!ACTIVITY_ID.test(activityId) || !APNS_TOKEN_PATTERN.test(token)) throw invalid();
    const path = docPath(activityId);
    const existing = await repo.get(path);
    if (existing && str(existing.token) === token) await repo.delete(path);
    return { ok: true };
  }

  async function registerStartToken(identity: LiveIdentity, body: Rec) {
    if (identity.role && identity.role !== 'participant') throw notYours();
    const token = str(body?.token).trim().toLowerCase();
    const deviceId = str(body?.deviceId).trim();
    const participantId = str(body?.participantId).trim();
    const competitionId = str(identity.competitionId || body?.competitionId).trim();
    const organizationId = str(identity.organizationId).trim();
    if (!APNS_TOKEN_PATTERN.test(token) || !deviceId || deviceId.length > 80 || !ID.test(participantId) || !ID.test(competitionId) || !ID.test(organizationId)) throw invalid();
    const { email } = await ownParticipant(identity, organizationId, competitionId, participantId);
    const path = startTokenPath(deviceId);
    const mine = (await repo.queryEquals(START_TOKEN_COLLECTION, { uid: identity.uid }, 50)).filter(r => r.path !== path)
      .sort((a, b) => str(b.data.updatedAt).localeCompare(str(a.data.updatedAt)));
    await repo.commitAtomically({
      upserts: [{ path, data: {
        uid: identity.uid, token, deviceId, organizationId, competitionId, participantId, emailHash: emailHash(email),
        language: body?.language === 'en' ? 'en' : 'ar', os: Math.floor(Number(body?.os) || 0), updatedAt: new Date(clock()).toISOString(),
      } }],
      deletes: mine.slice(MAX_LIVE_ACTIVITIES_PER_USER - 1).map(r => r.path),
    });
    startTokenCache.clear();
    return { ok: true };
  }

  /** Whoever holds the token may end remote starts to it. The app does not always know its device id by then. */
  async function removeStartToken(body: Rec) {
    const token = str(body?.token).trim().toLowerCase();
    const deviceId = str(body?.deviceId).trim();
    if (!APNS_TOKEN_PATTERN.test(token) || deviceId.length > 80) throw invalid();
    const rows = deviceId
      ? [{ path: startTokenPath(deviceId), data: await repo.get(startTokenPath(deviceId)) }]
      : await repo.queryEquals(START_TOKEN_COLLECTION, { token }, 10);
    for (const row of rows) {
      if (row.data && str(row.data.token) === token) { await repo.delete(row.path); startTokenCache.clear(); }
    }
    return { ok: true };
  }

  /** Account deleted: nothing of the person stays. */
  async function purgeUser(uid: string) {
    const deletes: string[] = [];
    for (const collection of [LIVE_COLLECTION, START_TOKEN_COLLECTION, CLAIM_COLLECTION]) {
      deletes.push(...(await repo.queryEquals(collection, { uid }, 50)).map(r => r.path));
    }
    startTokenCache.clear();
    if (deletes.length) await repo.commitAtomically({ deletes });
  }

  type Once = <T>(key: string, read: () => Promise<T>) => Promise<T | undefined>;

  async function competitionOf(once: Once, root: string): Promise<Rec | null | undefined> {
    const doc = await once(`c:${root}`, () => repo.get(root));
    return doc === undefined ? undefined : ((doc as Rec | null)?.competition ?? doc ?? null);
  }

  async function planFor(once: Once, reg: Partial<LiveRegistration>, now: number): Promise<LivePlan | null> {
    const root = competitionRoot(str(reg.organizationId), str(reg.competitionId));
    const english = reg.language === 'en';
    if (reg.manager) {
      if (!deps.managerAllowed?.(str(reg.uid), str(reg.organizationId), str(reg.competitionId))) {
        const state: LiveCardState = { kind: 'session', english, place: '', count: 0, done: 0, asOf: appleReferenceSeconds(now) };
        return { event: 'end', state, staleSeconds: 0, fingerprint: 'end' };
      }
      const competition = await competitionOf(once, root);
      if (competition === undefined) return null;
      if (!competition || str(competition.status) !== 'live') {
        return planManagerLivePush({ competition, participants: [], committees: [], english, now });
      }
      const counts = await once(`manager:${root}`, async () => {
        const cached = managerCountsCache.get(root);
        if (cached && now - cached.at < MANAGER_REFRESH_MS) return cached;
        const [participants, committees] = await Promise.all([
          queryAll(`${root}/participants`, {}).then(rows => rows.map(r => ({ status: str(r.data.status) }))),
          queryAll(`${root}/committees`, {}).then(rows => rows.map(r => ({ status: str(r.data.status) }))),
        ]);
        const entry = { at: now, participants, committees };
        if (managerCountsCache.size >= 256) managerCountsCache.delete(managerCountsCache.keys().next().value!);
        managerCountsCache.set(root, entry);
        return entry;
      }) as { at: number; participants: Rec[]; committees: Rec[] } | undefined;
      if (!counts) return null;
      return planManagerLivePush({ competition, ...counts, english, now });
    }
    if (reg.committeeId) {
      const id = str(reg.committeeId);
      const doc = await once(`m:${root}/${id}`, () => repo.get(`${root}/committees/${id}`));
      const members = await once(`a:${root}/${id}`, () => queryAll(`${root}/participants`, { assignedCommitteeId: id }).then(withIds));
      return planJudgeLivePush({
        committee: doc ? { ...(doc as Rec), id } : doc as null | undefined, members,
        competition: await competitionOf(once, root), judgeKeys: judgeKeys(str(reg.uid)), english, now,
      });
    }
    const read = await once(`p:${root}/${str(reg.participantId)}`, () => repo.get(`${root}/participants/${str(reg.participantId)}`)) as Rec | null | undefined;
    // Only the registered person is followed: a document now carrying someone else's email ends the card.
    const participant = read && emailHash(read.email) !== str(reg.emailHash) ? null : read;
    const competition = await competitionOf(once, root);
    let committee: Rec | null | undefined = null;
    let committeeQueue: Rec[] | null | undefined = null;
    const committeeId = str(participant?.assignedCommitteeId);
    const turnStatus = participant ? str(participant.status) : '';
    if (turnStatus === 'in_queue' || turnStatus === 'in_session') {
      if (ID.test(committeeId)) {
        const c = await once(`m:${root}/${committeeId}`, () => repo.get(`${root}/committees/${committeeId}`)) as Rec | null | undefined;
        committee = c ? { ...c, id: committeeId } : c;
        if (turnStatus === 'in_queue') {
          committeeQueue = await once(`q:${root}/${committeeId}`, () =>
            repo.queryEquals(`${root}/participants`, { assignedCommitteeId: committeeId, status: 'in_queue' }, 400).then(withIds));
        }
      }
    }
    return planQueueLivePush({
      participant: participant === undefined ? undefined : participant === null ? null : { ...participant, id: str(reg.participantId) },
      committee, committeeQueue, competition, english, now, v2: reg.v === '2', lastKind: str(reg.lastKind),
    });
  }

  const parseState = (v: unknown): LiveCardState | null => { try { return JSON.parse(str(v)) as LiveCardState; } catch { return null; } };

  /** One registered card: send what changed, or the same state again before it goes stale. */
  async function look(once: Once, path: string, data: Record<string, unknown>, now: number, report: LiveReport, version?: string) {
    const reg = data as Partial<LiveRegistration>;
    const android = str(reg.platform) === 'android';
    if (android && !androidSender?.configured()) { report.alive++; return; }
    const tokenValid = android ? FCM_TOKEN.test(str(reg.token)) : APNS_TOKEN_PATTERN.test(str(reg.token));
    const created = Date.parse(str(reg.createdAt));
    if (!Number.isFinite(created) || now - created > LIVE_REGISTRATION_TTL_MS || !tokenValid) {
      // A registration forgotten for its age still has a card on the person's Lock Screen: end it first, so it is not
      // left to go stale. A token that is not a token cannot be reached, so that row is only removed. One try.
      if (!android && APNS_TOKEN_PATTERN.test(str(reg.token))) {
        const state: LiveCardState = { kind: 'session', english: reg.language === 'en', place: '', count: 0, done: 0, asOf: appleReferenceSeconds(now) };
        const result = await sender.sendLiveActivity(str(reg.token), { event: 'end', contentState: state as unknown as Record<string, unknown>, staleSeconds: 0, dismissAfterSeconds: 0 }).catch(() => null);
        if (result?.ok) report.ended++;
      } else if (android && FCM_TOKEN.test(str(reg.token)) && androidSender?.configured()) {
        const state: LiveCardState = { kind: 'session', english: reg.language === 'en', place: '', count: 0, done: 0, asOf: appleReferenceSeconds(now) };
        const plan: LivePlan = { event: 'end', state, staleSeconds: 0, fingerprint: 'end' };
        await androidSender.send({ token: str(reg.token), data: mizanAndroidLiveData({ plan, uid: str(reg.uid), competitionId: str(reg.competitionId), participantId: str(reg.participantId), committeeId: str(reg.committeeId), now }), android: { priority: 'high', ttl: 30_000, collapseKey: 'mizan-live' } }).catch(() => undefined);
      }
      await repo.delete(path).catch(() => undefined);
      return;
    }
    // Revocation and competition closure bypass the throttle. Grants are checked on every look.
    if (reg.manager && deps.managerAllowed?.(str(reg.uid), str(reg.organizationId), str(reg.competitionId))) {
      const checked = Date.parse(str(reg.managerCheckedAt));
      if (Number.isFinite(checked) && now >= checked && now - checked < MANAGER_REFRESH_MS) {
        const competition = await competitionOf(once, competitionRoot(str(reg.organizationId), str(reg.competitionId)));
        if (competition === undefined) return;
        if (competition && str(competition.status) === 'live') { report.alive++; return; }
      }
    }
    let plan = await planFor(once, reg, now);
    if (!plan) return;
    const lastKind = str(reg.lastKind);
    let heartbeat = false;
    if (plan.fingerprint === str(reg.lastFingerprint)) {
      const last = Date.parse(str(reg.lastPushAt));
      if (plan.event !== 'update' || !Number.isFinite(last) || now - last < LIVE_HEARTBEAT_AFTER_MS || now - created > LIVE_ACTIVITY_MAX_MS) {
        if (reg.manager && plan.event === 'update') {
          await repo.patchFields(path, { managerCheckedAt: new Date(now).toISOString() }, version).catch(() => undefined);
        }
        if (now - created <= LIVE_ACTIVITY_MAX_MS) report.alive++;
        return;
      }
      // The same words again with a fresh reading time; the countdown is not restarted.
      const previous = parseState(reg.lastState);
      if (previous) plan = { ...plan, state: { ...previous, asOf: plan.state.asOf } };
      heartbeat = true;
    }
    const last = parseState(reg.lastState);
    const urgent = !heartbeat && liveUrgent(plan, lastKind, last?.count ?? -1);
    const alert = heartbeat ? undefined : liveAlert(plan, lastKind);
    // Claim before sending, so a second look while this one is in flight does not send the same state again. The row is
    // written only if it still exists: a row removed meanwhile (unregister, account deletion) is never brought back, and
    // a token re-registered meanwhile is never overwritten. A row that is gone (or cannot be claimed) is skipped.
    // The claim also holds only if the row is still the one this look read: `running` guards one process, but two instances
    // (or two revisions while one rolls out) can read the same row; the second one's write then fails and it sends nothing.
    try {
      await repo.patchFields(path, { lastFingerprint: plan.fingerprint, lastPushAt: new Date(now).toISOString(), lastKind: plan.state.kind, lastState: JSON.stringify(plan.state), ...(reg.manager ? { managerCheckedAt: new Date(now).toISOString() } : {}) }, version);
    } catch (error) {
      // Another instance claimed this change, or the row is gone: nothing to do. Anything else is a failure to see.
      const code = error instanceof Error ? error.message : String(error);
      if (code === 'FIRESTORE_CONFLICT') { report.conflicts++; report.alive++; return; }
      if (code === 'FIRESTORE_NOT_FOUND') return;
      report.claimFailed++; report.alive++;
      log(`[live-activity] claim failed: ${code.slice(0, 80)}`);
      return;
    }
    const result: { skipped?: boolean; ok?: boolean; gone?: boolean; status?: number; error?: string } = android
      ? (!androidSender?.configured() ? { skipped: true } : await androidSender.send({
          token: str(reg.token), data: mizanAndroidLiveData({ plan, uid: str(reg.uid), competitionId: str(reg.competitionId), participantId: str(reg.participantId), committeeId: str(reg.committeeId), now }),
          android: { priority: 'high', ttl: Math.max(1_000, Math.min(30 * 60_000, (plan.staleSeconds || plan.dismissAfterSeconds || 1) * 1000)), collapseKey: 'mizan-live' },
        }).then(value => ({ ...value, status: value.ok ? 200 : 500 })))
      : await sender.sendLiveActivity(str(reg.token), {
          event: plan.event, contentState: plan.state as unknown as Record<string, unknown>,
          staleSeconds: plan.staleSeconds, dismissAfterSeconds: plan.dismissAfterSeconds || 0,
          urgent, ...(plan.event === 'update' ? { relevance: liveRelevance(plan.state) } : {}), ...(alert ? { alert } : {}),
        });
    if (result.skipped) return;
    if (result.ok && plan.event === 'end') { report.ended++; await repo.delete(path).catch(() => undefined); return; }
    if (result.ok) { report.pushed++; report.alive++; return; }
    if (result.gone) { await repo.delete(path).catch(() => undefined); return; }
    // Not delivered: forget the claim so the next look tries again.
    await repo.patchFields(path, { lastFingerprint: str(reg.lastFingerprint), lastPushAt: str(reg.lastPushAt), lastKind, lastState: str(reg.lastState), ...(reg.manager ? { managerCheckedAt: str(reg.managerCheckedAt) } : {}) }).catch(() => undefined);
    report.alive++;
    log(`[live-activity] ${sha(str(reg.token)).slice(0, 8)} → ${result.status}${result.error ? ` ${result.error}` : ''}`);
  }

  /** Opens the card on the devices of participants of a changed competition whose turn is near. */
  async function startNearTurns(once: Once, change: LiveChange, registered: { path: string; data: Record<string, unknown> }[], now: number, report: LiveReport) {
    const root = competitionRoot(change.organizationId, change.competitionId);
    let cached = startTokenCache.get(root);
    if (!cached || now - cached.at > START_TOKEN_CACHE_MS) {
      cached = { at: now, rows: await queryAll(START_TOKEN_COLLECTION, { competitionId: change.competitionId, organizationId: change.organizationId }) };
      startTokenCache.set(root, cached);
    }
    if (!cached.rows.length) return;
    const competition = await competitionOf(once, root);
    if (!competition || (str(competition.status) && str(competition.status) !== 'live')) return;
    const inSession = await once(`s:${root}`, () => queryAll(`${root}/participants`, { status: 'in_session' }).then(withIds));
    const inQueue = await once(`w:${root}`, () => queryAll(`${root}/participants`, { status: 'in_queue' }).then(withIds));
    if (!inSession || !inQueue) return;
    const near = new Map([...inSession, ...inQueue].map(p => [str(p.id), p]));
    for (const row of cached.rows) {
      const device = row.data as Rec;
      if (now - Date.parse(str(device.updatedAt)) > START_TOKEN_TTL_MS) { await repo.delete(row.path).catch(() => undefined); startTokenCache.delete(root); continue; }
      const participant = near.get(str(device.participantId));
      if (!participant || emailHash(participant.email) !== str(device.emailHash)) continue;
      // A card is already followed for this person.
      if (registered.some(r => str(r.data.uid) === str(device.uid) && str(r.data.participantId) === str(device.participantId))) continue;
      const committeeId = str(participant.assignedCommitteeId);
      if (!ID.test(committeeId)) continue;
      const c = await once(`m:${root}/${committeeId}`, () => repo.get(`${root}/committees/${committeeId}`)) as Rec | null | undefined;
      if (!c) continue;
      const plan = planQueueLivePush({
        participant, committee: { ...c, id: committeeId },
        committeeQueue: inQueue.filter(p => str(p.assignedCommitteeId) === committeeId),
        competition, english: device.language === 'en', now, v2: true,
      });
      if (!plan || plan.event !== 'update' || (plan.state.kind === 'queue' && plan.state.count > START_WHEN_AHEAD)) continue;
      const ledger = ledgerPath(str(device.deviceId), str(device.participantId), now);
      try { await repo.createAtomically([{ path: ledger, data: { at: new Date(now).toISOString() } }]); } catch { continue; }
      const claim = crypto.randomBytes(24).toString('base64url');
      const claimPath = `${CLAIM_COLLECTION}/${sha(claim)}`;
      let sent = false;
      try {
        await repo.createAtomically([{ path: claimPath, data: {
          uid: str(device.uid), organizationId: change.organizationId, competitionId: change.competitionId,
          participantId: str(device.participantId), emailHash: str(device.emailHash), kind: plan.state.kind, createdAt: new Date(now).toISOString(),
        } }]);
        const result = await sender.sendLiveActivity(str(device.token), {
          event: 'start', contentState: plan.state as unknown as Record<string, unknown>, staleSeconds: plan.staleSeconds,
          relevance: liveRelevance(plan.state), alert: startAlert(plan.state),
          start: { attributesType: 'MizanLiveAttributes', attributes: { role: 'participant', key: `participant:${str(device.participantId)}`, claim }, pushToken: Number(device.os) >= 18 },
        });
        sent = result.ok;
        if (result.ok) { report.started++; report.alive++; }
        else if (result.gone) { await repo.delete(row.path).catch(() => undefined); startTokenCache.delete(root); }
        else if (!result.skipped) log(`[live-activity] start ${sha(str(device.token)).slice(0, 8)} → ${result.status}${result.error ? ` ${result.error}` : ''}`);
      } finally {
        // Nothing went out: a later event may try again.
        if (!sent) await repo.commitAtomically({ deletes: [ledger, claimPath] }).catch(() => undefined);
      }
    }
  }

  /**
   * One look at every registered card, and, for the competitions that changed, remote starts. Never overlaps itself;
   * a failed read pushes nothing. `alive` counts cards that still need heartbeats.
   */
  async function tick(options: { changes?: LiveChange[]; only?: boolean } = {}): Promise<LiveReport> {
    const report: LiveReport = { pushed: 0, ended: 0, started: 0, alive: 0, skipped: false, conflicts: 0, claimFailed: 0 };
    if (running || !(sender.configured() || androidSender?.configured())) return { ...report, skipped: true };
    running = true;
    try {
      const now = clock();
      let rows = await queryAll(LIVE_COLLECTION, {});
      // A Firestore event concerns one competition: only its cards are read again. The heartbeat looks at all of them.
      if (options.only && options.changes?.length) {
        const wanted = new Set(options.changes.map(c => `${c.organizationId}/${c.competitionId}`));
        rows = rows.filter(r => wanted.has(`${str(r.data.organizationId)}/${str(r.data.competitionId)}`) || !ID.test(str(r.data.competitionId)));
      }
      const cache = new Map<string, Promise<any>>();
      const once: Once = (key, read) => {
        if (!cache.has(key)) cache.set(key, read().catch(() => undefined));
        return cache.get(key)!;
      };
      for (const { path, data, version } of rows) {
        // One card's failure never holds the others back.
        try { await look(once, path, data, now, report, version); } catch (error) { log(`[live-activity] card failed: ${error instanceof Error ? error.message : String(error)}`); }
      }
      for (const change of options.changes || []) {
        try { await startNearTurns(once, change, rows, now, report); } catch (error) { log(`[live-activity] start failed: ${error instanceof Error ? error.message : String(error)}`); }
      }
    } catch (error) {
      log(`[live-activity] look failed: ${error instanceof Error ? error.message : String(error)}`);
      report.failed = true;
    } finally {
      running = false;
    }
    return report;
  }

  /** Claims older than a competition day and yesterday's start marks, a page at a time (called by the heartbeat). */
  async function sweepClaims() {
    const stale = async (collection: string, field: string, ttl: number) =>
      (await repo.queryEquals(collection, {}, 100)).filter(r => !(clock() - Date.parse(str(r.data[field])) <= ttl)).map(r => r.path);
    const deletes = [...await stale(CLAIM_COLLECTION, 'createdAt', LIVE_REGISTRATION_TTL_MS), ...await stale(START_LEDGER_COLLECTION, 'at', 2 * 24 * 60 * 60 * 1000)];
    if (deletes.length) await repo.commitAtomically({ deletes });
  }

  return { register, registerAndroid, unregisterAndroid, registerStarted, unregister, release, registerStartToken, removeStartToken, purgeUser, sweepClaims, tick, androidConfigured: () => !!androidSender?.configured(), configured: () => sender.configured() || !!androidSender?.configured() };
}
/** `conflicts`: cards another instance had already claimed. `claimFailed`: claims that failed for any other reason (a persistent count means no pushes are going out). */
export type LiveReport = { pushed: number; ended: number; started: number; alive: number; skipped: boolean; failed?: boolean; conflicts: number; claimFailed: number };
export type LiveActivityService = ReturnType<typeof createLiveActivityService>;

/**
 * The page's routes (`register`, `unregister`, `start-token`) need the person's session; the app's own background
 * routes (`release`, `register-started`, `start-token/release`) need the secret they carry. Both are rate-limited.
 */
export function registerLiveActivityRoutes(app: AppLike, deps: {
  requireFollower: RequestHandler; rateLimit: RequestHandler; openRateLimit: RequestHandler; service: () => LiveActivityService | null;
}) {
  const identityOf = (req: any): LiveIdentity => {
    const id = req.mizanIdentity || {};
    return { uid: str(id.uid), email: id.email ? str(id.email) : undefined, role: str(id.role), organizationId: str(id.organizationId), competitionId: id.competitionId ? str(id.competitionId) : undefined };
  };
  const handle = (fn: (s: LiveActivityService, req: any) => Promise<unknown>, requiresConfigured = true): RequestHandler => async (req, res) => {
    const service = deps.service();
    res.setHeader('Cache-Control', 'no-store');
    // A disabled provider stores no new activity; Android unregister remains available for cleanup.
    if (!service || (requiresConfigured && !service.configured())) return res.status(503).json({ code: 'LIVE_ACTIVITY_NOT_CONFIGURED' });
    try { return res.json(await fn(service, req)); } catch (error) {
      if (error instanceof LiveActivityError) return res.status(error.status).json({ code: error.code });
      return res.status(503).json({ code: 'LIVE_ACTIVITY_UNAVAILABLE' });
    }
  };
  const session = (fn: (s: LiveActivityService, identity: LiveIdentity, body: Rec) => Promise<unknown>, requiresConfigured = true) => handle((s, req) => {
    const identity = identityOf(req);
    if (!identity.uid) throw new LiveActivityError(401, 'IDENTITY_REQUIRED');
    return fn(s, identity, req.body || {});
  }, requiresConfigured);
  app.get('/api/live-activity/android/status', deps.requireFollower, (req: any, res: any) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = req.mizanIdentity || {};
    if (!str(id.uid)) return res.status(401).json({ code: 'IDENTITY_REQUIRED' });
    return res.json({ enabled: !!deps.service()?.androidConfigured() });
  });
  // The limit comes after the session check, so it counts per person (uid), not per shared hall Wi-Fi address.
  app.post('/api/live-activity/register', deps.requireFollower, deps.rateLimit, session((s, i, b) => s.register(i, b)));
  app.post('/api/live-activity/android/register', deps.requireFollower, deps.rateLimit, session((s, i, b) => s.registerAndroid(i, b), false));
  app.post('/api/live-activity/android/unregister', deps.requireFollower, deps.rateLimit, session((s, i, b) => s.unregisterAndroid(i, b), false));
  app.post('/api/live-activity/unregister', deps.requireFollower, deps.rateLimit, session((s, i, b) => s.unregister(i, b)));
  app.post('/api/live-activity/start-token', deps.requireFollower, deps.rateLimit, session((s, i, b) => s.registerStartToken(i, b)));
  app.post('/api/live-activity/register-started', deps.openRateLimit, handle((s, req) => s.registerStarted(req.body || {})));
  app.post('/api/live-activity/release', deps.openRateLimit, handle((s, req) => s.release(req.body || {})));
  app.post('/api/live-activity/start-token/release', deps.openRateLimit, handle((s, req) => s.removeStartToken(req.body || {})));
}
