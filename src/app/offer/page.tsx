"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScoreBar, Section } from "@/components/bits";
import { addGenerations, postJson, saveOffer, setLastProvider, useOffer, offerMissing } from "@/lib/storage";
import type { OfferCheck, OfferProfile, Meta } from "@/lib/schemas";

type Check = OfferCheck & { meta?: Meta };

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  multiline?: boolean;
  placeholder?: string;
}) {
  const id = props.label.replace(/\W+/g, "-");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{props.label}</Label>
      {props.multiline ? (
        <Textarea id={id} rows={3} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} className="text-base" />
      ) : (
        <Input id={id} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} className="h-12 text-base" />
      )}
      {props.hint && <p className="text-xs text-muted-foreground">{props.hint}</p>}
    </div>
  );
}

export default function OfferPage() {
  const offer = useOffer();
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState(false);

  const set = <K extends keyof OfferProfile>(k: K, v: OfferProfile[K]) => {
    saveOffer({ ...offer, [k]: v });
    setSavedAt(true);
  };
  const bfv = [0, 1, 2].map((i) => offer.big_fast_values[i] ?? "");
  const setBfv = (i: number, v: string) => {
    const next = [...bfv];
    next[i] = v;
    set("big_fast_values", next.filter((x, idx) => x.trim() || idx < i));
  };
  const missing = offerMissing(offer);

  async function sharpen() {
    setBusy(true);
    setError("");
    try {
      const r = await postJson<Check>("/api/offer-check", { offer });
      setCheck(r);
      addGenerations(1);
      if (r.meta) setLastProvider(r.meta.provider, r.meta.model);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <div>
        <h1 className="text-xl font-bold">My offer</h1>
        <p className="mt-1 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Only add public info.
        </p>
        {missing.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">Required before your first generation: {missing.join(", ")}.</p>
        )}
        {savedAt && <p className="mt-1 text-xs text-green-600">Saved on this device ✓ (autosaves)</p>}
      </div>

      <Section title="About you">
        <Field label="My name" value={offer.name} onChange={(v) => set("name", v)} />
        <Field label="Business" value={offer.business} onChange={(v) => set("business", v)} />
        <Field label="Languages I write/speak" value={offer.languages} onChange={(v) => set("languages", v)} placeholder="English, Hinglish" />
        <Field label="What I sell" value={offer.what_i_sell} onChange={(v) => set("what_i_sell", v)} multiline placeholder="e.g. Instagram Reels management for cafés: 12 Reels/month, shot and edited" />
      </Section>

      <Section title="Ideal customer (ICP)">
        <Field label="Industry" value={offer.icp_industry} onChange={(v) => set("icp_industry", v)} />
        <Field label="Size" value={offer.icp_size} onChange={(v) => set("icp_size", v)} placeholder="1–3 outlets, under 10 staff" />
        <Field label="Location" value={offer.icp_location} onChange={(v) => set("icp_location", v)} />
        <Field label="Decision-maker" value={offer.icp_decision_maker} onChange={(v) => set("icp_decision_maker", v)} placeholder="Owner / founder" />
      </Section>

      <Section title="Outcome and proof">
        <Field label="Dream outcome" value={offer.dream_outcome} onChange={(v) => set("dream_outcome", v)} multiline />
        <Field label="Time to first result" value={offer.time_to_result} onChange={(v) => set("time_to_result", v)} />
        <Field
          label="Proof (the ONLY proof messages may cite)"
          value={offer.proof}
          onChange={(v) => set("proof", v)}
          multiline
          hint="Real, verifiable results only. No proof yet? Write 'No proof yet, first clients free for testimonials'."
        />
        <Field label="Guarantee" value={offer.guarantee} onChange={(v) => set("guarantee", v)} />
        <Field label="Price range (never used in first messages)" value={offer.price_range} onChange={(v) => set("price_range", v)} />
        <Field label="Calendar link" value={offer.calendar_link} onChange={(v) => set("calendar_link", v)} />
      </Section>

      <Section title="Big Fast Value (up to 3 free items)">
        {bfv.map((v, i) => (
          <Field key={i} label={`Free item ${i + 1}`} value={v} onChange={(x) => setBfv(i, x)} placeholder={i === 0 ? "free 10-min audit video" : ""} />
        ))}
      </Section>

      <Section title="Value proposition">
        <Field label={'"I do X through Y to get Z"'} value={offer.saad_vp} onChange={(v) => set("saad_vp", v)} multiline />
        <Field label={'"I help [who] get [result] in [time] without [effort], [proof]"'} value={offer.hormozi_vp} onChange={(v) => set("hormozi_vp", v)} multiline />
      </Section>

      <Button size="lg" className="h-14 text-base" onClick={sharpen} disabled={busy || !offer.what_i_sell.trim()}>
        {busy ? "Sharpening…" : "Sharpen my offer"}
      </Button>
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {check && (
        <Section title="Offer check">
          <div className="flex flex-col gap-2">
            <ScoreBar label="Dream outcome" value={check.scores.dream_outcome} />
            <ScoreBar label="Perceived likelihood" value={check.scores.perceived_likelihood} />
            <ScoreBar label="Time delay (10 = fast)" value={check.scores.time_delay} />
            <ScoreBar label="Effort (10 = effortless)" value={check.scores.effort} />
          </div>
          <p className="text-sm">{check.verdict}</p>
          <div>
            <h3 className="mb-1 text-sm font-semibold">Weaknesses</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {check.weaknesses.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground">I do X through Y to get Z</p>
            <p className="my-1 text-sm">{check.saad_vp}</p>
            <Button variant="secondary" className="h-10" onClick={() => set("saad_vp", check.saad_vp)}>Use this</Button>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground">I help [who] get [result]…</p>
            <p className="my-1 text-sm">{check.hormozi_vp}</p>
            <Button variant="secondary" className="h-10" onClick={() => set("hormozi_vp", check.hormozi_vp)}>Use this</Button>
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">Lead-magnet ideas</h3>
            <ul className="space-y-2">
              {check.lead_magnet_ideas.map((idea, i) => (
                <li key={i} className="flex items-start justify-between gap-2 rounded-lg border p-3 text-sm">
                  <span>{idea}</span>
                  <Button
                    variant="secondary"
                    className="h-9 shrink-0"
                    disabled={offer.big_fast_values.length >= 3 || offer.big_fast_values.includes(idea)}
                    onClick={() => set("big_fast_values", [...offer.big_fast_values, idea])}
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}
    </main>
  );
}
