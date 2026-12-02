import { NextResponse } from "next/server";
import { z } from "zod";
import { ProviderError, QUOTA_MESSAGE, ValidationFailure } from "./ai/errors.ts";

/** Parse + validate the JSON body, run the handler, map errors to friendly responses. */
export async function handle<S extends z.ZodType>(
  req: Request,
  schema: S,
  fn: (body: z.infer<S>) => Promise<unknown>,
) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json(await fn(parsed.data));
  } catch (e) {
    if (e instanceof ProviderError) {
      if (e.status === 403 && e.provider === "app") return NextResponse.json({ error: e.message }, { status: 403 });
      if (e.isTimeout) return NextResponse.json({ error: e.message }, { status: 504 });
      if (e.isQuota) return NextResponse.json({ error: e.provider === "all" ? e.message : QUOTA_MESSAGE, quota: true }, { status: 429 });
      if (e.status === 413) return NextResponse.json({ error: "Images too large" }, { status: 413 });
      if (e.status === 401) return NextResponse.json({ error: "AI key missing or rejected. Check server env." }, { status: 502 });
      return NextResponse.json({ error: `AI error: ${e.message}` }, { status: 502 });
    }
    if (e instanceof ValidationFailure) return NextResponse.json({ error: e.message }, { status: 502 });
    console.error(e);
    return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
  }
}
