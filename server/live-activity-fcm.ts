import crypto from 'crypto';
import type { LiveCardState, LivePlan } from './live-activity-plan';

export type AndroidLiveFcmMessage = {
  token: string;
  data: Record<string, string>;
  android: { priority: 'high'; ttl: number; collapseKey: 'mizan-live' };
};

export interface AndroidLiveFcmSender {
  configured(): boolean;
  send(message: AndroidLiveFcmMessage): Promise<{ ok: boolean; gone?: boolean }>;
}

const text = (v: unknown) => (v == null ? '' : String(v));
const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const APPLE_EPOCH_SECONDS = 978_307_200;
const boundedInt = (value: unknown, min = 0, max = 10_000) => {
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.max(min, Math.min(max, Math.floor(n)))) : '0';
};
const timestamp = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? String(Math.floor((n + APPLE_EPOCH_SECONDS) * 1000)) : '';
};

/** Data-only payload. It contains no person, competition, committee, place, or free-text fields. */
export function mizanAndroidLiveData(input: {
  plan: LivePlan;
  uid: string;
  competitionId: string;
  participantId?: string;
  committeeId?: string;
  now: number;
}): Record<string, string> {
  const { plan, now } = input;
  const state: LiveCardState = plan.state;
  const scope = input.participantId ? `p:${input.participantId}` : `j:${input.committeeId || ''}`;
  const ttlSeconds = plan.event === 'end'
    ? Math.max(60, Number(plan.dismissAfterSeconds) || 0)
    : Math.max(1, Math.min(30 * 60, Math.floor(plan.staleSeconds || 0)));
  return {
    liveVersion: '1',
    liveAction: plan.event,
    liveKind: state.kind,
    liveKey: sha(`${input.uid}|${input.competitionId}|${scope}`).slice(0, 40),
    liveExpiresAt: String(now + ttlSeconds * 1000),
    liveEnglish: state.english ? '1' : '0',
    liveCount: boundedInt(state.count, 0, 400),
    liveDone: boundedInt(state.done, 0, 10_000),
    liveTotal: boundedInt(state.total, 0, 10_000),
    ...(state.kind === 'manager' ? {
      liveActivePanels: boundedInt(state.activePanels, 0, 10_000),
      livePausedPanels: boundedInt(state.pausedPanels, 0, 10_000),
    } : {}),
    liveExpectedAt: timestamp(state.expected),
    liveStartedAt: timestamp(state.startedAt),
    liveOverrun: state.overrun === true ? '1' : '0',
    liveRest: state.rest === true ? '1' : '0',
  };
}

/** Lazy Admin SDK sender; disabled unless an operator explicitly enables the existing free FCM project. */
export function createAndroidLiveFcmSender(options: {
  env?: () => Record<string, string | undefined>;
  send?: (message: AndroidLiveFcmMessage) => Promise<string>;
} = {}): AndroidLiveFcmSender {
  const env = options.env || (() => process.env);
  const config = () => {
    const e = env();
    return e.MIZAN_ANDROID_LIVE_FCM === '1' && !!(e.FIREBASE_PROJECT_ID || e.GOOGLE_CLOUD_PROJECT);
  };
  let sendImpl = options.send;
  let loading: Promise<(message: AndroidLiveFcmMessage) => Promise<string>> | null = null;
  const load = () => loading ??= (async () => {
    const appModule = await import('firebase-admin/app');
    const messagingModule = await import('firebase-admin/messaging');
    const projectId = env().FIREBASE_PROJECT_ID || env().GOOGLE_CLOUD_PROJECT || '';
    const app = appModule.getApps().find(x => x.options.projectId === projectId)
      || appModule.initializeApp({ credential: appModule.applicationDefault(), projectId }, `mizan-live-${projectId}`);
    const messaging = messagingModule.getMessaging(app);
    return async message => messaging.send({
      token: message.token,
      data: message.data,
      android: { priority: message.android.priority, ttl: message.android.ttl, collapseKey: message.android.collapseKey },
    });
  })();
  return {
    configured: config,
    async send(message) {
      if (!config()) return { ok: false };
      try {
        const send = sendImpl || await load();
        sendImpl = send;
        await send(message);
        return { ok: true };
      } catch (error) {
        const code = text((error as { code?: unknown })?.code);
        if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') return { ok: false, gone: true };
        console.warn('[live-activity:fcm] send failed', code || 'FCM_SEND_FAILED');
        return { ok: false };
      }
    },
  };
}
