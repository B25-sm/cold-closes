"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Section, selectClass } from "@/components/bits";
import { ImagePicker } from "@/components/image-picker";
import type { PreparedImages } from "@/lib/images";
import { ProspectView } from "@/components/prospect-view";
import {
  addGenerations,
  offerMissing,
  postJson,
  setLastProvider,
  upsertProspect,
  useOffer,
  useProspects,
} from "@/lib/storage";
import { findBlocked, newProspect, relevantWinners } from "@/lib/pipeline";
import { CHANNELS, GOALS, GOAL_LABELS, type GenerateRequest, type Outreach } from "@/lib/schemas";

const LANGS = ["English", "Hinglish", "Hindi", "Other", "Match prospect"] as const;

export default function NewProspectPage() {
  const offer = useOffer();
  const prospects = useProspects();
  const [text, setText] = useState("");
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>("Instagram DM");
  const [langChoice, setLangChoice] = useState<(typeof LANGS)[number]>("English");
  const [otherLang, setOtherLang] = useState("");
  const [goal, setGoal] = useState<(typeof GOALS)[number]>("permission");
  const [quality, setQuality] = useState<"fast" | "max">("fast");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prepared, setPrepared] = useState<PreparedImages | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const missing = offerMissing(offer);
  const language = langChoice === "Other" ? otherLang.trim() || "English" : langChoice;

  async function generate() {
    setError("");
    if (missing.length) return setError(`Finish your offer first: ${missing.join(", ")}.`);
    if (text.trim().length < 20 && !prepared?.images.length) return setError("Add at least one screenshot or paste some bio/captions.");
    const hit = findBlocked(prospects, text);
    if (hit) return setError(`${hit.name} is marked Do Not Contact. Not generating.`);
    setBusy(true);
    try {
      const body: GenerateRequest = {
        offer,
        prospect_text: text,
        channel,
        language,
        goal,
        quality,
        winners: relevantWinners(prospects, channel),
        images: prepared?.images ?? [],
        lite_image: prepared?.liteImage,
      };
      const result = await postJson<Outreach>("/api/generate", body);
      const hit2 = findBlocked(prospects, text, result.snapshot.business_name);
      if (hit2) throw new Error(`${hit2.name} is marked Do Not Contact. Result discarded.`);
      const p = newProspect({ result, input_text: text, channel, language, goal });
      upsertProspect(p); // auto-save to the pipeline
      addGenerations(quality === "max" ? 2 : 1);
      if (result.meta) setLastProvider(result.meta.provider, result.meta.model);
      setCurrentId(p.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-xl font-bold">New prospect</h1>
      {missing.length > 0 && (
        <p className="rounded-md bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Set up your <Link href="/offer" className="underline">offer</Link> first. Missing: {missing.join(", ")}.
        </p>
      )}

      <Section title="What do you know about them?">
        <ImagePicker onChange={setPrepared} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txt">Bio, captions, reviews, notes</Label>
          <Textarea id="txt" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste public info only…" className="text-base" />
        </div>
      </Section>

      <Section title="Settings">
        <div className="flex flex-col gap-1.5">
          <Label>Channel</Label>
          <select className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
            {CHANNELS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Language</Label>
          <select className={selectClass} value={langChoice} onChange={(e) => setLangChoice(e.target.value as typeof langChoice)}>
            {LANGS.map((c) => <option key={c}>{c}</option>)}
          </select>
          {langChoice === "Other" && <Input className="h-12 text-base" placeholder="e.g. Marathi, Tamil, Spanish" value={otherLang} onChange={(e) => setOtherLang(e.target.value)} />}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Goal</Label>
          <select className={selectClass} value={goal} onChange={(e) => setGoal(e.target.value as typeof goal)}>
            {GOALS.map((g) => <option key={g} value={g}>{GOAL_LABELS[g]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Quality</Label>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={quality === "fast" ? "default" : "outline"} className="h-12" onClick={() => setQuality("fast")}>Fast</Button>
            <Button type="button" variant={quality === "max" ? "default" : "outline"} className="h-12" onClick={() => setQuality("max")}>Max (uses 2 credits)</Button>
          </div>
        </div>
      </Section>

      <Button size="lg" className="h-14 text-base" onClick={generate} disabled={busy}>
        {busy ? (quality === "max" ? "Writing + critic pass… (up to a minute)" : "Writing…") : "Generate"}
      </Button>
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {currentId && (
        <>
          <Link href={`/prospect/${currentId}`} className="text-sm underline">Open prospect page (reply coach)</Link>
          <ProspectView prospectId={currentId} />
        </>
      )}
    </main>
  );
}
