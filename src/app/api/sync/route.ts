import { NextResponse } from "next/server";
import { z } from "zod";
import { OfferProfile } from "@/lib/schemas";
import { ConflictError, readDoc, writeDoc } from "@/lib/blob-store";

export const maxDuration = 30;

const Doc = z.object({
  v: z.literal(1),
  saved_at: z.string(),
  offer: OfferProfile,
  prospects: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()).max(5000),
  settings: z.object({ target: z.number().min(1).max(1000) }),
  deleted_ids: z.array(z.string()).max(5000),
});
const PutBody = z.object({ doc: Doc, ifMatch: z.string().nullable().optional() });

const noStore = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  try {
    return NextResponse.json(await readDoc(), noStore);
  } catch (e) {
    console.error("sync read failed", e);
    return NextResponse.json({ error: "Could not read saved data" }, { status: 502 });
  }
}

export async function PUT(req: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  const parsed = PutBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) console.warn("sync PUT rejected", JSON.stringify(parsed.error.issues.slice(0, 3)));
  if (!parsed.success) return NextResponse.json({ error: "Invalid data", issues: parsed.error.issues.slice(0, 3) }, { status: 400 });
  try {
    const etag = await writeDoc(parsed.data.doc as never, parsed.data.ifMatch);
    return NextResponse.json({ etag }, noStore);
  } catch (e) {
    if (e instanceof ConflictError) {
      // Someone (another device) saved first: hand back the current copy so the client can merge.
      return NextResponse.json({ conflict: true, ...(await readDoc()) }, { status: 409, ...noStore });
    }
    console.error("sync write failed", e);
    return NextResponse.json({ error: "Could not save" }, { status: 502 });
  }
}
