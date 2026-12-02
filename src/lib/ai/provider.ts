import { z } from "zod";
import { BUSY_MESSAGE, ProviderError, QUOTA_MESSAGE, ValidationFailure } from "./errors.ts";
import { geminiGenerate } from "./gemini.ts";
import { groqGenerate } from "./groq.ts";
import type { ImagePart, Meta } from "../schemas.ts";

/** Swappable for tests (mock adapters); production uses the real ones. */
export const adapters = { gemini: geminiGenerate, groq: groqGenerate };

export interface GenArgs<T extends z.ZodType> {
  system: string;
  images: ImagePart[];
  text: string;
  schema: T;
  model: string;
  mode: "full" | "lite";
}

export interface GenResult<T> {
  data: T;
  meta: Meta;
}

export const models = () => ({
  fast: process.env.MODEL_FAST || "gemini-3.8-flash",
  geminiLite: process.env.MODEL_GEMINI_LITE || "gemini-3.5-flash-lite",
  groq: process.env.MODEL_GROQ || "qwen/qwen3.8-27b",
});

function parseJson(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

/**
 * The single entry point routes use (spec §2). "full" → Gemini adapter, "lite" → Groq adapter.
 * Validates with zod and retries ONCE on invalid JSON / schema failure.
 */
export async function generateStructured<T extends z.ZodType>(args: GenArgs<T>): Promise<GenResult<z.infer<T>>> {
  const adapter = args.mode === "lite" ? adapters.groq : adapters.gemini;
  const provider = args.mode === "lite" ? "groq" : "gemini";
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const text =
      attempt === 0
        ? args.text
        : `${args.text}\n\nYour previous reply was invalid (${lastErr.slice(0, 300)}). Return ONLY valid JSON that matches the schema.`;
    const raw = await adapter({ ...args, text });
    try {
      const data = args.schema.parse(parseJson(raw));
      return { data, meta: { provider, model: args.model, mode: args.mode } };
    } catch (e) {
      lastErr = e instanceof z.ZodError ? JSON.stringify(e.issues.slice(0, 5)) : String(e);
    }
  }
  throw new ValidationFailure(`Model returned invalid JSON twice: ${lastErr.slice(0, 300)}`);
}

export interface FallbackReq<T extends z.ZodType> {
  system: string;
  images: ImagePart[];
  text: string;
  schema: T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Quota fallback (spec §4):
 *  1. retry once on 429/503  2. MODEL_GEMINI_LITE  3. Groq lite (if key set)  4. QUOTA error.
 * `lite` is the compact request Groq needs (compact knowledge, 1 image, trimmed text, lite schema).
 * `liteSchema` data is returned as `degraded: true` so callers know call_script/objections are missing.
 */
export async function generateWithFallback<T extends z.ZodType, L extends z.ZodType>(opts: {
  full: FallbackReq<T>;
  lite?: FallbackReq<L>;
  retryDelayMs?: number;
  /** "speed": live-call order (light Gemini first, then Groq, then the main model) instead of quality order. */
  order?: "speed";
}): Promise<GenResult<z.infer<T> | z.infer<L>> & { degraded: boolean }> {
  const m = models();
  const delay = opts.retryDelayMs ?? 1500;
  const steps: { model: string; mode: "full" | "lite"; req: FallbackReq<z.ZodType> }[] = [
    { model: m.fast, mode: "full", req: opts.full },
    { model: m.geminiLite, mode: "full", req: opts.full },
  ];
  if (opts.lite && process.env.GROQ_API_KEY) steps.push({ model: m.groq, mode: "lite", req: opts.lite });
  if (opts.order === "speed") {
    const [mainStep, liteStep, ...rest] = steps;
    steps.length = 0;
    steps.push(liteStep, ...rest, mainStep);
  }

  let sawQuota = false;
  let sawTimeout = false;
  let saw429 = false;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    for (let attempt = 0; attempt < (i === 0 || s.mode === "lite" ? 2 : 1); attempt++) {
      try {
        const r = await generateStructured({ ...s.req, model: s.model, mode: s.mode });
        const speed = opts.order === "speed";
        const note =
          s.mode === "lite"
            ? "Used Groq lite (fallback)"
            : !speed && i === 1
              ? "Used lighter Gemini model (quota)"
              : undefined;
        return { data: r.data as z.infer<T> | z.infer<L>, meta: { ...r.meta, note }, degraded: s.mode === "lite" };
      } catch (e) {
        if (e instanceof ProviderError && e.isTimeout) {
          sawTimeout = true;
          break; // no second try on the same slow model; go to the next step
        }
        if (e instanceof ProviderError && e.isQuota) {
          sawQuota = true;
          if (e.status === 429) saw429 = true;
          if ((i === 0 || s.mode === "lite") && attempt === 0) await sleep(Math.min((e.retryAfterSec ?? 0) * 1000 || delay, 8000));
          continue; // retry once, then next step
        }
        if (e instanceof ProviderError && e.status === 413 && s.mode === "lite") {
          sawQuota = true;
          break;
        }
        throw e;
      }
    }
  }
  if (sawQuota) throw new ProviderError("all", 429, saw429 ? QUOTA_MESSAGE : BUSY_MESSAGE);
  if (sawTimeout) throw new ProviderError("all", 504, "The AI took too long. Try again (or use Fast quality).");
  throw new ProviderError("all", 500, "No provider available");
}
