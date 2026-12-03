"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { emptyOffer, type OfferProfile } from "./schemas";
import { dateKey, type Prospect } from "./pipeline";
import type { SyncDoc } from "./sync-merge";

// ---- tiny localStorage store with useSyncExternalStore ----
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, initial: T): T {
  if (typeof window === "undefined") return initial;
  const raw = window.localStorage.getItem(key);
  const c = cache.get(key);
  if (c && c.raw === raw) return c.value as T;
  let value: T = initial;
  try {
    if (raw) value = JSON.parse(raw) as T;
  } catch {}
  cache.set(key, { raw, value });
  return value;
}

let applyingRemote = false;

export function writeKey<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
  listeners.get(key)?.forEach((l) => l());
  // Offer, prospects, settings and tombstones are synced to the server; tell the sync engine something changed.
  if (!applyingRemote && SYNCED_KEYS.has(key)) window.dispatchEvent(new Event("cc:dirty"));
}

function useKey<T>(key: string, initial: T): T {
  return useSyncExternalStore(
    (cb) => {
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(cb);
      const onStorage = (e: StorageEvent) => e.key === key && cb();
      window.addEventListener("storage", onStorage);
      return () => {
        set!.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => read(key, initial),
    () => initial,
  );
}

const EMPTY_PROSPECTS: Prospect[] = [];
const DEFAULT_OFFER = emptyOffer();
const DEFAULT_SETTINGS = { target: 100 };
const DEFAULT_USAGE = { date: "", count: 0 };
const DEFAULT_LAST = { provider: "", model: "" };

const SYNCED_KEYS = new Set(["cc.offer", "cc.prospects", "cc.settings", "cc.deleted"]);

export const K = {
  offer: "cc.offer",
  prospects: "cc.prospects",
  settings: "cc.settings",
  usage: "cc.usage",
  last: "cc.lastProvider",
  deleted: "cc.deleted",
} as const;

const EMPTY_IDS: string[] = [];

// ---- offer ----
export const useOffer = () => useKey<OfferProfile>(K.offer, DEFAULT_OFFER);
export const saveOffer = (o: OfferProfile) => writeKey(K.offer, o);
export function offerMissing(o: OfferProfile): string[] {
  const m: string[] = [];
  if (!o.name.trim()) m.push("your name");
  if (!o.business.trim()) m.push("your business");
  if (!o.what_i_sell.trim()) m.push("what you sell");
  if (!o.dream_outcome.trim()) m.push("the dream outcome");
  if (!o.proof.trim()) m.push("proof (write 'No proof yet' if none)");
  if (!o.big_fast_values.some((v) => v.trim())) m.push("at least one Big Fast Value");
  return m;
}

// ---- prospects ----
export const useProspects = () => useKey<Prospect[]>(K.prospects, EMPTY_PROSPECTS);
export const getProspects = () => read<Prospect[]>(K.prospects, EMPTY_PROSPECTS);
export const setProspects = (list: Prospect[]) => writeKey(K.prospects, list);
export function upsertProspect(p: Prospect) {
  const list = getProspects();
  const i = list.findIndex((x) => x.id === p.id);
  setProspects(i >= 0 ? list.map((x) => (x.id === p.id ? p : x)) : [p, ...list]);
}
export function updateProspect(id: string, fn: (p: Prospect) => Prospect) {
  const p = getProspects().find((x) => x.id === id);
  if (p) upsertProspect(fn(p));
}
export function deleteProspect(id: string) {
  writeKey(K.deleted, [...read<string[]>(K.deleted, EMPTY_IDS), id].slice(-2000));
  setProspects(getProspects().filter((p) => p.id !== id));
}

// ---- settings (Rule of 100 target) ----
export const useSettings = () => useKey(K.settings, DEFAULT_SETTINGS);
export const saveSettings = (s: { target: number }) => writeKey(K.settings, s);

// ---- usage counter + last provider ----
/** null during prerender/hydration, then the current Date (avoids server/client clock mismatches). */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return now;
}

export function useGenerationsToday(): number {
  const u = useKey(K.usage, DEFAULT_USAGE);
  const now = useNow();
  return now && u.date === dateKey(now) ? u.count : 0;
}
export function addGenerations(n: number) {
  const today = dateKey(new Date());
  const u = read(K.usage, DEFAULT_USAGE);
  writeKey(K.usage, { date: today, count: (u.date === today ? u.count : 0) + n });
}
export const useLastProvider = () => useKey(K.last, DEFAULT_LAST);
export const setLastProvider = (provider: string, model: string) => writeKey(K.last, { provider, model });

// ---- export / import ----
export function exportAll(): string {
  return JSON.stringify(
    {
      version: 1,
      exported_at: new Date().toISOString(),
      offer: read(K.offer, DEFAULT_OFFER),
      prospects: getProspects(),
      settings: read(K.settings, DEFAULT_SETTINGS),
    },
    null,
    2,
  );
}

export function importAll(json: string): { prospects: number } {
  const d = JSON.parse(json) as { offer?: OfferProfile; prospects?: Prospect[]; settings?: { target: number } };
  if (!d || typeof d !== "object" || !Array.isArray(d.prospects)) throw new Error("Not a Cold Closer export");
  const existing = getProspects();
  const byId = new Map(existing.map((p) => [p.id, p]));
  for (const p of d.prospects) if (p && p.id && p.name) byId.set(p.id, p);
  setProspects([...byId.values()]);
  if (d.offer) saveOffer({ ...emptyOffer(), ...d.offer });
  if (d.settings?.target) saveSettings(d.settings);
  return { prospects: d.prospects.length };
}

// ---- client fetch helper ----
export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Logged out");
  }
  if (res.status === 413) throw new Error("Images too large");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

// ---- server sync helpers (used by lib/sync.ts) ----
export function readLocalDoc(): SyncDoc {
  return {
    v: 1,
    saved_at: new Date().toISOString(),
    offer: { ...emptyOffer(), ...read(K.offer, DEFAULT_OFFER) },
    prospects: getProspects(),
    settings: read(K.settings, DEFAULT_SETTINGS),
    deleted_ids: read<string[]>(K.deleted, EMPTY_IDS),
  };
}

/** Replace local data with a server/merged document without marking it as a local edit. */
export function applyRemote(doc: SyncDoc) {
  applyingRemote = true;
  try {
    writeKey(K.offer, { ...emptyOffer(), ...doc.offer });
    writeKey(K.prospects, doc.prospects);
    writeKey(K.settings, doc.settings);
    writeKey(K.deleted, doc.deleted_ids);
  } finally {
    applyingRemote = false;
  }
}
