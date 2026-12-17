/**
 * Mizan's half of the Home Screen widgets (apple/GlanceKit, src/lib/widgetGlance.ts): whose reading a key opens, what it says,
 * and who is told that it changed.
 *
 * Read only. Nothing here changes a draw, a queue, a score or an appeal. The reading holds a competition, a turn, a committee, a
 * hall and counts: never a person's name, a queue number, a question, a score, a result or a rank. The words and numbers of a
 * running turn are the Live Activity card's own (server/live-activity-plan.ts), so the two never disagree.
 *
 * Access is checked again at every read. WIDGET_GLANCE=off and WIDGET_PUSH=off turn the reading or the pushes off.
 */
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import {
  createGlance, createOwnerDispatch, glanceBearer, glanceHash, glanceSha,
  type GlancePushResult, type GlanceRecord, type GlanceStore,
} from '../src/lib/widgetGlance';
import { judgeSitsOn, planJudgeLivePush, planManagerLivePush, planQueueLivePush } from './live-activity-plan';
import type { LiveRepo } from './live-activity-push';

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
const JUDGES = ['judge', 'head_judge'];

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

export type WidgetScope = { role: string; organizationId: string; competitionId: string; participantId?: string; emailHash?: string };
export type WidgetAccess = {
  /** The role this account still holds here; '' when it was withdrawn, suspended or its organisation stopped. */
  roleNow(uid: string, scope: WidgetScope): string;
  judgeKeys(uid: string): string[];
  managerAllowed(uid: string, organizationId: string, competitionId: string): boolean;
};

export type WidgetReading = {
  english: boolean; role: string; phase: 'idle' | 'queue' | 'session' | 'done' | 'panel' | 'manager' | 'overview'; competition: string;
  status?: string; ahead?: number; expectedAt?: number; committee?: string; hall?: string; done?: number; total?: number;
  waiting?: number; panels?: number; paused?: number; day?: number; days?: number; startDate?: string; slot?: string;
};

const STATUS: Record<string, [string, string]> = {
  submitted: ['طلبك قيد المراجعة', 'Under review'], under_review: ['طلبك قيد المراجعة', 'Under review'],
  approved: ['مقبول', 'Accepted'], checked_in: ['سجّلت حضورك', 'Checked in'],
};

type Once = <T>(key: string, read: () => Promise<T>) => Promise<T>;
/** One read per document in a pass; a failed read stays failed for that pass. */
export function readOnce(): Once {
  const cache = new Map<string, Promise<any>>();
  return (key, read) => { if (!cache.has(key)) cache.set(key, read()); return cache.get(key)!; };
}

/** The reading; null when there is nothing to show; 'refused' when this person may no longer see it. Throws on a failed read. */
export async function widgetReading(repo: LiveRepo, access: WidgetAccess, record: Pick<GlanceRecord, 'owner' | 'language' | 'scope'>, now: number, once: Once = readOnce()): Promise<WidgetReading | null | 'refused'> {
  let scope: WidgetScope;
  try { scope = JSON.parse(str(record.scope)) as WidgetScope; } catch { return 'refused'; }
  const uid = record.owner;
  if (!scope?.role || access.roleNow(uid, scope) !== scope.role) return 'refused';
  const english = record.language === 'en';
  const root = `organizations/${scope.organizationId}/competitions/${scope.competitionId}`;
  const doc = await once(`c:${root}`, () => repo.get(root)) as Rec | null;
  const competition = (doc?.competition ?? doc) as Rec | null;
  if (!competition) return null;
  const rows = (key: string, equals: Record<string, string>) => once(key, async () => {
    const all: Rec[] = [];
    for (let after: string | undefined; ;) {
      const page = await repo.queryEquals(`${root}/${key.split(':')[0]}`, equals, 300, after);
      all.push(...page.map((r) => ({ ...r.data, id: r.path.split('/').pop() })));
      if (page.length < 300) return all;
      after = page[page.length - 1].path;
    }
  });
  const status = str(competition.status);
  const running = !status || status === 'live';
  const name = (c: Rec | null | undefined) => str(english ? c?.name || c?.nameArabic : c?.nameArabic || c?.name).slice(0, 80);
  const hall = (c?: Rec | null) => str(c?.venueHall || competition.venueName).slice(0, 60);
  const out: WidgetReading = { english, role: scope.role, phase: 'overview', competition: name(competition) };
  const day = num(competition.currentDay), days = num(competition.totalDays);
  if (status === 'live' && day > 0 && days > 0) Object.assign(out, { day, days });
  if (/^\d{4}-\d{2}-\d{2}/.test(str(competition.startDate))) out.startDate = str(competition.startDate).slice(0, 10);
  const put = (key: 'committee' | 'hall' | 'slot' | 'status', value: string) => { if (value) out[key] = value; };

  if (scope.role === 'participant') {
    const me = await once(`p:${root}/${scope.participantId}`, () => repo.get(`${root}/participants/${scope.participantId}`)) as Rec | null;
    // The document must still be this person's own.
    if (!me || sha(str(me.email).trim().toLowerCase()) !== scope.emailHash) return 'refused';
    out.phase = 'idle';
    const committeeId = str(me.assignedCommitteeId);
    const committee = ID.test(committeeId)
      ? await once(`m:${root}/${committeeId}`, () => repo.get(`${root}/committees/${committeeId}`)) as Rec | null : null;
    put('committee', name(committee));
    put('hall', hall(committee));
    put('slot', str(me.arrivalSlot).slice(0, 40));
    const turn = str(me.status);
    if (running && turn === 'in_session') out.phase = 'session';
    else if (running && turn === 'in_queue') {
      const queue = committee ? await rows(`participants:${committeeId}`, { assignedCommitteeId: committeeId, status: 'in_queue' }) : [];
      const plan = planQueueLivePush({
        participant: { ...me, id: scope.participantId }, committee: committee && { ...committee, id: committeeId },
        committeeQueue: queue, competition, english, now, v2: true,
      });
      if (!plan || plan.state.kind !== 'queue') throw new Error('WIDGET_QUEUE_UNREADABLE');
      out.phase = 'queue';
      out.ahead = plan.state.count;
      // To the next five minutes: the same turn reads the same, so a phone is not woken by the clock alone.
      if (plan.state.expected) out.expectedAt = Math.ceil((plan.state.expected + APPLE_EPOCH) / 300) * 300;
    } else if (FINISHED.includes(turn)) out.phase = 'done';
    else put('status', STATUS[turn]?.[english ? 1 : 0] ?? '');
    return out;
  }

  if (JUDGES.includes(scope.role)) {
    const keys = access.judgeKeys(uid);
    if (!keys.length) return 'refused';
    const committees = await rows('committees:all', {});
    const mine = committees.filter((c) => judgeSitsOn(c, keys));
    const committee = mine.find((c) => str(c.status) === 'testing') || mine[0];
    if (!committee) { out.status = english ? 'No committee yet' : 'لم تُسند لجنة بعد'; return out; }
    const members = await rows(`participants:of:${committee.id}`, { assignedCommitteeId: str(committee.id) });
    out.phase = running ? 'panel' : 'overview';
    put('committee', name(committee));
    put('hall', hall(committee));
    const plan = planJudgeLivePush({ committee, members, competition, judgeKeys: keys, english, now });
    // A card ends between sessions; the widget still says how far the committee has come.
    const card = plan?.event === 'update' ? plan.state : null;
    out.done = card ? card.done : Math.max(0, num(committee.completedCount));
    out.waiting = card ? card.count : members.filter((p) => str(p.status) === 'in_queue').length;
    out.total = card?.total ?? out.done + out.waiting;
    return out;
  }

  if (!access.managerAllowed(uid, scope.organizationId, scope.competitionId)) return 'refused';
  put('hall', hall());
  if (status === 'live') {
    const [participants, committees] = await Promise.all([rows('participants:all', {}), rows('committees:all', {})]);
    const plan = planManagerLivePush({ competition, participants, committees, english, now })!;
    Object.assign(out, { phase: 'manager', panels: plan.state.activePanels, paused: plan.state.pausedPanels,
      waiting: plan.state.count, done: plan.state.done, total: plan.state.total });
  }
  return out;
}

/** A moment that should not wait the ordinary gap between two refreshes. */
export const urgentReading = (r: WidgetReading | null) => !!r && (r.phase === 'session' || (r.phase === 'queue' && (r.ahead ?? 9) <= 2));

export type WidgetIdentity = { uid: string; email?: string; role: string; organizationId: string; competitionId?: string };

export function createWidgets(deps: {
  repo: LiveRepo; access: WidgetAccess; send(kind: 'widgets' | 'background', token: string): Promise<GlancePushResult>;
  now?: () => number; env?: Record<string, string | undefined>;
}) {
  const now = deps.now ?? Date.now;
  const env = deps.env ?? process.env;
  const { repo, access } = deps;
  const store = firestoreRestGlanceStore(repo);
  let pass = readOnce();
  const read = (record: GlanceRecord) => widgetReading(repo, access, record, now(), pass);
  const glance = createGlance({
    store, send: deps.send, now,
    // A phone's own read is never answered from a dispatch's cache.
    read: (record) => widgetReading(repo, access, record, now()),
    readingOn: () => env.WIDGET_GLANCE !== 'off',
    pushOn: () => env.WIDGET_PUSH !== 'off',
  });

  /** owner → the reading scopes it holds. */
  let holders: Map<string, Set<string>> | null = null;
  let holdersAt = 0;
  async function keyHolders() {
    if (holders && now() - holdersAt <= HOLDERS_TTL_MS) return holders;
    const next = new Map<string, Set<string>>();
    for (let after: string | undefined; ;) {
      const page = await repo.queryEquals(WIDGET_KEY_COLLECTION, {}, 300, after);
      for (const row of page) add(next, str(row.data.owner), str(row.data.scope));
      if (page.length < 300) break;
      after = page[page.length - 1].path;
    }
    holders = next; holdersAt = now();
    return next;
  }
  function add(map: Map<string, Set<string>>, owner: string, scope: string) {
    if (!owner || !scope) return;
    if (!map.has(owner)) map.set(owner, new Set());
    map.get(owner)!.add(scope);
  }
  const urgent = new Set<string>();
  const dispatch = createOwnerDispatch({
    owners: async () => [...(await keyHolders()).keys()],
    changed: (owner) => glance.changed(owner, { urgent: urgent.has(owner) }),
    now,
  });

  return {
    async enroll(identity: WidgetIdentity, body: Rec) {
      const role = str(identity.role);
      const participant = role === 'participant';
      const competitionId = str(identity.competitionId || body?.competitionId).trim();
      const organizationId = str(identity.organizationId).trim();
      const participantId = participant ? str(body?.participantId).trim() : '';
      if (!identity.uid || !ID.test(competitionId) || !ID.test(organizationId) || (participant && !ID.test(participantId))) return { status: 400 };
      const scope: WidgetScope = { role, organizationId, competitionId };
      if (participant) {
        const email = str(identity.email).trim().toLowerCase();
        const me = await repo.get(`organizations/${organizationId}/competitions/${competitionId}/participants/${participantId}`);
        if (!email || !me || str(me.email).trim().toLowerCase() !== email) return { status: 403 };
        Object.assign(scope, { participantId, emailHash: sha(email) });
      }
      const text = JSON.stringify(scope);
      const record = { owner: identity.uid, language: body?.language === 'en' ? 'en' as const : 'ar' as const, scope: text };
      // The same check every later read makes: a grant that does not open a reading opens no key.
      if (await widgetReading(repo, access, record, now()) === 'refused') return { status: 403 };
      const answer = await glance.enroll({ key: body?.key, owner: identity.uid, language: body?.language, deviceId: body?.deviceId, device: body?.device, scope: text });
      if (answer.status === 200) { if (holders) add(holders, identity.uid, text); dispatch.add(identity.uid); }
      return answer;
    },
    snapshot: glance.snapshot,
    revoke: glance.revoke,
    revokeOwner: glance.revokeOwner,

    /** Participants or committees of these competitions changed: the phones whose reading differs are told. */
    async changed(changes: { organizationId: string; competitionId: string }[]) {
      if (!changes.length || env.WIDGET_GLANCE === 'off' || env.WIDGET_PUSH === 'off') return;
      const wanted = new Set(changes.map((c) => `${c.organizationId}/${c.competitionId}`));
      pass = readOnce();
      const hashes = new Map<string, string>();
      for (const [owner, scopes] of await keyHolders()) {
        for (const scope of scopes) {
          try {
            const s = JSON.parse(scope) as WidgetScope;
            if (!wanted.has(`${s.organizationId}/${s.competitionId}`)) continue;
            const reading = await read({ owner, language: 'ar', scope } as GlanceRecord);
            const found = reading === 'refused' || !reading ? null : reading;
            if (urgentReading(found)) urgent.add(owner); else urgent.delete(owner);
            // With the time slot: a change held back by the gap is looked at again in the next slot, not forgotten.
            const slot = urgentReading(found) ? 0 : Math.floor(now() / (15 * 60 * 1000));
            hashes.set(owner, `${found ? glanceHash(found) : String(reading)}:${slot}`);
          } catch (error) {
            console.warn('[Widgets] reading for a change failed:', (error as Error).message);
          }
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
  app.post('/api/widget/snapshot', deps.readLimit, handle((w, req) => w.snapshot(widgetKeyOf(req.headers.authorization), { known: req.body?.known, push: req.body?.push })));
  app.post('/api/widget/revoke', deps.openLimit, handle((w, req) => w.revoke(widgetKeyOf(req.headers.authorization))));
}

export const widgetReadKey = (header: unknown) => { const key = glanceBearer(header); return key ? glanceSha(key) : ''; };
