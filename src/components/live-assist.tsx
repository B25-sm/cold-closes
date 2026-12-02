"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton, Section, selectClass } from "@/components/bits";
import { MicButton } from "@/components/mic-button";
import { postJson, setLastProvider, updateProspect, useOffer, useProspects } from "@/lib/storage";
import { setStage, summarizeSnapshot } from "@/lib/pipeline";
import type { CallAssist, Meta, Turn } from "@/lib/schemas";

export function LiveAssist({ initialProspectId = "" }: { initialProspectId?: string }) {
  const offer = useOffer();
  const prospects = useProspects();
  const [pid, setPid] = useState(initialProspectId);
  const [lang, setLang] = useState("en-IN");
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [them, setThem] = useState("");
  const [mine, setMine] = useState("");
  const [assist, setAssist] = useState<(CallAssist & { meta: Meta }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const p = prospects.find((x) => x.id === pid);

  async function next() {
    const t = them.trim();
    if (!t) return setError("Type or dictate what they just said.");
    setError("");
    setBusy(true);
    const nextTranscript: Turn[] = [...transcript, { who: "them", text: t }];
    try {
      const res = await postJson<CallAssist & { meta: Meta }>("/api/call-assist", {
        offer,
        context: p?.result ? summarizeSnapshot(p.result) : p ? p.name : "",
        transcript: nextTranscript.slice(-30),
        language: lang.startsWith("hi") ? "Hinglish" : "English",
      });
      setTranscript(nextTranscript);
      setThem("");
      setAssist(res);
      setLastProvider(res.meta.provider, res.meta.model);
      if (res.stop_call && p) updateProspect(p.id, (x) => setStage(x, "Do Not Contact"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function logMine(text: string) {
    if (text.trim()) setTranscript((tr) => [...tr, { who: "me", text: text.trim() }]);
    setMine("");
    setAssist((a) => a); // keep the card visible while they talk
  }

  return (
    <div className="flex flex-col gap-4">
      <Section title="Call context">
        <div className="flex flex-col gap-1.5">
          <Label>Prospect (optional)</Label>
          <select className={selectClass} value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Cold call, no prospect</option>
            {prospects.filter((x) => x.stage !== "Do Not Contact").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Dictation language</Label>
          <select className={selectClass} value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">Hindi / Hinglish</option>
            <option value="en-US">English (US)</option>
          </select>
        </div>
        <p className="text-xs text-muted-foreground">Tip: put the call on speaker and tap Dictate, or type short notes of what they say. Only the text you enter is sent. Nothing is recorded.</p>
      </Section>

      {transcript.length > 0 && (
        <Section title="Call so far" right={<Button variant="outline" className="h-9" onClick={() => { setTranscript([]); setAssist(null); }}>New call</Button>}>
          <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {transcript.map((t, i) => (
              <div key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${t.who === "me" ? "self-end bg-primary text-primary-foreground" : "self-start bg-muted"}`}>
                {t.text}
              </div>
            ))}
          </div>
        </Section>
      )}

      {assist && (
        <Section title="Say this next" right={<Badge>{assist.stage}</Badge>}>
          {assist.stop_call && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm font-medium text-destructive">
              They asked you to stop. Say the goodbye, end the call{p ? ", and the prospect is now marked Do Not Contact" : ""}.
            </p>
          )}
          <div className="rounded-xl border-2 border-primary p-4">
            <p className="text-lg leading-snug">“{assist.next_line.line}”</p>
            <p className="mt-2 text-sm italic text-muted-foreground">Tone: {assist.next_line.tonality}</p>
          </div>
          <div className="flex gap-2">
            <CopyButton text={assist.next_line.line} />
            <Button size="lg" className="h-12 flex-1 text-base" onClick={() => logMine(assist.next_line.line)}>I said this</Button>
          </div>
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Backup line</summary>
            <p className="mt-2">“{assist.backup_line.line}”</p>
            <p className="text-xs italic text-muted-foreground">Tone: {assist.backup_line.tonality}</p>
            <Button variant="outline" className="mt-2 h-10" onClick={() => logMine(assist.backup_line.line)}>I said this one</Button>
          </details>
          <p className="text-sm"><b>They mean:</b> {assist.what_they_mean}</p>
          <p className="text-sm text-amber-700 dark:text-amber-400"><b>Watch out:</b> {assist.watch_out}</p>
          <div className="flex flex-wrap gap-2">
            {assist.objection_type && <Badge variant="outline">objection: {assist.objection_type}</Badge>}
            {assist.method_step && <Badge variant="secondary">{assist.method_step}</Badge>}
            {assist.tag && <Badge variant={assist.tag === "hot" ? "default" : "outline"}>{assist.tag}</Badge>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mine">Said something else? Log what you actually said</Label>
            <Textarea id="mine" rows={2} className="text-base" value={mine} onChange={(e) => setMine(e.target.value)} />
            <Button variant="outline" className="h-10" onClick={() => logMine(mine)} disabled={!mine.trim()}>Add to transcript</Button>
          </div>
        </Section>
      )}

      <Section title={transcript.length ? "What did they say next?" : "What did they just say?"}>
        <Textarea rows={3} className="text-base" value={them} onChange={(e) => setThem(e.target.value)} placeholder='e.g. "Who is this? I am busy right now."' />
        <MicButton lang={lang} onText={(t) => setThem((v) => (v ? v + " " : "") + t)} />
        <Button size="lg" className="h-14 text-base" onClick={next} disabled={busy}>{busy ? "Thinking…" : "Get my next line"}</Button>
        {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      </Section>
    </div>
  );
}
