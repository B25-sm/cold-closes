"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScoreBar, Section, selectClass } from "@/components/bits";
import { MicButton } from "@/components/mic-button";
import { addGenerations, postJson, setLastProvider, useOffer, useProspects } from "@/lib/storage";
import { summarizeSnapshot } from "@/lib/pipeline";
import { DIFFICULTIES, type Meta, type PracticeScore, type Turn } from "@/lib/schemas";

const DEFAULT_PERSONA = "Owner of a small local business. Gets cold calls often and is wary of salespeople. Cares about getting more customers but has been burned by agencies before.";
type TurnRes = { action: "turn"; prospect_line: string; mood: string; hint: string; meta: Meta };
type ScoreRes = PracticeScore & { action: "score"; meta: Meta };

export function Practice() {
  const offer = useOffer();
  const prospects = useProspects();
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>("skeptical");
  const [pid, setPid] = useState("");
  const [persona, setPersona] = useState(DEFAULT_PERSONA);
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [line, setLine] = useState("");
  const [hint, setHint] = useState("");
  const [mood, setMood] = useState("");
  const [showHints, setShowHints] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [score, setScore] = useState<ScoreRes | null>(null);

  const started = transcript.length > 0;
  const p = prospects.find((x) => x.id === pid);
  const personaText = p?.result ? `${persona}\nThis prospect: ${summarizeSnapshot(p.result)}` : persona;
  const base = { offer, persona: personaText, difficulty, language: "English" };

  function start() {
    setScore(null);
    setHint("");
    setMood("");
    setError("");
    setTranscript([{ who: "them", text: "Hello?" }]); // you open the call
  }

  async function send() {
    const text = line.trim();
    if (!text) return;
    setBusy(true);
    setError("");
    const next: Turn[] = [...transcript, { who: "me", text }];
    setTranscript(next);
    setLine("");
    try {
      const r = await postJson<TurnRes>("/api/practice", { ...base, action: "turn", transcript: next });
      setTranscript([...next, { who: "them", text: r.prospect_line }]);
      setHint(r.hint);
      setMood(r.mood);
      setLastProvider(r.meta.provider, r.meta.model);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (transcript.filter((t) => t.who === "me").length === 0) return setError("Say at least one line first.");
    setBusy(true);
    setError("");
    try {
      const r = await postJson<ScoreRes>("/api/practice", { ...base, action: "score", transcript });
      setScore(r);
      addGenerations(1);
      setLastProvider(r.meta.provider, r.meta.model);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!started && !score && (
        <Section title="Set up the practice call">
          <div className="flex flex-col gap-1.5">
            <Label>Difficulty</Label>
            <select className={selectClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Practice on a real prospect (optional)</Label>
            <select className={selectClass} value={pid} onChange={(e) => setPid(e.target.value)}>
              <option value="">Generic prospect</option>
              {prospects.filter((x) => x.stage !== "Do Not Contact").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="persona">Who is picking up?</Label>
            <Textarea id="persona" rows={3} className="text-base" value={persona} onChange={(e) => setPersona(e.target.value)} />
          </div>
          <Button size="lg" className="h-14 text-base" onClick={start}>Start the call (they answer “Hello?”)</Button>
        </Section>
      )}

      {started && (
        <Section title={`Practice call · ${difficulty}`} right={mood ? <Badge variant="outline">{mood}</Badge> : undefined}>
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {transcript.map((t, i) => (
              <div key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${t.who === "me" ? "self-end bg-primary text-primary-foreground" : "self-start bg-muted"}`}>
                {t.text}
              </div>
            ))}
            {busy && <div className="self-start rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">…</div>}
          </div>
          {showHints && hint && <p className="rounded-md bg-amber-100 p-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Coach: {hint}</p>}
          {!score && (
            <>
              <Textarea rows={3} className="text-base" value={line} onChange={(e) => setLine(e.target.value)} placeholder="Your line (max 2 sentences, end with a question)…" />
              <MicButton lang="en-IN" onText={(t) => setLine((v) => (v ? v + " " : "") + t)} />
              <div className="flex gap-2">
                <Button size="lg" className="h-14 flex-1 text-base" onClick={send} disabled={busy || !line.trim()}>Say it</Button>
                <Button size="lg" variant="secondary" className="h-14 flex-1 text-base" onClick={finish} disabled={busy}>End &amp; score</Button>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showHints} onChange={(e) => setShowHints(e.target.checked)} /> Show coach hints</label>
            </>
          )}
        </Section>
      )}
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {score && (
        <Section title="Your score" right={<Badge>{score.overall}/10</Badge>}>
          {Object.entries(score.scores).map(([k, v]) => <ScoreBar key={k} label={k} value={v} />)}
          <p className="text-sm">{score.verdict}</p>
          {score.strengths.length > 0 && (
            <div><h3 className="text-sm font-semibold">What worked</h3><ul className="list-disc pl-5 text-sm">{score.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          )}
          {score.fixes.map((f, i) => (
            <div key={i} className="rounded-lg border p-3 text-sm">
              <p className="text-muted-foreground">You said: “{f.your_line}”</p>
              <p className="mt-1"><b>Try:</b> “{f.better_line}”</p>
              <p className="mt-1 text-xs text-muted-foreground">{f.why}</p>
            </div>
          ))}
          <Button size="lg" className="h-12" onClick={() => { setTranscript([]); setScore(null); }}>Practice again</Button>
        </Section>
      )}
    </div>
  );
}
