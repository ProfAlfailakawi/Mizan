/**
 * What the Live Activity tick has just read, kept a few minutes so the widgets (server/widget-reading.ts) can be answered from
 * it. `repo` behaves exactly like the repository it wraps and only remembers participants, competitions and committees as they
 * pass; `doc` and `queue` never read. A competition that changed is forgotten before the tick reads it again.
 */
import type { LiveRepo } from './live-activity-push';

type Rec = Record<string, any>;
const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 20_000;
/** A competition, or one of its participants or committees. */
const KEPT = /^organizations\/[^/]+\/competitions\/[^/]+(\/(participants|committees)\/[^/]+)?$/;
const PARTICIPANTS = /^(organizations\/[^/]+\/competitions\/[^/]+)\/participants$/;

export function createTickCache(inner: LiveRepo, now: () => number = Date.now) {
  const docs = new Map<string, { at: number; value: Rec | null }>();
  /** `<root>|<committee>` → who is waiting there, only from a read that returned all of them. */
  const queues = new Map<string, { at: number; value: Rec[] }>();
  const paged = new Map<string, { path: string; data: Rec }[]>();
  const fresh = <T>(entry: { at: number; value: T } | undefined) => (entry && now() - entry.at <= TTL_MS ? entry.value : undefined);
  const keep = <T>(map: Map<string, { at: number; value: T }>, key: string, value: T) => {
    if (map.size >= MAX_ENTRIES) map.clear();
    map.set(key, { at: now(), value });
  };

  function seen(collection: string, equals: Record<string, unknown>, limit: number, after: string | undefined, page: { path: string; data: Rec }[]) {
    const root = PARTICIPANTS.exec(collection)?.[1];
    for (const row of page) if (KEPT.test(row.path)) keep(docs, row.path, row.data as Rec);
    const names = Object.keys(equals);
    // Only reads that hold a committee's whole queue: no other filter than the committee and «in_queue».
    if (!root || names.some((n) => n !== 'assignedCommitteeId' && n !== 'status') || (equals.status && equals.status !== 'in_queue')) return;
    const id = `${collection}|${JSON.stringify(equals)}`;
    const rows = [...((after && paged.get(id)) || []), ...page];
    if (page.length >= limit) { paged.set(id, rows); return; }
    paged.delete(id);
    const byCommittee = new Map<string, Rec[]>();
    if (equals.assignedCommitteeId) byCommittee.set(String(equals.assignedCommitteeId), []);
    for (const row of rows) {
      const committee = String(row.data.assignedCommitteeId || '');
      if (!committee || row.data.status !== 'in_queue') continue;
      if (!byCommittee.has(committee)) byCommittee.set(committee, []);
      byCommittee.get(committee)!.push({ ...row.data, id: row.path.split('/').pop() });
    }
    for (const [committee, list] of byCommittee) keep(queues, `${root}|${committee}`, list);
  }

  const repo: LiveRepo = {
    get: async (path) => {
      const value = await inner.get(path);
      if (KEPT.test(path)) keep(docs, path, value as Rec | null);
      return value;
    },
    queryEquals: async (collection, equals, limit, after) => {
      const page = await inner.queryEquals(collection, equals, limit, after);
      seen(collection, equals, limit ?? 300, after, page as { path: string; data: Rec }[]);
      return page;
    },
    commitAtomically: (input) => inner.commitAtomically(input),
    createAtomically: (list) => inner.createAtomically(list),
    delete: (path) => inner.delete(path),
    patchFields: (path, fields, version) => inner.patchFields(path, fields, version),
  };

  return {
    repo,
    /** `undefined`: not read lately. `null`: read, and not there. */
    doc: (path: string) => fresh(docs.get(path)),
    queue: (root: string, committeeId: string) => fresh(queues.get(`${root}|${committeeId}`)),
    drop(root: string) {
      for (const key of docs.keys()) if (key === root || key.startsWith(`${root}/`)) docs.delete(key);
      for (const key of queues.keys()) if (key.startsWith(`${root}|`)) queues.delete(key);
    },
  };
}
export type TickCache = ReturnType<typeof createTickCache>;
