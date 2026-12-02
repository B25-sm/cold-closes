"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type SR = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

/** Dictation via the browser's built-in speech recognition (Chrome/Edge/Safari). Final phrases are appended through onText. */
export function MicButton({ onText, lang = "en-IN" }: { onText: (text: string) => void; lang?: string }) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState("");
  const rec = useRef<SR | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    return () => rec.current?.stop();
  }, []);


  function toggle() {
    if (on) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim());
    };
    r.onerror = (e) => setErr(e.error === "not-allowed" ? "Microphone blocked. Allow it in the browser." : `Mic: ${e.error}`);
    r.onend = () => setOn(false);
    rec.current = r;
    setErr("");
    setOn(true);
    r.start();
  }

  if (!supported) return <span className="text-xs text-muted-foreground">Dictation not supported in this browser</span>;
  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant={on ? "destructive" : "outline"} className="h-12" onClick={toggle}>
        {on ? "● Listening… tap to stop" : "🎤 Dictate"}
      </Button>
      {err && <span className="text-xs text-destructive">{err}</span>}
    </div>
  );
}
