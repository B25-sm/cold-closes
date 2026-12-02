"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { selectClass } from "@/components/bits";
import { ProspectView } from "@/components/prospect-view";
import { ReplyCoachPanel } from "@/components/reply-coach";
import { updateProspect, useProspects } from "@/lib/storage";
import { STAGES, setStage, type Stage } from "@/lib/pipeline";

export default function ProspectPage() {
  const { id } = useParams<{ id: string }>();
  const p = useProspects().find((x) => x.id === id);
  if (!p) {
    return (
      <main className="mx-auto max-w-3xl p-4">
        <p className="text-sm text-muted-foreground">Prospect not found on this device.</p>
        <Link href="/pipeline" className="text-sm underline">Back to pipeline</Link>
      </main>
    );
  }
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <div>
        <Link href="/pipeline" className="text-sm text-muted-foreground underline">← Pipeline</Link>
        <h1 className="mt-1 text-xl font-bold">{p.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">{p.channel}</Badge>
          <span>{p.language}</span>
          {p.phone && <span>+{p.phone}</span>}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium" htmlFor="stage">Stage</label>
        <select id="stage" className={selectClass} value={p.stage} onChange={(e) => updateProspect(p.id, (x) => setStage(x, e.target.value as Stage))}>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {p.stage !== "Do Not Contact" && <ReplyCoachPanel prospectId={p.id} />}
      {p.stage === "Do Not Contact" && p.replies.length > 0 && <ReplyCoachPanel prospectId={p.id} />}
      <ProspectView prospectId={p.id} />
    </main>
  );
}
