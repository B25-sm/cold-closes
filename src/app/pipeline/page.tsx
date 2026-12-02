"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CopyButton, Section, selectClass } from "@/components/bits";
import { deleteProspect, exportAll, importAll, updateProspect, useNow, useProspects } from "@/lib/storage";
import { STAGES, dueToday, markSent, setStage, type Stage } from "@/lib/pipeline";

export default function PipelinePage() {
  const prospects = useProspects();
  const [q, setQ] = useState("");
  const [stage, setStageFilter] = useState<"All" | Stage>("All");
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const now = useNow();
  const due = useMemo(() => (now ? dueToday(prospects, now) : []), [prospects, now]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return prospects.filter(
      (p) => (stage === "All" || p.stage === stage) && (!s || `${p.name} ${p.channel} ${p.input_text}`.toLowerCase().includes(s)),
    );
  }, [prospects, q, stage]);

  function doExport() {
    const blob = new Blob([exportAll()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cold-closer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function doImport(f: File | undefined) {
    if (!f) return;
    try {
      const r = importAll(await f.text());
      setMsg(`Imported ${r.prospects} prospects.`);
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-xl font-bold">Pipeline</h1>

      <Section title={`Due today (${due.length})`}>
        {due.length === 0 && <p className="text-sm text-muted-foreground">Nothing due. Go find 100 new prospects.</p>}
        {due.map((d) => {
          const p = prospects.find((x) => x.id === d.prospectId)!;
          return (
            <div key={d.prospectId + d.followUp.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/prospect/${p.id}`} className="font-medium underline">{p.name}</Link>
                <Badge variant={d.overdueDays > 0 ? "destructive" : "secondary"}>
                  {d.followUp.kind === "reactivation" ? "Reactivate" : `Day ${d.followUp.day_offset}`}
                  {d.overdueDays > 0 ? ` · ${d.overdueDays}d late` : ""}
                </Badge>
              </div>
              <p className="whitespace-pre-wrap text-sm">{d.followUp.text}</p>
              <div className="flex gap-2">
                <CopyButton text={d.followUp.text} />
                <Button
                  size="lg"
                  className="h-12 flex-1 text-base"
                  onClick={() => updateProspect(p.id, (x) => markSent(x, { kind: d.followUp.kind, label: d.followUp.kind === "reactivation" ? "Reactivation" : `Follow-up (day ${d.followUp.day_offset})`, text: d.followUp.text, followUpId: d.followUp.id }))}
                >
                  Mark as sent
                </Button>
              </div>
            </div>
          );
        })}
      </Section>

      <div className="flex flex-col gap-2">
        <Input className="h-12 text-base" placeholder="Search prospects…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={selectClass} value={stage} onChange={(e) => setStageFilter(e.target.value as typeof stage)}>
          <option>All</option>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        {list.length === 0 && <p className="text-sm text-muted-foreground">No prospects yet. Generate one from the New tab.</p>}
        {list.map((p) => (
          <div key={p.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <Link href={`/prospect/${p.id}`} className="font-medium underline">{p.name}</Link>
              <Badge variant={p.stage === "Do Not Contact" ? "destructive" : "secondary"}>{p.stage}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {p.channel} · {new Date(p.created_at).toLocaleDateString()} · {p.messages.filter((m) => m.sent_at).length} sent
            </p>
            <div className="flex gap-2">
              <select className={`${selectClass} h-10`} value={p.stage} onChange={(e) => updateProspect(p.id, (x) => setStage(x, e.target.value as Stage))}>
                {STAGES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <Button variant="outline" className="h-10" onClick={() => confirm(`Delete ${p.name}?`) && deleteProspect(p.id)}>Delete</Button>
            </div>
          </div>
        ))}
      </div>

      <Section title="Backup">
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="h-12 flex-1" onClick={doExport}>Export JSON</Button>
          <Button variant="secondary" size="lg" className="h-12 flex-1" onClick={() => file.current?.click()}>Import JSON</Button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { doImport(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {msg && <p className="text-sm">{msg}</p>}
        <p className="text-xs text-muted-foreground">Your data lives only in this browser. Export regularly.</p>
      </Section>
    </main>
  );
}
