import { z } from "zod";
import { ProviderError } from "./errors.ts";
import { toJsonSchema } from "./gemini.ts";
import type { ImagePart } from "../schemas.ts";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
export const GROQ_MAX_COMPLETION = 2000;
export const GROQ_TOKEN_BUDGET = 7000; // free plan is ~8K tokens/minute
const IMAGE_TOKENS = 2048; // per Groq vision docs

/** Rough token estimate: ~4 chars/token + 2048 per image + reserved completion. */
export function estimateGroqTokens(parts: { system: string; text: string; schemaJson: string; images: number }) {
  const chars = parts.system.length + parts.text.length + parts.schemaJson.length;
  return Math.ceil(chars / 4) + parts.images * IMAGE_TOKENS + GROQ_MAX_COMPLETION;
}

export interface GroqRateInfo {
  remainingTokens?: string;
  remainingRequests?: string;
  resetTokens?: string;
}
export let lastGroqRate: GroqRateInfo = {};

export async function groqGenerate(args: {
  system: string;
  images: ImagePart[]; // lite: at most one
  text: string;
  schema: z.ZodType;
  model: string;
  signal?: AbortSignal;
}): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new ProviderError("groq", 401, "GROQ_API_KEY is not set");
  const sim = process.env.AI_SIMULATE_429 ?? "";
  if (sim.split(",").includes("groq")) throw new ProviderError("groq", 429, "simulated 429", 1);

  const jsonSchema = toJsonSchema(args.schema, { stripDescriptions: true });
  const schemaJson = JSON.stringify(jsonSchema);
  const images = args.images.slice(0, 1);
  const est = estimateGroqTokens({ system: args.system, text: args.text, schemaJson, images: images.length });
  if (est > GROQ_TOKEN_BUDGET + 500) {
    throw new ProviderError("groq", 413, `Request too large for Groq free plan (~${est} tokens)`);
  }

  const userContent: unknown[] = [
    ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mimeType};base64,${i.data}` } })),
    { type: "text", text: args.text },
  ];

  async function call(responseFormat: unknown, system: string) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: args.signal,
      body: JSON.stringify({
        model: args.model,
        max_completion_tokens: GROQ_MAX_COMPLETION,
        temperature: 0.7,
        response_format: responseFormat,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userContent },
        ],
      }),
    });
    lastGroqRate = {
      remainingTokens: res.headers.get("x-ratelimit-remaining-tokens") ?? undefined,
      remainingRequests: res.headers.get("x-ratelimit-remaining-requests") ?? undefined,
      resetTokens: res.headers.get("x-ratelimit-reset-tokens") ?? undefined,
    };
    return res;
  }

  // Docs: qwen/qwen3.8-27b supports json_schema (strict:false) and vision.
  let res = await call(
    { type: "json_schema", json_schema: { name: "cold_closer", strict: false, schema: jsonSchema } },
    args.system,
  );
  if (res.status === 400) {
    // Fallback: JSON mode with the schema in the prompt.
    res = await call({ type: "json_object" }, `${args.system}\n\nJSON schema to follow exactly:\n${schemaJson}`);
  }
  if (!res.ok) {
    const retryAfter = Number(res.headers.get("retry-after")) || undefined;
    const body = await res.text().catch(() => "");
    throw new ProviderError("groq", res.status, `Groq ${res.status}: ${body.slice(0, 300)}`, retryAfter);
  }
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const out = json.choices?.[0]?.message?.content;
  if (!out) throw new ProviderError("groq", 502, "Empty response from Groq");
  return out;
}
