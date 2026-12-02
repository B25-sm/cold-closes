"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton, Section } from "@/components/bits";
import { ImagePicker } from "@/components/image-picker";
import type { PreparedImages } from "@/lib/images";
import { addGenerations, postJson, setLastProvider, updateProspect, useOffer, useProspects } from "@/lib/storage";
import { applyCoach, isBlocked, markSent, summarizeSnapshot } from "@/lib/pipeline";
import type { Meta, ReplyCoach } from "@/lib/schemas";

export function ReplyCoachPanel({ prospectId }: { prospectId: string }) {
  const offer = useOffer();
  const p = useProspects().find((x) => x.id === prospectId);
  const [text, setText] = useState("");
  const [prepared, setPrepared] = useState<PreparedImages | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pickerKey, setPickerKey] = useState(0);
  if (!p) return null;
  const last = p.replies[p.replies.length - 1];
  const blocked = isBlocked(p);

  async function coach() {
    if (!p) return;
    setError("");
    if (!text.trim() && !prepared?.images.length) return setError("Paste their reply or add a screenshot.");
    setBusy(true);
    try {
      const lastSent = [...p.messages].reverse().find((m) => m.sent_at);
      const context = `${p.result ? summarizeSnapshot(p.result) : p.name}\n\nMy last message to them: ${lastSent?.text ?? "(none logged)"}`;
      const res = await postJson<ReplyCoach & { meta: Meta }>("/api/reply", {
        offer,
        channel: p.channel,
        language: p.language,
        context,
        their_reply: text,
        images: prepared?.images.slice(0, 2) ?? [],
      });
      const { meta, ...coachResult } = res;
      updateProspect(p.id, (x) => applyCoach(x, text || "(screenshot)", coachResult));
      addGenerations(1);
      setLastProvider(meta.provider, meta.model);
      setText("");
      setPrepared(null);
      setPickerKey((k) => k + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Reply coach">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reply">Their reply</Label>
        <Textarea id="reply" rows={4} className="text-base" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste what they said…" />
      </div>
      <ImagePicker key={pickerKey} onChange={setPrepared} max={2} />
      <Button size="lg" className="h-14 text-base" onClick={coach} disabled={busy}>
        {busy ? "Thinking…" : "Coach my reply"}
      </Button>
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {last && (
        <div className="flex flex-col gap-3 rounded-lg border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={last.coach.classification === "opt_out" || last.coach.classification === "angry" ? "destructive" : "default"}>
              {last.coach.classification.replace("_", " ")}
            </Badge>
            {last.coach.objection_type && <Badge variant="outline">{last.coach.objection_type}</Badge>}
            {last.coach.closer_stage && <Badge variant="secondary">CLOSER: {last.coach.closer_stage}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">They said: “{last.their_reply.slice(0, 200)}”</p>
          <p className="text-sm"><b>What they mean:</b> {last.coach.what_they_mean}</p>
          <p className="text-sm"><b>Next move:</b> {last.coach.recommended_move}</p>
          {blocked && (
            <p className="rounded-md bg-destructive/10 p-2 text-sm font-medium text-destructive">
              Marked Do Not Contact. Send only the exit line below (if you reply at all), then stop.
            </p>
          )}
          {last.coach.next_follow_up_days != null && !blocked && (
            <p className="text-sm text-muted-foreground">Follow up in {last.coach.next_follow_up_days} days.</p>
          )}
          {last.coach.replies.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
              <Badge variant="secondary" className="w-fit">{r.label}</Badge>
              <p className="whitespace-pre-wrap text-base leading-relaxed">{r.text}</p>
              <div className="flex gap-2">
                <CopyButton text={r.text} />
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 flex-1 text-base"
                  onClick={() => updateProspect(p.id, (x) => { try { return markSent(x, { kind: "reply", label: r.label, text: r.text }); } catch { return x; } })}
                  disabled={blocked && last.coach.classification !== "opt_out" && last.coach.classification !== "angry"}
                >
                  Mark as sent
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
