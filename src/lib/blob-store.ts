import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { SyncDoc } from "./sync-merge.ts";

// Separate files so local dev and previews never touch production data.
const PATH = process.env.VERCEL_ENV === "production" ? "cold-closer/app-data.json" : "cold-closer/dev-data.json";

export class ConflictError extends Error {}

export async function readDoc(): Promise<{ doc: SyncDoc | null; etag: string | null }> {
  const r = await get(PATH, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return { doc: null, etag: null };
  const text = await new Response(r.stream).text();
  // GET can return a weak etag (W/"..."); If-Match needs the strong form.
  return { doc: JSON.parse(text) as SyncDoc, etag: r.blob.etag.replace(/^W\//, "") };
}

/** Writes the document. With ifMatch, fails with ConflictError if someone else saved in between. */
export async function writeDoc(doc: SyncDoc, ifMatch?: string | null): Promise<string> {
  try {
    const res = await put(PATH, JSON.stringify(doc), {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "application/json",
      cacheControlMaxAge: 60,
      ...(ifMatch ? { ifMatch } : {}),
    });
    return (res as { etag?: string }).etag ?? "";
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) throw new ConflictError("changed elsewhere");
    throw e;
  }
}
