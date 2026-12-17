/**
 * تنبيهات تطبيق iOS الأصلي (APNs)، على نمط schedule-kw.
 *
 * داخل قشرة iOS لا يوجد Web Push، فيسجّل التطبيق جهازه لدى Apple ويحصل على توكن (hex)، ويحفظه
 * الخادم ويرسل إليه عبر HTTP/2 بمفتاح .p8 يُقرأ من البيئة وحدها:
 *
 *   APNS_KEY_P8   محتوى المفتاح (يقبل \n بدل الأسطر)
 *   APNS_KEY_ID   معرّف المفتاح
 *   APNS_TEAM_ID  معرّف الفريق
 *   APNS_TOPIC    معرّف حزمة التطبيق (com.dralfailakawi.mizan)
 *   APNS_ENV      اختياري: sandbox لبناء المطوّر، وغيره production (TestFlight وApp Store)
 *
 * إن غاب أيٌّ منها فلا يُرسل شيء ولا يُسجَّل خطأ. التوكن الذي تردّه Apple بـ 410 أو BadDeviceToken
 * أو Unregistered يُعدّ ميتًا (gone) فيُحذف. لا مفتاح ولا معرّف مكتوب هنا.
 */
import { createHash, sign as signBytes } from 'crypto';
import http2 from 'node:http2';
import { glanceApns } from '../src/lib/widgetGlance';

export interface PushMessage { title: string; body?: string; url?: string; tag?: string }

export const APNS_PRODUCTION_ORIGIN = 'https://api.push.apple.com';
export const APNS_SANDBOX_ORIGIN = 'https://api.sandbox.push.apple.com';
export const APNS_TTL_SECONDS = 24 * 60 * 60;
/** Apple تطلب تجديد توكن المزوّد كل 20–60 دقيقة. */
export const APNS_JWT_REFRESH_SECONDS = 40 * 60;
const APNS_TIMEOUT_MS = 10_000;

/** Apple does not fix a token's length (ActivityKit's can be longer than a device token's). */
export const APNS_TOKEN_PATTERN = /^[0-9a-fA-F]{64,512}$/;

export interface ApnsConfig { key: string; keyId: string; teamId: string; topic: string; origin: string }
type Env = Record<string, string | undefined>;

export function apnsConfigFromEnv(env: Env = process.env): ApnsConfig | null {
  const key = String(env.APNS_KEY_P8 || '').replace(/\\n/g, '\n').trim();
  const keyId = String(env.APNS_KEY_ID || '').trim();
  const teamId = String(env.APNS_TEAM_ID || '').trim();
  const topic = String(env.APNS_TOPIC || '').trim();
  if (!key || !keyId || !teamId || !topic) return null;
  return { key, keyId, teamId, topic, origin: String(env.APNS_ENV || '').trim().toLowerCase() === 'sandbox' ? APNS_SANDBOX_ORIGIN : APNS_PRODUCTION_ORIGIN };
}

const b64url = (data: string | Uint8Array): string => Buffer.from(data).toString('base64url');

export function apnsProviderToken(config: Pick<ApnsConfig, 'key' | 'keyId' | 'teamId'>, nowSeconds: number): string {
  const head = `${b64url(JSON.stringify({ alg: 'ES256', kid: config.keyId }))}.${b64url(JSON.stringify({ iss: config.teamId, iat: nowSeconds }))}`;
  const signature = signBytes('sha256', Buffer.from(head), { key: config.key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${b64url(signature)}`;
}

/** العنوان والنص، والرابط (داخل الموقع) في url ليفتحه التطبيق عند اللمس. */
export function apnsPayload(message: PushMessage): string {
  return JSON.stringify({
    aps: { alert: { title: message.title, ...(message.body ? { body: message.body } : {}) }, sound: 'default', category: 'MIZAN_ALERT', ...(message.tag ? { 'thread-id': message.tag } : {}) },
    ...(message.url ? { url: message.url } : {}),
  });
}

export interface ApnsResult { ok: boolean; gone: boolean; status: number; skipped?: boolean; error?: string }

export interface ApnsRequestLike {
  on(event: string, listener: (...args: any[]) => void): unknown;
  setEncoding?(encoding: string): unknown;
  end(body?: string): unknown;
}
export interface ApnsClientLike {
  request(headers: Record<string, string>): ApnsRequestLike;
  on(event: string, listener: (...args: any[]) => void): unknown;
  close(): unknown;
}
export type ApnsConnect = (origin: string) => ApnsClientLike;
export interface ApnsSenderOptions { env?: () => Env; connect?: ApnsConnect; now?: () => number; timeoutMs?: number }

const DEAD_REASONS = /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/i;

export function createApnsSender(options: ApnsSenderOptions = {}) {
  const readEnv = options.env || (() => process.env);
  const connect: ApnsConnect = options.connect || (origin => http2.connect(origin) as unknown as ApnsClientLike);
  const clock = options.now || Date.now;
  const timeoutMs = options.timeoutMs ?? APNS_TIMEOUT_MS;
  let cached: { jwt: string; issuedAt: number; seed: string } | null = null;

  const providerToken = (config: ApnsConfig): string => {
    const nowSeconds = Math.floor(clock() / 1000);
    const seed = `${config.keyId}|${config.teamId}|${createHash('sha256').update(config.key).digest('hex')}`;
    if (cached && cached.seed === seed && nowSeconds - cached.issuedAt < APNS_JWT_REFRESH_SECONDS) return cached.jwt;
    const jwt = apnsProviderToken(config, nowSeconds);
    cached = { jwt, issuedAt: nowSeconds, seed };
    return jwt;
  };

  /** One HTTP/2 POST to Apple with the provider token; `headers` adds the push-type specific ones. */
  const post = (token: string, headers: (config: ApnsConfig, nowSeconds: number) => Record<string, string>, body: string): Promise<ApnsResult> => {
    const config = apnsConfigFromEnv(readEnv());
    if (!config) return Promise.resolve({ ok: false, gone: false, status: 0, skipped: true });
    if (!APNS_TOKEN_PATTERN.test(token)) return Promise.resolve({ ok: false, gone: true, status: 0, error: 'bad token' });
    let jwt: string;
    try { jwt = providerToken(config); } catch (error: any) { return Promise.resolve({ ok: false, gone: false, status: 0, error: `key: ${String(error?.message || error)}` }); }
    const nowSeconds = Math.floor(clock() / 1000);
    return new Promise<ApnsResult>(resolve => {
      let settled = false;
      let client: ApnsClientLike | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (result: ApnsResult) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { client?.close(); } catch { /* مغلق سلفًا */ }
        resolve(result);
      };
      try {
        client = connect(config.origin);
        client.on('error', (error: any) => finish({ ok: false, gone: false, status: 0, error: `conn: ${String(error?.message || error)}` }));
        timer = setTimeout(() => finish({ ok: false, gone: false, status: 0, error: 'timeout' }), timeoutMs);
        const request = client.request({
          ':method': 'POST',
          ':path': `/3/device/${token.toLowerCase()}`,
          authorization: `bearer ${jwt}`,
          ...headers(config, nowSeconds),
          'content-type': 'application/json',
        });
        let status = 0;
        let text = '';
        request.on('response', (h: Record<string, any>) => { status = Number(h?.[':status'] || 0); });
        request.setEncoding?.('utf8');
        request.on('data', (chunk: string) => { text += chunk; });
        request.on('end', () => {
          if (status === 200) { finish({ ok: true, gone: false, status }); return; }
          let reason = '';
          try { reason = String(JSON.parse(text).reason || ''); } catch { reason = text.slice(0, 120); }
          finish({ ok: false, gone: status === 410 || DEAD_REASONS.test(reason), status, error: reason || undefined });
        });
        request.on('error', (error: any) => finish({ ok: false, gone: false, status: 0, error: `req: ${String(error?.message || error)}` }));
        request.end(body);
      } catch (error: any) {
        finish({ ok: false, gone: false, status: 0, error: String(error?.message || error) });
      }
    });
  };

  return {
    configured: (): boolean => apnsConfigFromEnv(readEnv()) !== null,
    send(token: string, message: PushMessage, extra: { collapseId?: string; urgent?: boolean } = {}): Promise<ApnsResult> {
      return post(token, (config, nowSeconds) => ({
        'apns-topic': config.topic,
        'apns-push-type': 'alert',
        'apns-priority': extra.urgent === false ? '5' : '10',
        'apns-expiration': String(nowSeconds + APNS_TTL_SECONDS),
        ...(extra.collapseId ? { 'apns-collapse-id': extra.collapseId.slice(0, 64) } : {}),
      }), apnsPayload(message));
    },
    /** A Home Screen widget refresh (src/lib/widgetGlance.ts): it carries no data, it only says «ask again». */
    sendWidgetRefresh(token: string, kind: 'widgets' | 'background'): Promise<ApnsResult> {
      const config = apnsConfigFromEnv(readEnv());
      const { headers, body } = glanceApns(kind, config?.topic || '');
      return post(token, (_config, nowSeconds) => ({ ...headers, 'apns-expiration': String(nowSeconds + 3600) }), body);
    },
    /**
     * A Live Activity start, update or end (ActivityKit token, topic `<bundle>.push-type.liveactivity`).
     * Silent unless `alert` is given (the caller gives one only for «تفضّل الآن» and for a remote start, which
     * ActivityKit requires). Nothing is spoken.
     */
    sendLiveActivity(token: string, update: LiveActivityUpdate): Promise<ApnsResult> {
      return post(token, config => ({
        'apns-topic': `${config.topic}.push-type.liveactivity`,
        'apns-push-type': 'liveactivity',
        'apns-priority': update.urgent === false ? '5' : '10',
        'apns-expiration': '0',
      }), liveActivityPayload(update, Math.floor(clock() / 1000)));
    },
  };
}

export interface LiveActivityUpdate {
  event: 'start' | 'update' | 'end';
  /** Encoded exactly as the app's ActivityAttributes.ContentState (Codable, dates in seconds since 2001). */
  contentState: Record<string, unknown>;
  /** Seconds after which the system dims the card (start and update). */
  staleSeconds?: number;
  /** Seconds the ended card may stay on the Lock Screen (end only; 0 = removed at once). */
  dismissAfterSeconds?: number;
  urgent?: boolean;
  /** Which card wins the Dynamic Island when several are up (start and update). */
  relevance?: number;
  /** `sound: true` plays the system's default alert sound. */
  alert?: { title: string; body: string; sound?: boolean };
  /** Start only: the Swift ActivityAttributes type and its values. */
  start?: { attributesType: string; attributes: Record<string, unknown>; pushToken?: boolean };
}

/** The `aps` dictionary (Apple: «Starting and updating Live Activities with ActivityKit push notifications»). */
export function liveActivityPayload(update: LiveActivityUpdate, nowSeconds: number): string {
  const aps: Record<string, unknown> = { timestamp: nowSeconds, event: update.event, 'content-state': update.contentState };
  if (update.event !== 'end' && update.staleSeconds) aps['stale-date'] = nowSeconds + update.staleSeconds;
  if (update.event !== 'end' && update.relevance !== undefined) aps['relevance-score'] = update.relevance;
  if (update.event === 'end') aps['dismissal-date'] = nowSeconds + Math.max(0, update.dismissAfterSeconds || 0);
  if (update.event === 'start' && update.start) {
    aps['attributes-type'] = update.start.attributesType;
    aps.attributes = update.start.attributes;
    // iOS 18+: the system then hands the app an update token for the card it started.
    if (update.start.pushToken) aps['input-push-token'] = 1;
  }
  if (update.alert) aps.alert = { title: update.alert.title, body: update.alert.body, ...(update.alert.sound ? { sound: 'default' } : {}) };
  return JSON.stringify({ aps });
}

export type ApnsSender = ReturnType<typeof createApnsSender>;
