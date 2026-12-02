"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { CopyButton, Section } from "@/components/bits";
import { saveSettings, useNow, useProspects, useSettings } from "@/lib/storage";
import { attemptsByDay, dateKey, funnel, streak, topWinners, type FunnelRow } from "@/lib/pipeline";

function FunnelTable({ rows, title }: { rows: FunnelRow[]; title: string }) {
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  return (
    <Section title={title}>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Nothing sent yet.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr><th className="py-1 pr-2">&nbsp;</th><th className="px-2">Sent</th><th className="px-2">Replied</th><th className="px-2">Booked</th><th className="px-2">Won</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t">
                  <td className="py-2 pr-2 font-medium">{r.key}</td>
                  <td className="px-2 tabular-nums">{r.sent}</td>
                  <td className="px-2 tabular-nums">{r.replied} <span className="text-xs text-muted-foreground">{pct(r.replied, r.sent)}</span></td>
                  <td className="px-2 tabular-nums">{r.booked} <span className="text-xs text-muted-foreground">{pct(r.booked, r.sent)}</span></td>
                  <td className="px-2 tabular-nums">{r.won}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export default function StatsPage() {
  const prospects = useProspects();
  const { target } = useSettings();
  const byDay = useMemo(() => attemptsByDay(prospects), [prospects]);
  const now = useNow();
  const today = now ? (byDay[dateKey(now)] ?? 0) : 0;
  const st = now ? streak(byDay, target, now) : 0;
  const winners = useMemo(() => topWinners(prospects, 5), [prospects]);
  const pctDone = Math.min(100, Math.round((today / Math.max(1, target)) * 100));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-xl font-bold">Stats</h1>

      <Section title="Rule of 100" right={<Badge variant="secondary">Streak: {st} day{st === 1 ? "" : "s"}</Badge>}>
        <div className="flex items-end justify-between">
          <p className="text-4xl font-bold tabular-nums">{today}<span className="text-xl text-muted-foreground"> / {target}</span></p>
          <p className="text-sm text-muted-foreground">sent today</p>
        </div>
        <div className="h-3 rounded bg-muted"><div className="h-3 rounded bg-primary" style={{ width: `${pctDone}%` }} /></div>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="target">Daily target</label>
          <Input id="target" type="number" min={1} max={1000} className="h-10 w-24 text-base" value={target}
            onChange={(e) => saveSettings({ target: Math.max(1, Math.min(1000, Number(e.target.value) || 1)) })} />
        </div>
        <p className="text-xs text-muted-foreground">Counts every opener and follow-up you mark as sent. A streak is consecutive days at or above the target.</p>
      </Section>

      <FunnelTable title="Funnel by channel" rows={funnel(prospects, "channel")} />
      <FunnelTable title="Funnel by opener label" rows={funnel(prospects, "label")} />

      <Section title="Top winning messages">
        {winners.length === 0 && (
          <p className="text-sm text-muted-foreground">
            None yet. On a prospect, press “Got reply” or “Booked call” under a message you sent. Those become winners and are sent with your next generations so the AI matches their style.
          </p>
        )}
        {winners.map((w, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={w.outcome === "booked" ? "default" : "secondary"}>{w.outcome === "booked" ? "Booked call" : "Got reply"}</Badge>
              <span className="text-xs text-muted-foreground">{w.channel} · {w.label}</span>
              <Link href={`/prospect/${w.prospectId}`} className="ml-auto text-xs underline">open</Link>
            </div>
            <p className="whitespace-pre-wrap text-sm">{w.text}</p>
            <CopyButton text={w.text} />
          </div>
        ))}
      </Section>
    </main>
  );
}
