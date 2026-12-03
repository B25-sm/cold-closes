"use client";

import { useSyncStatus } from "@/lib/sync";

const LABEL = {
  idle: "",
  loading: "Loading…",
  saving: "Saving…",
  synced: "☁ Saved",
  offline: "Offline: saved on this device",
  error: "Sync problem, retrying",
  too_big: "Too big to sync: export & clean up",
} as const;

export function SyncBadge() {
  const { status } = useSyncStatus();
  if (status === "idle") return null;
  const bad = status === "error" || status === "too_big" || status === "offline";
  return <span className={bad ? "text-amber-600" : ""}>{LABEL[status]}</span>;
}
