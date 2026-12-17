/**
 * Mizan's half of the Home Screen widgets (apple/GlanceKit, src/lib/widgetGlance.ts): whose reading a key opens, what it says,
 * and who is told that it changed.
 *
 * Read only. Nothing here changes a draw, a queue, a score or an appeal. The reading holds a competition, a turn, a committee and
 * a hall: never a person's name, a queue number, a question, a score, a result or a rank. The words and numbers of a running turn
 * are the Live Activity card's own (server/live-activity-plan.ts), so the two never disagree.
 *
 * It costs no new reads of the competition: a reading is made only from what the Live Activity tick has just loaded
 * (server/tick-cache.ts). What the tick has not read is not answered, and the phone keeps what it has. Only participants get a
 * key; judges' and managers' readings would need whole-collection reads, so their widgets show what the app writes.
 *
 * Access is checked again at every read. WIDGET_GLANCE=off and WIDGET_PUSH=off turn the reading or the pushes off.
 */
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import {
  createGlance, createOwnerDispatch, glanceBearer, glanceFcmSender, glanceHash, glanceSha, validApnsToken, validFcmToken,
  type GlancePushResult, type GlanceRecord, type GlanceStore,
} from '../src/lib/widgetGlance';
import { planQueueLivePush } from './live-activity-plan';
import type { LiveRepo } from './live-activity-push';
import type { TickCache } from './tick-cache';

type Rec = Record<string, any>;
const str = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const APPLE_EPOCH = 978_307_200;

export const WIDGET_KEY_COLLECTION = 'native_widget_keys';
/** The list of who holds a key is renewed this often; a phone that enrolls on this instance is added at once. */
const HOLDERS_TTL_MS = 30 * 60 * 1000;
const FINISHED = ['tested', 'certified', 'appealed'];

export function firestoreRestGlanceStore(repo: LiveRepo): GlanceStore {
  const path = (id: string) => `${WIDGET_KEY_COLLECTION}/${id}`;
  return {
    get: async (id) => (await repo.get(path(id))) as GlanceRecord | null,
    set: async (id, value) => { await repo.commitAtomically({ upserts: [{ path: path(id), data: value as unknown as Rec }] }); },
    patch: async (id, value) => {
      try { await repo.patchFields(path(id), value as Rec); } catch (error) { if ((error as Error).message !== 'FIRESTORE_NOT_FOUND') throw error; }
    },
    remove: async (id) => { await repo.delete(path(id)); },
    byOwner: async (owner) => (await repo.queryEquals(WIDGET_KEY_COLLECTION, { owner }, 50))
      .map((row) => ({ id: row.path.split('/').pop()!, record: row.data as unknown as GlanceRecord })),
  };
}

export type WidgetScope = { role: string; organizationId: string; competitionId: string; participantId: string; emailHash: string };
export type WidgetAccess = {
  /** The role this account still holds here; '' when it was withdrawn, suspended or its organisation stopped. */
  roleNow(uid: string, scope: WidgetScope): string;
  /** This account's governed grant in that competition; null: governed, but holds none there; undefined: not governed. */
  grantFor(uid: string, competitionId: string): { role: string; organizationId: string } | null | undefined;
};

export type WidgetReading = {
  english: boolean; role: string; phase: 'idle' | 'queue' | 'session' | 'done'; competition: string;
  status?: string; ahead?: number; expectedAt?: number; committee?: string; hall?: string;
  day?: number; days?: number; startDate?: string; slot?: string;
};

const STATUS: Record<string, [string, string]> = {
  submitted: ['طلبك قيد المراجعة', 'Under review'], under_review: ['طلبك قيد المراجعة', 'Under review'],
  approved: ['مقبول', 'Accepted'], checked_in: ['سجّلت حضورك', 'Checked in'],
};

export class NotLoaded extends Error { constructor() { super('WIDGET_NOT_LOADED'); } }
const loaded = <T>(value: T | undefined): T => { if (value === undefined) throw new NotLoaded(); return value; };

/** The reading; null when there is nothing to show; 'refused' when this person may no longer see it. Never reads: throws NotLoaded. */
export function widgetReading(cache: TickCache, access: WidgetAccess, record: Pick<GlanceRecord, 'owner' | 'language' | 'scope'>, now: number): WidgetReading | null | 'refused' {
  let scope: WidgetScope;
  try { scope = JSON.parse(str(record.scope)) as WidgetScope; } catch { return 'refused'; }
  // Checked before anything else, so a withdrawn role stops at once, read or not.
  if (scope?.role !== 'participant' || access.roleNow(record.owner, scope) !== 'participant') return 'refused';
  const english = record.language === 'en';
  const root = `organizations/${scope.organizationId}/competitions/${scope.competitionId}`;
  const me = loaded(cache.doc(`${root}/participants/${scope.participantId}`));
  // The document must still be this person's own.
  if (!me || sha(str(me.email).trim().toLowerCase()) !== scope.emailHash) return 'refused';
  const doc = loaded(cache.doc(root));
  const competition = (doc?.competition ?? doc) as Rec | null;
  if (!competition) return null;
  const committeeId = str(me.assignedCommitteeId);
  const committee = ID.test(committeeId) ? loaded(cache.doc(`${root}/committees/${committeeId}`)) : null;
  const status = str(competition.status);
  const running = !status || status === 'live';
  const name = (c: Rec | null) => str(english ? c?.name || c?.nameArabic : c?.nameArabic || c?.name).slice(0, 80);
  const out: WidgetReading = { english, role: 'participant', phase: 'idle', competition: name(competition) };
  const day = num(competition.currentDay), days = num(competition.totalDays);
  if (status === 'live' && day > 0 && days > 0) Object.assign(out, { day, days });
  if (/^\d{4}-\d{2}-\d{2}/.test(str(competition.startDate))) out.startDate = str(competition.startDate).slice(0, 10);
  const put = (key: 'committee' | 'hall' | 'slot' | 'status', value: string) => { if (value) out[key] = value; };
  put('committee', name(committee));
  put('hall', str(committee?.venueHall || competition.venueName).slice(0, 60));
  put('slot', str(me.arrivalSlot).slice(0, 40));
  const turn = str(me.status);
  if (running && turn === 'in_session') out.phase = 'session';
  else if (running && turn === 'in_queue') {
    const plan = planQueueLivePush({
      participant: { ...me, id: scope.participantId }, committee: committee && { ...committee, id: committeeId },
      committeeQueue: committee ? loaded(cache.queue(root, committeeId)) : [], competition, english, now, v2: true,
    });
    if (!plan || plan.state.kind !== 'queue') throw new NotLoaded();
    out.phase = 'queue';
    out.ahead = plan.state.count;
    // To the next five minutes: the same turn reads the same, so a phone is not woken by the clock alone.
    if (plan.state.expected) out.expectedAt = Math.ceil((plan.state.expected + APPLE_EPOCH) / 300) * 300;
  } else if (FINISHED.includes(turn)) out.phase = 'done';
  else put('status', STATUS[turn]?.[english ? 1 : 0] ?? '');
  return out;
}

/** A moment that should not wait the ordinary gap between two refreshes. */
export const urgentReading = (r: WidgetReading | null) => !!r && (r.phase === 'session' || (r.phase === 'queue' && (r.ahead ?? 9) <= 2));

export type WidgetIdentity = { uid: string; email?: string; role: string; organizationId: string; competitionId?: string };

/** The Android refresh over the free Firebase project the Live Activity uses, loaded on first send. */
export function createWidgetFcmSender(env: () => Record<string, string | undefined> = () => process.env): (token: string) => Promise<GlancePushResult> {
  return async (token) => {
    const projectId = env().FIREBASE_PROJECT_ID || env().GOOGLE_CLOUD_PROJECT;
    if (!projectId) return { sent: false, reason: 'FCM_NOT_CONFIGURED' };
    const appModule = await import('firebase-admin/app');
    const { getMessaging } = await import('firebase-admin/messaging');
    const app = appModule.getApps().find((x) => x.options.projectId === projectId)
      || appModule.initializeApp({ credential: appModule.applicationDefault(), projectId }, `mizan-live-${projectId}`);
    return glanceFcmSender(() => getMessaging(app))(token);
  };
}

export function createWidgets(deps: {
  repo: LiveRepo; cache: TickCache; access: WidgetAccess; send(kind: 'widgets' | 'background', token: string): Promise<GlancePushResult>;
  sendFcm?(token: string): Promise<GlancePushResult>;
  now?: () => number; env?: Record<string, string | undefined>;
}) {
  const now = deps.now ?? Date.now;
  const env = deps.env ?? process.env;
  const { repo, cache, access } = deps;
  const base = firestoreRestGlanceStore(repo);

  /** Who holds which key: read once and renewed every half hour, and kept in step with this instance's own writes. */
  let index: Map<string, GlanceRecord> | null = null;
  let indexAt = 0;
  async function keys() {
    if (index && now() - indexAt <= HOLDERS_TTL_MS) return index;
    const next = new Map<string, GlanceRecord>();
    for (let after: string | undefined; ;) {
      const page = await repo.queryEquals(WIDGET_KEY_COLLECTION, {}, 300, after);
      for (const row of page) next.set(row.path.split('/').pop()!, row.data as unknown as GlanceRecord);
      if (page.length < 300) break;
      after = page[page.length - 1].path;
    }
    index = next; indexAt = now();
    return next;
  }
  const store: GlanceStore = {
    ...base,
    set: async (id, value) => { await base.set(id, value); index?.set(id, value); },
    patch: async (id, value) => { await base.patch(id, value); const known = index?.get(id); if (known) index!.set(id, { ...known, ...value }); },
    remove: async (id) => { await base.remove(id); index?.delete(id); },
  };
  const switches = { readingOn: () => env.WIDGET_GLANCE !== 'off', pushOn: () => env.WIDGET_PUSH !== 'off' };
  const glance = createGlance({ store, send: deps.send, sendFcm: deps.sendFcm, now, read: async (record) => widgetReading(cache, access, record, now()), ...switches });

  /** One pass over a change: each reading is made once, however many devices share it, and no key is queried again. */
  const pass = new Map<string, WidgetReading | null | 'refused'>();
  const same = (record: GlanceRecord) => `${record.owner}|${record.language}|${record.scope}`;
  const notifier = createGlance({
    store: {
      ...store,
      byOwner: async (owner) => [...(index ?? [])].filter(([, r]) => r.owner === owner && pass.has(same(r))).map(([id, record]) => ({ id, record })),
    },
    send: deps.send, sendFcm: deps.sendFcm, now, read: async (record) => pass.get(same(record))!, ...switches,
  });
  const urgent = new Set<string>();
  const dispatch = createOwnerDispatch({
    owners: async () => [...new Set([...(await keys()).values()].map((r) => r.owner))],
    changed: (owner) => notifier.changed(owner, { urgent: urgent.has(owner) }),
    now,
  });

  return {
    async enroll(identity: WidgetIdentity, body: Rec) {
      const asked = str(body?.competitionId).trim();
      const competitionId = asked || str(identity.competitionId).trim();
      const participantId = str(body?.participantId).trim();
      if (!identity.uid || !ID.test(competitionId) || !ID.test(participantId)) return { status: 400 };
      // The competition asked for is this account's own: its grant there, with that grant's role.
      const grant = access.grantFor(identity.uid, competitionId);
      if (grant === null) return { status: 403 };
      const role = grant ? grant.role : str(identity.role);
      const organizationId = str(grant ? grant.organizationId : identity.organizationId).trim();
      if (role !== 'participant' || !ID.test(organizationId)) return { status: 403 };
      const email = str(identity.email).trim().toLowerCase();
      // The one read this adds: the person's own registration, once a week per device.
      const me = await cache.repo.get(`organizations/${organizationId}/competitions/${competitionId}/participants/${participantId}`) as Rec | null;
      if (!email || !me || str(me.email).trim().toLowerCase() !== email) return { status: 403 };
      const scope: WidgetScope = { role, organizationId, competitionId, participantId, emailHash: sha(email) };
      if (access.roleNow(identity.uid, scope) !== 'participant') return { status: 403 };
      const answer = await glance.enroll({ key: body?.key, owner: identity.uid, language: body?.language, deviceId: body?.deviceId, device: body?.device, scope: JSON.stringify(scope) });
      if (answer.status === 200) dispatch.add(identity.uid);
      return answer;
    },
    async snapshot(key: string, input: { known?: unknown; push?: unknown; fcm?: unknown }) {
      try { return await glance.snapshot(key, input); } catch (error) {
        if (!(error instanceof NotLoaded)) throw error;
        // Nothing to say yet, but the widget's push token is still worth keeping.
        const push = str(input.push).toLowerCase();
        if (validApnsToken(push)) await store.patch(glanceSha(key), { push });
        if (validFcmToken(input.fcm)) await store.patch(glanceSha(key), { fcm: input.fcm });
        return { status: 503 };
      }
    },
    revoke: glance.revoke,
    revokeOwner: glance.revokeOwner,

    /** After the tick: the phones whose reading it can now tell is different are told. */
    async changed(changes: { organizationId: string; competitionId: string }[]) {
      if (!changes.length || env.WIDGET_GLANCE === 'off' || env.WIDGET_PUSH === 'off') return;
      const wanted = new Set(changes.map((c) => `${c.organizationId}/${c.competitionId}`));
      pass.clear();
      const hashes = new Map<string, string>();
      for (const record of (await keys()).values()) {
        try {
          const s = JSON.parse(str(record.scope)) as WidgetScope;
          if (!wanted.has(`${s.organizationId}/${s.competitionId}`) || pass.has(same(record))) continue;
          const reading = widgetReading(cache, access, record, now());
          pass.set(same(record), reading);
          const found = reading === 'refused' || !reading ? null : reading;
          if (urgentReading(found)) urgent.add(record.owner); else urgent.delete(record.owner);
          // With the time slot: a change held back by the gap is looked at again in the next slot, not forgotten.
          const slot = urgentReading(found) ? 0 : Math.floor(now() / (15 * 60 * 1000));
          hashes.set(record.owner, `${hashes.get(record.owner) ?? ''}${found ? glanceHash(found) : String(reading)}:${slot};`);
        } catch (error) {
          if (!(error instanceof NotLoaded)) console.warn('[Widgets] reading for a change failed:', (error as Error).message);
        }
      }
      if (hashes.size) await dispatch.run(() => hashes);
    },
  };
}
export type Widgets = ReturnType<typeof createWidgets>;

export const widgetKeyOf = (header: unknown) => glanceBearer(header);

type AppLike = { post: (path: string, ...handlers: RequestHandler[]) => unknown };

export function registerWidgetRoutes(app: AppLike, deps: {
  requireFollower: RequestHandler; enrollLimit: RequestHandler; readLimit: RequestHandler; openLimit: RequestHandler; widgets: () => Widgets | null;
}) {
  const handle = (fn: (w: Widgets, req: any) => Promise<{ status: number; body?: object }>): RequestHandler => async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const widgets = deps.widgets();
    if (!widgets) return void res.status(503).end();
    try {
      const answer = await fn(widgets, req);
      if (answer.body) res.status(answer.status).json(answer.body); else res.status(answer.status).end();
    } catch (error) {
      console.warn('[Widgets] request failed:', (error as Error).message);
      res.status(503).end();
    }
  };
  app.post('/api/widget/enroll', deps.requireFollower, deps.enrollLimit, handle((w, req) => w.enroll(req.mizanIdentity, req.body || {})));
  app.post('/api/widget/snapshot', deps.readLimit, handle((w, req) => w.snapshot(widgetKeyOf(req.headers.authorization), { known: req.body?.known, push: req.body?.push, fcm: req.body?.fcm })));
  app.post('/api/widget/revoke', deps.openLimit, handle((w, req) => w.revoke(widgetKeyOf(req.headers.authorization))));
}

export const widgetReadKey = (header: unknown) => { const key = glanceBearer(header); return key ? glanceSha(key) : ''; };
