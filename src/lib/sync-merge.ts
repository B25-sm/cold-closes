// Pure merge logic for syncing the browser's data with the server copy (unit-tested).
import type { OfferProfile } from "./schemas.ts";
import type { Prospect, Stage } from "./pipeline.ts";

export interface SyncDoc {
  v: 1;
  saved_at: string;
  offer: OfferProfile;
  prospects: Prospect[];
  settings: { target: number };
  /** Tombstones: prospect ids deleted on some device, so a merge doesn't resurrect them. */
  deleted_ids: string[];
}

const STAGE_RANK: Record<Stage, number> = {
  New: 0, Contacted: 1, Replied: 2, "Call booked": 3, Nurture: 3, Lost: 3, Won: 4, "Do Not Contact": 5,
};

/** How much has happened on this prospect; the busier copy wins a conflict. */
export function activity(p: Prospect): number {
  return (
    p.messages.length * 3 +
    p.messages.filter((m) => m.outcome).length * 2 +
    p.replies.length * 3 +
    p.follow_ups.filter((f) => f.done).length * 2 +
    STAGE_RANK[p.stage]
  );
}

const hasOffer = (o: OfferProfile | undefined) => !!o && !!(o.name.trim() || o.business.trim() || o.what_i_sell.trim());

export function isEmptyDoc(d: Pick<SyncDoc, "offer" | "prospects">): boolean {
  return d.prospects.length === 0 && !hasOffer(d.offer);
}

export function mergeDocs(local: SyncDoc, remote: SyncDoc): SyncDoc {
  const deleted = new Set([...local.deleted_ids, ...remote.deleted_ids]);
  const byId = new Map<string, Prospect>();
  for (const p of [...remote.prospects, ...local.prospects]) {
    if (deleted.has(p.id)) continue;
    const cur = byId.get(p.id);
    if (!cur) {
      byId.set(p.id, p);
      continue;
    }
    // Safety first: Do Not Contact always wins. Otherwise the busier copy wins; ties go to local (the later arrival).
    if (cur.stage === "Do Not Contact" && p.stage !== "Do Not Contact") continue;
    if (p.stage === "Do Not Contact" && cur.stage !== "Do Not Contact") byId.set(p.id, p);
    else if (activity(p) >= activity(cur)) byId.set(p.id, p);
  }
  const prospects = [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    v: 1,
    saved_at: new Date().toISOString(),
    offer: hasOffer(local.offer) ? local.offer : remote.offer,
    prospects,
    settings: local.settings ?? remote.settings,
    deleted_ids: [...deleted].slice(-2000),
  };
}
