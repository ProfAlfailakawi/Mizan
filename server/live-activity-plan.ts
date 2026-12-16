/**
 * Pure decisions for the Live Activity pushes: what a card says, when it ends, how urgently and with which alert.
 *
 * Read only. Nothing here changes a draw, a queue, a score or an appeal; it reads the participant, committee and
 * competition documents the competition itself writes. The state carries a hall, a committee's name, counts and times:
 * never a person's name, a code, a question, a score or a result.
 */
import { estimateQueueWait } from '../src/lib/session-start-core';

type Rec = Record<string, any>;
const str = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const queueOrderValue = (p: Rec) => num(p.queueOrderKey ?? p.queueNumber ?? Number.MAX_SAFE_INTEGER);

/** Same windows as the app's own card (MizanLiveState.staleDate). */
export const QUEUE_STALE_SECONDS = 20 * 60;
export const SESSION_STALE_SECONDS = 30 * 60;
/** «تم اختبارك» stays this long. */
export const DONE_LINGER_SECONDS = 15 * 60;
/**
 * A judge's session is «over the usual time» once it has run this many times the committee's average and at least
 * `OVERRUN_MIN_MINUTES`. Silent: a word on the card, never a sound.
 */
export const OVERRUN_FACTOR = 1.5;
export const OVERRUN_MIN_MINUTES = 6;
/** Between two participants, after every this many finished sessions, the card says «a short break?» (silent). */
export const REST_EVERY = 10;
/** The server opens a waiting participant's card when this many or fewer are before them. */
export const START_WHEN_AHEAD = 3;
const FINISHED = ['tested', 'certified', 'appealed'];

/** Swift's default `Date` Codable form: seconds since 2001-01-01 (ActivityKit decodes the content state that way). */
const APPLE_REFERENCE_EPOCH_SECONDS = 978_307_200;
export const appleReferenceSeconds = (ms: number) => Math.round(ms / 1000) - APPLE_REFERENCE_EPOCH_SECONDS;

/** The card's state, field for field the Swift `MizanLiveState`. `committee`, `total`, `startedAt`, `done` kind: app v2. */
export type LiveCardState = {
  kind: 'queue' | 'session' | 'panel' | 'done' | 'manager'; english: boolean; place: string; count: number; done: number;
  expected?: number; asOf: number; committee?: string; total?: number; startedAt?: number;
  /** Judge only (app v3, optional): the running session is past the usual time. Only ever `true`; absent otherwise. */
  overrun?: boolean;
  /** Manager only: counts of testing and paused committees. */
  activePanels?: number; pausedPanels?: number;
  /** Judge only (app v3, optional): between two participants after a run of finished sessions. Only ever `true`. */
  rest?: boolean;
};
export type LivePlan = { event: 'update' | 'end'; state: LiveCardState; staleSeconds: number; fingerprint: string; dismissAfterSeconds?: number };

const committeeName = (c: Rec | null | undefined, english: boolean) =>
  str(english ? c?.name || c?.nameArabic : c?.nameArabic || c?.name);

const ended = (english: boolean, now: number): LivePlan => ({
  event: 'end', staleSeconds: 0, fingerprint: 'end',
  state: { kind: 'session', english, place: '', count: 0, done: 0, asOf: appleReferenceSeconds(now) },
});

/**
 * What to push for one participant's card, or `null` for «push nothing now».
 * - `participant === undefined` (the read failed) or a turn whose committee/queue could not be read: nothing (a failed read proves nothing);
 * - the participant document is gone, the competition is not live, or the turn is over: end
 *   (tested while the card was up, app v2: it ends on «تم اختبارك» and lingers);
 * - waiting in the queue: how many are before them, the committee, hall, and the expected time (the page's own estimate rule);
 * - inside the committee: «تفضّل الآن».
 * The fingerprint ignores the clock, so the same turn is not pushed again every minute.
 */
export function planQueueLivePush(input: {
  participant: Rec | null | undefined;
  committee: Rec | null | undefined;
  committeeQueue: Rec[] | null | undefined;
  competition: Rec | null | undefined;
  english: boolean;
  now: number;
  /** The registration comes from an app that knows the newer fields. */
  v2?: boolean;
  /** The kind last shown on the card. */
  lastKind?: string;
}): LivePlan | null {
  const { participant, committee, competition, english, now, v2 } = input;
  if (participant === undefined) return null;
  const asOf = appleReferenceSeconds(now);
  const place = str(committee?.venueHall);
  const named = v2 ? { committee: committeeName(committee, english) } : {};
  if (participant === null) return ended(english, now);
  const compStatus = str(competition?.status);
  if (compStatus && compStatus !== 'live') return ended(english, now);
  const status = str(participant.status);
  if (status === 'in_session') {
    const state: LiveCardState = { kind: 'session', english, place, count: 0, done: 0, asOf, ...named };
    return { event: 'update', state, staleSeconds: SESSION_STALE_SECONDS, fingerprint: JSON.stringify(['session', place, english]) };
  }
  if (v2 && FINISHED.includes(status) && (input.lastKind === 'queue' || input.lastKind === 'session')) {
    const state: LiveCardState = { kind: 'done', english, place: '', count: 0, done: 0, asOf };
    return { event: 'end', state, staleSeconds: 0, fingerprint: 'done', dismissAfterSeconds: DONE_LINGER_SECONDS };
  }
  if (status !== 'in_queue') return ended(english, now);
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
    kind: 'queue', english, place, count: Math.max(0, estimate.ahead), done: 0, asOf, ...named,
    ...(Number.isFinite(expectedMs) ? { expected: appleReferenceSeconds(expectedMs) } : {}),
  };
  return { event: 'update', state, staleSeconds: QUEUE_STALE_SECONDS, fingerprint: JSON.stringify(['queue', place, english, state.count, estimate.estimatedWaitMinutes]) };
}

/** Whether one of this account's judge identities sits on the committee. */
export const judgeSitsOn = (committee: Rec | null | undefined, keys: string[]) =>
  !!committee && keys.some(k => !!k && (str(committee.headJudgeId) === k || (Array.isArray(committee.judgeIds) && committee.judgeIds.map(str).includes(k))));

/** When the person now inside the committee was called in, from their own status history. */
const calledInAt = (p: Rec | undefined) => {
  const history: Rec[] = Array.isArray(p?.statusHistory) ? p!.statusHistory : [];
  const row = [...history].reverse().find(h => str(h?.status) === 'in_session');
  return Date.parse(str(row?.timestamp));
};

/**
 * A judge's card: «اختبرت 7 من 20» and the running session's time. It stays between two participants while some are
 * still waiting, and ends when the committee stops, the competition is not live or the judge is no longer on it.
 * `members` is everyone assigned to the committee (`undefined`: the read failed).
 */
export function planJudgeLivePush(input: {
  committee: Rec | null | undefined;
  members: Rec[] | null | undefined;
  competition: Rec | null | undefined;
  judgeKeys: string[];
  english: boolean;
  now: number;
}): LivePlan | null {
  const { committee, members, competition, english, now } = input;
  if (committee === undefined || members === undefined || competition === undefined) return null;
  if (!judgeSitsOn(committee, input.judgeKeys)) return ended(english, now);
  const compStatus = str(competition?.status);
  if (compStatus && compStatus !== 'live') return ended(english, now);
  if (['paused', 'offline'].includes(str(committee!.status))) return ended(english, now);
  const list = members || [];
  const current = list.find(p => str(p.status) === 'in_session')
    || list.find(p => str(p.id) === str(committee!.currentParticipantId) && !FINISHED.includes(str(p.status)));
  const waiting = list.filter(p => str(p.status) === 'in_queue').length;
  const done = Math.max(0, num(committee!.completedCount));
  if (!current && !(done > 0 && waiting > 0)) return ended(english, now);
  const started = calledInAt(current);
  const average = num(committee!.averageSessionMinutes);
  const place = committeeName(committee, english);
  const running = Number.isFinite(started) && now - started < 3 * 60 * 60 * 1000;
  // Words about the judge's own session, never about a participant: the time of the session and a count of finished ones.
  const overrun = !!current && running && average > 0 && now - started >= Math.max(OVERRUN_MIN_MINUTES, average * OVERRUN_FACTOR) * 60_000;
  const rest = !current && done > 0 && done % REST_EVERY === 0 && waiting > 0;
  const state: LiveCardState = {
    kind: 'panel', english, place, count: waiting, done, total: done + waiting + (current ? 1 : 0), asOf: appleReferenceSeconds(now),
    ...(running ? { startedAt: appleReferenceSeconds(started) } : {}),
    ...(average > 0 && waiting > 0 ? { expected: appleReferenceSeconds(now + waiting * average * 60_000) } : {}),
    ...(overrun ? { overrun: true } : {}), ...(rest ? { rest: true } : {}),
  };
  return { event: 'update', state, staleSeconds: QUEUE_STALE_SECONDS, fingerprint: JSON.stringify(['panel', place, english, waiting, done, state.total, state.startedAt || 0, overrun, rest]) };
}

/** Competition-wide operational counts only. A failed read must never be presented as zero. */
export function planManagerLivePush(input: {
  competition: Rec | null | undefined; participants: Rec[] | undefined; committees: Rec[] | undefined;
  english: boolean; now: number;
}): LivePlan | null {
  const { competition, participants, committees, english, now } = input;
  if (competition === undefined || participants === undefined || committees === undefined) return null;
  if (!competition || str(competition.status) !== 'live') return ended(english, now);
  const done = participants.filter(p => FINISHED.includes(str(p.status))).length;
  const waiting = participants.filter(p => str(p.status) === 'in_queue').length;
  // Registration drafts and unapproved applications are outside the attendance pool.
  const total = participants.filter(p => ['checked_in', 'in_queue', 'in_session', ...FINISHED].includes(str(p.status))).length;
  const active = committees.filter(c => str(c.status) === 'testing').length;
  const paused = committees.filter(c => str(c.status) === 'paused').length;
  const state: LiveCardState = { kind: 'manager', english, place: '', count: waiting, done,
    total, activePanels: active, pausedPanels: paused, asOf: appleReferenceSeconds(now) };
  return { event: 'update', state, staleSeconds: QUEUE_STALE_SECONDS,
    fingerprint: JSON.stringify(['manager', english, waiting, done, total, active, paused]) };
}

// MARK: - Delivery decisions

/** Higher wins the Dynamic Island when several cards are up. */
export function liveRelevance(state: Pick<LiveCardState, 'kind' | 'count'>): number {
  if (state.kind === 'session') return 100;
  if (state.kind === 'queue') return Math.max(50, 90 - state.count * 10);
  return 40;
}

/** Priority 10 only when the card changes what it is, or the person's turn is near; everything else is 5. */
export function liveUrgent(plan: LivePlan, lastKind: string, lastCount: number): boolean {
  if (plan.event === 'end' || plan.state.kind !== lastKind) return true;
  return plan.state.kind === 'queue' && plan.state.count !== lastCount && plan.state.count <= 1;
}

/** The one strong alert: the turn has come. Never for a card that was not following the queue already. */
export function liveAlert(plan: LivePlan, lastKind: string): { title: string; body: string; sound: boolean } | undefined {
  if (plan.event !== 'update' || plan.state.kind !== 'session' || !lastKind || lastKind === 'session') return undefined;
  return turnAlert(plan.state);
}

export function turnAlert(state: LiveCardState): { title: string; body: string; sound: boolean } {
  const body = [state.committee, state.place].filter(Boolean).join(' · ');
  return state.english
    ? { title: 'Please go in now', body: body || 'Your turn has come.', sound: true }
    : { title: 'تفضّل الآن', body: body || 'حان دورك.', sound: true };
}

/** ActivityKit requires an alert to start a card; a waiting card's one makes no sound. */
export function startAlert(state: LiveCardState): { title: string; body: string; sound?: boolean } {
  if (state.kind === 'session') return turnAlert(state);
  const body = [state.english ? `${state.count} before you` : `قبلك ${state.count}`, state.committee, state.place].filter(Boolean).join(' · ');
  return { title: state.english ? 'Your turn is close' : 'اقترب دورك', body };
}
