"use client";

import { useEffect } from "react";
import { startSync } from "@/lib/sync";

/** Starts background sync with the server copy of your data (once per page load). */
export function SyncProvider() {
  useEffect(() => startSync(), []);
  return null;
}
