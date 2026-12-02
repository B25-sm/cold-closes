"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CopyButton, ScoreBar, Section } from "@/components/bits";
import {
  addGenerations,
  postJson,
  setLastProvider,
  updateProspect,
  useOffer,
  useProspects,
} from "@/lib/storage";
import { isBlocked, markOutcome, markSent, summarizeSnapshot, waLink, type Prospect } from "@/lib/pipeline";
import type { CallScriptOnly, Meta, ObjectionsOnly } from "@/lib/schemas";
import type { z } from "zod";

function SentControls({ p, kind, label, text, followUpId }: { p: Prospect; kind: "opener" | "follow_up" | "reactivation"; label: string; text: string; followUpId?: string }) {
  const sent = p.messages.find((m) => m.text === text && m.sent_at);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <CopyButton text={text} />
        {!sent && (
          <Button
            size="lg"
            className="h-12 flex-1 text-base"
            onClick={() => updateProspect(p.id, (x) => markSent(x, { kind, label, text, followUpId }))}
          >
            Mark as sent
          </Button>
        )}
      </div>
      {p.phone && (
        <a
          href={waLink(p.phone, text)}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center rounded-lg border text-base font-medium"
        >
          Open in WhatsApp
        </a>
      )}
      {sent && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">Sent {new Date(sent.sent_at!).toLocaleDateString()}</Badge>
          <Button
            variant={sent.outcome === "got_reply" ? "default" : "outline"}
            className="h-10"
            onClick={() => updateProspect(p.id, (x) => markOutcome(x, sent.id, sent.outcome === "got_reply" ? undefined : "got_reply"))}
          >
            Got reply
          </Button>
          <Button
            variant={sent.outcome === "booked" ? "default" : "outline"}
            className="h-10"
            onClick={() => updateProspect(p.id, (x) => markOutcome(x, sent.id, sent.outcome === "booked" ? undefined : "booked"))}
          >
            Booked call
          </Button>
        </div>
      )}
    </div>
  );
}

export function ProspectView({ prospectId }: { prospectId: string }) {
  const prospects = useProspects();
  const offer = useOffer();
  const p = prospects.find((x) => x.id === prospectId);
  const [busy, setBusy] = useState<"" | "call_script" | "objections">("");
  const [error, setError] = useState("");
  if (!p || !p.result) return <p className="p-4 text-sm text-muted-foreground">Prospect not found on this device.</p>;
  const r = p.result;
  const blocked = isBlocked(p);

  async function extra(part: "call_script" | "objections") {
    if (!p || blocked) return;
    setBusy(part);
    setError("");
    try {
      const res = await postJson<(z.infer<typeof CallScriptOnly> & z.infer<typeof ObjectionsOnly>) & { meta: Meta }>("/api/extra", {
        part,
        offer,
        prospect_text: p.input_text.slice(0, 6000),
        channel: p.channel,
        language: p.language,
        goal: p.goal,
        snapshot_summary: summarizeSnapshot(p.result!),
      });
      updateProspect(p.id, (x) => ({ ...x, result: { ...x.result!, [part]: res[part] } }));
      addGenerations(1);
      setLastProvider(res.meta.provider, res.meta.model);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const s = r.snapshot;
  return (
    <div className="flex flex-col gap-4">
      {blocked && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-3 text-sm font-medium text-destructive">
          Do Not Contact. Messages are hidden and generation is blocked for this prospect.
        </div>
      )}

      <Section title="Snapshot" right={<Badge>Fit {s.fit_score}/10</Badge>}>
        <p className="text-sm">
          <b>{s.business_name}</b> · {s.niche} · {s.location}
        </p>
        <p className="text-sm">Decision-maker guess: {s.decision_maker_guess}</p>
        {s.contact_found && <p className="text-sm">Contact found: {s.contact_found}</p>}
        <p className="text-sm text-muted-foreground">{s.fit_reason}</p>
        <div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Visible evidence</h3>
          <ul className="list-disc pl-5 text-sm">{s.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Pain hypotheses</h3>
          <ul className="space-y-2">
            {s.pain_hypotheses.map((h, i) => (
              <li key={i} className="rounded-lg border p-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span>{h.pain}</span>
                  <Badge variant="outline">{h.confidence}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Evidence: {h.evidence}</p>
              </li>
            ))}
          </ul>
        </div>
        {s.red_flags.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Red flags</h3>
            <ul className="list-disc pl-5 text-sm">{s.red_flags.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
        )}
        {s.unknowns_to_check.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Unknowns to check</h3>
            <ul className="list-disc pl-5 text-sm">{s.unknowns_to_check.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
        )}
      </Section>

      <Section title="Hooks">
        <ul className="list-disc pl-5 text-sm">{r.hooks.map((h, i) => <li key={i}>{h}</li>)}</ul>
      </Section>

      <Section title="Angle">
        <p className="text-sm"><b>Free value:</b> {r.angle.big_fast_value}</p>
        <p className="text-sm">{r.angle.why_it_lands}</p>
        <p className="text-xs text-muted-foreground">Value Equation: {r.angle.value_equation}</p>
      </Section>

      {!blocked && (
        <>
          <Section title="Openers">
            {r.openers.map((o, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{o.label}</Badge>
                  <span className="text-xs text-muted-foreground">{o.word_count} words · {o.channel} · {o.language}</span>
                </div>
                {o.subject && <p className="text-sm"><b>Subject:</b> {o.subject}</p>}
                <p className="whitespace-pre-wrap text-base leading-relaxed">{o.text}</p>
                <p className="text-xs text-muted-foreground">Why: {o.why}</p>
                <SentControls p={p} kind="opener" label={o.label} text={o.text} />
              </div>
            ))}
            {p.channel === "WhatsApp" && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Risk note: cold WhatsApp as a first touch can get your number reported. Prefer a DM first, then the permission bridge.
              </p>
            )}
          </Section>

          <Section title="Follow-ups (each adds new value)">
            {r.follow_ups.map((f, i) => {
              const sched = p.follow_ups.find((x) => x.id === `fu${i}`);
              return (
                <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">Day {f.day_offset}</Badge>
                    {sched && <span className="text-xs text-muted-foreground">due {sched.due_date}{sched.done ? " · done" : ""}</span>}
                  </div>
                  <p className="whitespace-pre-wrap text-base leading-relaxed">{f.text}</p>
                  <p className="text-xs text-muted-foreground">New value: {f.new_value_added}</p>
                  <SentControls p={p} kind="follow_up" label={`Follow-up ${i + 1}`} text={f.text} followUpId={`fu${i}`} />
                </div>
              );
            })}
          </Section>

          <Section title="Reactivation" right={<Badge variant="outline">recontact in {r.nurture_recontact_days} days</Badge>}>
            <p className="whitespace-pre-wrap text-base leading-relaxed">{r.reactivation}</p>
            <SentControls p={p} kind="reactivation" label="Reactivation" text={r.reactivation} followUpId="react" />
          </Section>
        </>
      )}

      {!blocked && (
        <Link href={`/call?prospect=${p.id}`} className="flex h-12 items-center justify-center rounded-lg border-2 border-primary text-base font-medium">
          Start a live call with this prospect
        </Link>
      )}

      <Section title="Call script" right={r.call_script ? undefined : <Button className="h-10" disabled={busy !== "" || blocked} onClick={() => extra("call_script")}>{busy === "call_script" ? "Generating…" : "Generate"}</Button>}>
        {!r.call_script && <p className="text-sm text-muted-foreground">Not generated yet (lite mode skips it to save quota).</p>}
        {r.call_script && (
          <div className="flex flex-col gap-3 text-sm">
            <div>
              <h3 className="text-xs font-semibold uppercase text-muted-foreground">Opener options</h3>
              {r.call_script.opener_options.map((o, i) => (
                <p key={i} className="mt-1"><Badge variant="outline">{o.style}</Badge> “{o.line}” <i className="text-muted-foreground">[{o.tonality}]</i></p>
              ))}
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase text-muted-foreground">Flow</h3>
              <ol className="mt-1 space-y-2">
                {r.call_script.steps.map((st, i) => (
                  <li key={i}><b>{st.stage}:</b> “{st.line}” <i className="text-muted-foreground">[{st.tonality}]</i></li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase text-muted-foreground">Branches</h3>
              {r.call_script.branches.map((b, i) => (
                <details key={i} className="mt-1 rounded-lg border p-2">
                  <summary className="cursor-pointer font-medium">{b.trigger}</summary>
                  <ul className="mt-1 space-y-1">
                    {b.lines.map((l, j) => <li key={j}>“{l.line}” <i className="text-muted-foreground">[{l.tonality}]</i></li>)}
                  </ul>
                </details>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section title="Likely objections" right={r.objections ? undefined : <Button className="h-10" disabled={busy !== "" || blocked} onClick={() => extra("objections")}>{busy === "objections" ? "Generating…" : "Generate"}</Button>}>
        {!r.objections && <p className="text-sm text-muted-foreground">Not generated yet.</p>}
        {r.objections?.map((o, i) => (
          <div key={i} className="rounded-lg border p-3 text-sm">
            <div className="flex items-center gap-2"><Badge variant="outline">{o.type}</Badge><b>{o.objection}</b></div>
            <p className="mt-1">{o.response}</p>
            <p className="mt-1 text-xs text-muted-foreground">Method: {o.method}</p>
          </div>
        ))}
      </Section>

      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <Section title="Quality report" right={r.meta && <Badge variant="outline">{r.meta.provider} · {r.meta.model}{r.meta.critic ? " · critic" : ""}</Badge>}>
        {Object.entries(r.quality.scores).map(([k, v]) => <ScoreBar key={k} label={k} value={v} />)}
        <p className="text-sm">{r.quality.notes}</p>
        {r.quality.risk_notes.length > 0 && (
          <ul className="list-disc pl-5 text-sm text-amber-700 dark:text-amber-400">{r.quality.risk_notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        )}
        {r.meta?.note && <p className="text-xs text-muted-foreground">{r.meta.note}</p>}
      </Section>
    </div>
  );
}
