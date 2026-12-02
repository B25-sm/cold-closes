"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_IMAGES, imageFilesFrom, prepareImages, type PreparedImages } from "@/lib/images";

export interface PickedImages {
  files: File[];
  prepared: PreparedImages | null;
}

/** Paste (Ctrl/Cmd+V), drag-drop or upload up to `max` screenshots. Resizes in the browser. */
export function ImagePicker({ onChange, max = MAX_IMAGES }: { onChange: (p: PreparedImages | null) => void; max?: number }) {
  const [files, setFiles] = useState<File[]>([]);
  const [prepared, setPrepared] = useState<PreparedImages | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function update(next: File[]) {
    setFiles(next);
    setError("");
    if (next.length === 0) {
      setPrepared(null);
      onChange(null);
      return;
    }
    setBusy(true);
    try {
      const p = await prepareImages(next);
      setPrepared(p);
      onChange(p);
    } catch (e) {
      setError((e as Error).message === "Images too large" ? "Images too large. Remove one or use smaller screenshots." : "Could not read that image.");
      setPrepared(null);
      onChange(null);
    } finally {
      setBusy(false);
    }
  }

  const add = (incoming: File[]) => {
    if (!incoming.length) return;
    if (files.length + incoming.length > max) setError(`Max ${max} images.`);
    update([...files, ...incoming].slice(0, max));
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const imgs = imageFilesFrom(e.clipboardData);
      if (imgs.length) {
        e.preventDefault();
        add(imgs);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(imageFilesFrom(e.dataTransfer));
        }}
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-4 text-center text-sm ${drag ? "border-primary bg-muted" : "border-border"}`}
      >
        <p className="text-muted-foreground">Paste (Ctrl/Cmd+V), drag, or upload up to {max} screenshots</p>
        <Button type="button" variant="secondary" className="h-12" onClick={() => input.current?.click()}>
          Choose images
        </Button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>
      {busy && <p className="text-xs text-muted-foreground">Resizing…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {prepared && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {prepared.previews.map((src, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`screenshot ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                <button type="button" aria-label="Remove" className="absolute right-1 top-1 h-7 w-7 rounded-full bg-black/70 text-white" onClick={() => update(files.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Upload size after resize: {(prepared.totalChars / 1024 / 1024).toFixed(2)} MB</p>
        </>
      )}
    </div>
  );
}
