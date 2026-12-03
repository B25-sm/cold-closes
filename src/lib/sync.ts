"use client";

import { useSyncExternalStore } from "react";
import { applyRemote, readLocalDoc } from "./storage";
import { isEmptyDoc, mergeDocs, type SyncDoc } from "./sync-merge";

export type SyncState = { status: "idle" | "loading" | "saving" | "synced" | "offline" | "error" | "too_big"; at: number };

const IDLE: SyncState = { status: "idle", at: 0 };
let state: SyncState = { status: "idle", at: 0 };
const subs = new Set<() => void>();
const setState = (status: SyncState["status"]) => {
  state = { status, at: status === "synced" ? Date.now() : state.at };
  subs.forEach((s) => s());
};
export const useSyncStatus = () =>
  useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => state, () => IDLE);

const META = "cc.sync";
type Meta = { etag: string | null; dirty: boolean };
const getMeta = (): Meta => {
  try {
    return { etag: null, dirty: false, ...JSON.parse(localStorage.getItem(META) ?? "{}") };
  } catch {
    return { etag: null, dirty: false };
  }
};
const setMeta = (m: Meta) => localStorage.setItem(META, JSON.stringify(m));

const MAX_BYTES = 4_200_000; // Vercel request body limit is 4.5 MB
let version = 0; // bumps on every local change
let busy = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

async function put(doc: SyncDoc, ifMatch: string | null) {
  const body = JSON.stringify({ doc, ifMatch });
  if (body.length > MAX_BYTES) return { tooBig: true as const };
  const res = await fetch("/api/sync", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: body.length < 60_000,
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

/** One full cycle: read the server copy, merge if needed, save if needed. Safe to call any time. */
async function run() {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    for (let guard = 0; guard < 4; guard++) {
      const meta = getMeta();
      setState(meta.dirty ? "saving" : "loading");
      const r = await fetch("/api/sync", { cache: "no-store" });
      if (!r.ok) throw new Error(`read ${r.status}`);
      const { doc: remote, etag } = (await r.json()) as { doc: SyncDoc | null; etag: string | null };
      const local = readLocalDoc();
      const v0 = version;
      const needMerge = meta.dirty || meta.etag === null;

      if (!remote) {
        if (isEmptyDoc(local)) {
          setMeta({ etag: null, dirty: false });
          break;
        }
        const out = await put(local, null);
        if ("tooBig" in out) return setState("too_big");
        if (!out.res.ok) throw new Error(`write ${out.res.status}`);
        setMeta({ etag: out.json.etag, dirty: version !== v0 });
      } else if (!needMerge) {
        if (meta.etag !== etag) applyRemote(remote); // another device saved newer data
        setMeta({ etag, dirty: false });
        break;
      } else {
        const merged = isEmptyDoc(local) ? remote : mergeDocs(local, remote);
        applyRemote(merged);
        const out = await put(merged, etag);
        if ("tooBig" in out) return setState("too_big");
        if (out.res.status === 409) continue; // lost a race: loop and merge again
        if (!out.res.ok) throw new Error(`write ${out.res.status}`);
        setMeta({ etag: out.json.etag, dirty: version !== v0 });
      }
      if (getMeta().dirty) continue; // edited while saving: go around again
      break;
    }
    setState("synced");
  } catch {
    setState(navigator.onLine ? "error" : "offline");
  } finally {
    busy = false;
    if (again) {
      again = false;
      schedule(500);
    }
  }
}

function schedule(ms = 1500) {
  clearTimeout(timer);
  timer = setTimeout(run, ms);
}

export function startSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("cc:dirty", () => {
    version++;
    setMeta({ ...getMeta(), dirty: true });
    setState("saving");
    schedule();
  });
  window.addEventListener("online", () => run());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (getMeta().dirty) run(); // save before the tab goes away
    } else run();
  });
  setInterval(() => {
    if (document.visibilityState === "visible") run(); // pick up changes from other devices; retry failed saves
  }, 45_000);
  run();
}
