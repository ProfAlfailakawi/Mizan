/**
 * What wakes the Live Activity dispatch on Cloud Run, which gives CPU only during a request (no `--no-cpu-throttling`,
 * no minimum instance, so no timer can be relied on):
 *   - Eventarc posts to /api/live-activity/events on every write to a participant or committee document;
 *   - while a card is up, one Cloud Task posts to /api/live-activity/heartbeat a few minutes ahead, so an unchanged
 *     card is sent again before it goes stale.
 * Both sign with a Google OIDC token of one service account; nobody else is let in. Free tiers only.
 */
import type { RequestHandler } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export type TriggerClaims = { email?: unknown; email_verified?: unknown; aud?: unknown };

const audienceHost = (aud: unknown) => {
  try {
    const url = new URL(String(aud));
    return url.protocol === 'https:' ? url.host.toLowerCase() : '';
  } catch { return ''; }
};

export function triggerClaimsAllowed(claims: TriggerClaims | undefined, serviceAccount: string, hosts: string): boolean {
  if (!claims || !serviceAccount || claims.email_verified !== true || claims.email !== serviceAccount) return false;
  const allowed = new Set(hosts.toLowerCase().split(/[|,\s]+/).filter(Boolean));
  return [claims.aud ?? []].flat().some(aud => allowed.has(audienceHost(aud)));
}

let googleKeys: ReturnType<typeof createRemoteJWKSet> | null = null;
/** Checks signature, issuer and expiry; throws on a token Google did not sign. */
export async function verifyGoogleIdToken(token: string): Promise<TriggerClaims> {
  googleKeys ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  const { payload } = await jwtVerify(token, googleKeys, { issuer: ['https://accounts.google.com', 'accounts.google.com'] });
  return payload;
}

export function liveTriggerAuth(options: {
  serviceAccount: () => string;
  audienceHosts: () => string;
  verify?: (token: string) => Promise<TriggerClaims | undefined>;
}): RequestHandler {
  const verify = options.verify || verifyGoogleIdToken;
  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/.exec(String(req.headers.authorization || ''))?.[1];
    if (!token || !options.serviceAccount()) return void res.status(401).end();
    let claims: TriggerClaims | undefined;
    try { claims = await verify(token); } catch { return void res.status(401).end(); }
    if (!triggerClaimsAllowed(claims, options.serviceAccount(), options.audienceHosts())) return void res.status(403).end();
    next();
  };
}

/** `ce-document` / `ce-subject` of a Firestore event → the competition whose data changed. */
export function changedCompetition(header: unknown): { organizationId: string; competitionId: string } | null {
  const m = /(?:^|\/)organizations\/([A-Za-z0-9_-]{1,128})\/competitions\/([A-Za-z0-9_-]{1,128})\/(?:participants|committees)\//.exec(String(header || ''));
  return m ? { organizationId: m[1], competitionId: m[2] } : null;
}

/**
 * Runs `run` at most once per `minIntervalMs`. Calls that arrive meanwhile share one later run, so no wake-up is lost
 * (the caller records what changed before calling, and the run reads it when it starts).
 * `join()` is for a request that must not be held: only the call that creates the pending run is its `owner` and waits
 * for it (rejecting when it failed); every other call returns at once with `owner: false`, so a burst of events holds
 * one connection, not eighty. Plain calls wait as before.
 */
export function spacedRunner(run: () => Promise<void>, minIntervalMs: number, now: () => number = Date.now,
  wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let lastStart = -Infinity;
  let current: Promise<void> = Promise.resolve();
  let queued: Promise<void> | null = null;
  const trigger = (): Promise<void> => queued ??= (async () => {
    await current.catch(() => {});
    const gap = lastStart + minIntervalMs - now();
    if (gap > 0) await wait(gap);
    queued = null;
    lastStart = now();
    current = run();
    return current;
  })();
  return Object.assign(trigger, {
    join(): { owner: boolean; done: Promise<void> } {
      const owner = !queued;
      return { owner, done: owner ? trigger() : Promise.resolve() };
    },
  });
}

/**
 * What /events and /heartbeat answer. `done` gets its rejection handler at once, so a sweep that throws first cannot leave a
 * later failing run as an unhandled rejection (that would end the process on Node 22).
 */
export async function handleLiveWake(opts: {
  heartbeat: boolean;
  join: () => { owner: boolean; done: Promise<void> };
  sweep: () => Promise<void> | undefined;
  log?: (message: string) => void;
}): Promise<204 | 503> {
  const { owner, done } = opts.join();
  done.catch(() => undefined);
  if (!owner) return 204;
  try {
    if (opts.heartbeat) await opts.sweep();
    await done;
    return 204;
  } catch (error) {
    (opts.log || console.warn)(`[live-activity] dispatch failed: ${error instanceof Error ? error.message : String(error)}`);
    return 503;
  }
}

const SLOT_MS = 5 * 60 * 1000;
/** Books the next heartbeat 5 to 10 minutes ahead, one per slot. Without the three variables nothing is booked. */
export function heartbeatBooker(deps: {
  env?: () => Record<string, string | undefined>;
  accessToken: () => Promise<string>;
  fetcher?: typeof fetch;
  now?: () => number;
  log?: (message: string) => void;
}) {
  let booked = 0;
  return async (): Promise<boolean> => {
    const env = (deps.env || (() => process.env))();
    const queue = env.LIVE_HEARTBEAT_QUEUE, url = env.LIVE_HEARTBEAT_URL, serviceAccountEmail = env.LIVE_TRIGGER_SA;
    if (!queue || !url || !serviceAccountEmail) return false;
    const at = (Math.floor((deps.now || Date.now)() / SLOT_MS) + 2) * SLOT_MS;
    if (booked === at) return true;
    try {
      const response = await (deps.fetcher || fetch)(`https://cloudtasks.googleapis.com/v2/${queue}/tasks`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await deps.accessToken()}`, 'content-type': 'application/json' },
        body: JSON.stringify({ task: { name: `${queue}/tasks/mizan-live-${at}`, scheduleTime: new Date(at).toISOString(), httpRequest: { url, httpMethod: 'POST', oidcToken: { serviceAccountEmail, audience: url } } } }),
        signal: AbortSignal.timeout(8000),
      });
      // 409: already booked for this slot (by an earlier run or another revision).
      if (response.ok || response.status === 409) { booked = at; return true; }
      (deps.log || console.warn)(`[live-activity] heartbeat not booked: ${response.status}`);
    } catch (error) {
      (deps.log || console.warn)(`[live-activity] heartbeat not booked: ${error instanceof Error ? error.message : String(error)}`);
    }
    return false;
  };
}
