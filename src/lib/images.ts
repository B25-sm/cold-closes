// Client-side image preparation: resize with <canvas>, JPEG, keep the whole request under ~4 MB
// (Vercel's body limit is 4.5 MB). Pure browser code; no imports besides types.
import type { ImagePart } from "./schemas.ts";

export const MAX_IMAGES = 4;
export const MAX_SIDE = 1600;
export const LITE_SIDE = 1024;
export const JPEG_QUALITY = 0.85;
/** Budget for all base64 image data (images + liteImage). Text/offer JSON adds ~50 KB; total stays < 4 MB. */
export const IMAGE_BUDGET_CHARS = 3_700_000;

export interface PreparedImages {
  images: ImagePart[];
  liteImage?: ImagePart;
  previews: string[]; // data URLs for thumbnails (tiny)
  totalChars: number;
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

function dims(src: ImageBitmap | HTMLImageElement) {
  return "naturalWidth" in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height };
}

function render(src: ImageBitmap | HTMLImageElement, maxSide: number, quality: number): string {
  const { w, h } = dims(src);
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG has no alpha; flatten PNG transparency onto white
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(src, 0, 0, cw, ch);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1];
}

const part = (data: string): ImagePart => ({ mimeType: "image/jpeg", data });

export async function prepareImages(files: Blob[]): Promise<PreparedImages> {
  const picked = files.slice(0, MAX_IMAGES);
  if (picked.length === 0) return { images: [], previews: [], totalChars: 0 };
  const sources = await Promise.all(picked.map(decode));

  let side = MAX_SIDE;
  let quality = JPEG_QUALITY;
  let liteSide = LITE_SIDE;
  let images: ImagePart[] = [];
  let lite: ImagePart | undefined;
  let total = Infinity;

  for (let round = 0; round < 8 && total > IMAGE_BUDGET_CHARS; round++) {
    images = sources.map((s) => part(render(s, side, quality)));
    lite = part(render(sources[0], Math.min(liteSide, side), Math.min(quality, JPEG_QUALITY)));
    total = images.reduce((n, i) => n + i.data.length, 0) + lite.data.length;
    // Over budget: shrink dimensions and quality a bit and try again.
    side = Math.max(600, Math.round(side * 0.85));
    liteSide = Math.max(600, Math.round(liteSide * 0.85));
    quality = Math.max(0.5, quality - 0.07);
  }
  if (total > IMAGE_BUDGET_CHARS) throw new Error("Images too large");

  const previews = sources.map((s) => `data:image/jpeg;base64,${render(s, 160, 0.6)}`);
  for (const s of sources) if ("close" in s) s.close();
  return { images, liteImage: lite, previews, totalChars: total };
}

/** Pull image files out of a paste or drop event. */
export function imageFilesFrom(dt: DataTransfer | null): File[] {
  if (!dt) return [];
  return [...dt.files, ...[...dt.items].filter((i) => i.kind === "file").map((i) => i.getAsFile()!).filter(Boolean)]
    .filter((f, i, a) => f.type.startsWith("image/") && a.findIndex((g) => g === f) === i);
}
