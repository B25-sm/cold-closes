"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_IMAGES, imageFilesFrom, prepareImages, type PreparedImages } from "@/lib/images";

/** Shared logic: add images by paste / drop / file chooser, resize in the browser, report the prepared payload. */
export function useImageAttachments(onChange: (p: PreparedImages | null) => void, max = MAX_IMAGES) {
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
  const remove = (i: number) => update(files.filter((_, j) => j !== i));

  // Ctrl/Cmd+V anywhere on the page (unless a field already handled it).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const imgs = imageFilesFrom(e.clipboardData);
      if (imgs.length) {
        e.preventDefault();
        add(imgs);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(true);
    },
    onDragLeave: () => setDrag(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(false);
      add(imageFilesFrom(e.dataTransfer));
    },
  };
  /** Use on a textarea so pasting a screenshot while typing attaches it instead of inserting nothing. */
  const onPasteInField = (e: React.ClipboardEvent) => {
    const imgs = imageFilesFrom(e.clipboardData);
    if (imgs.length) {
      e.preventDefault();
      add(imgs);
    }
  };
  const fileInput = (
    <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
  );
  const openPicker = () => input.current?.click();

  const thumbs = prepared && (
    <>
      <div className="grid grid-cols-4 gap-2">
        {prepared.previews.map((src, i) => (
          <div key={i} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`screenshot ${i + 1}`} className="aspect-square w-full rounded-lg border object-cover" />
            <button type="button" aria-label="Remove" className="absolute right-1 top-1 h-7 w-7 rounded-full bg-black/70 text-white" onClick={() => remove(i)}>×</button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Upload size after resize: {(prepared.totalChars / 1024 / 1024).toFixed(2)} MB</p>
    </>
  );

  return { files, prepared, error, busy, drag, add, remove, dropProps, onPasteInField, fileInput, openPicker, thumbs };
}

/** Paste (Ctrl/Cmd+V), drag or upload up to `max` screenshots. Used by the reply coach. */
export function ImagePicker({ onChange, max = MAX_IMAGES }: { onChange: (p: PreparedImages | null) => void; max?: number }) {
  const im = useImageAttachments(onChange, max);
  return (
    <div className="flex flex-col gap-2">
      <div
        {...im.dropProps}
        onClick={im.openPicker}
        role="button"
        tabIndex={0}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-4 text-center text-sm ${im.drag ? "border-primary bg-muted" : "border-border"}`}
      >
        <p className="text-muted-foreground">Click, paste (Ctrl/Cmd+V) or drop up to {max} screenshots</p>
        <Button type="button" variant="secondary" className="h-12">Choose images</Button>
      </div>
      {im.fileInput}
      {im.busy && <p className="text-xs text-muted-foreground">Resizing…</p>}
      {im.error && <p className="text-sm text-destructive">{im.error}</p>}
      {im.thumbs}
    </div>
  );
}

/** ChatGPT-style composer: one box to type in, paste screenshots into, or drop screenshots on. */
export function Composer({
  text,
  onText,
  onChange,
  max = MAX_IMAGES,
}: {
  text: string;
  onText: (v: string) => void;
  onChange: (p: PreparedImages | null) => void;
  max?: number;
}) {
  const im = useImageAttachments(onChange, max);
  return (
    <div {...im.dropProps} className={`flex flex-col gap-2 rounded-xl border bg-background p-3 transition ${im.drag ? "ring-2 ring-primary" : ""}`}>
      <textarea
        id="txt"
        rows={6}
        value={text}
        onChange={(e) => onText(e.target.value)}
        onPaste={im.onPasteInField}
        placeholder="Paste a screenshot here (Ctrl+V), drop one on this box, or type/paste their bio, captions and reviews…"
        className="w-full resize-y bg-transparent text-base outline-none placeholder:text-muted-foreground"
      />
      {im.busy && <p className="text-xs text-muted-foreground">Resizing…</p>}
      {im.error && <p className="text-sm text-destructive">{im.error}</p>}
      {im.thumbs}
      <div className="flex items-center gap-3 border-t pt-2">
        <Button type="button" variant="secondary" className="h-10" onClick={im.openPicker}>📎 Attach screenshots</Button>
        <span className="text-xs text-muted-foreground">{im.files.length}/{max} · Ctrl+V works anywhere on the page</span>
      </div>
      {im.fileInput}
    </div>
  );
}
