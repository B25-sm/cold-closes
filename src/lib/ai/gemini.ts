import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { ProviderError } from "./errors.ts";
import type { ImagePart } from "../schemas.ts";

export function toJsonSchema(schema: z.ZodType, opts: { stripDescriptions?: boolean } = {}): Record<string, unknown> {
  const js = z.toJSONSchema(schema, { target: "draft-7", io: "output" }) as Record<string, unknown>;
  delete js.$schema;
  if (opts.stripDescriptions) stripKey(js, "description");
  return js;
}

function stripKey(node: unknown, key: string) {
  if (Array.isArray(node)) return node.forEach((n) => stripKey(n, key));
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (typeof o[key] === "string") delete o[key]; // keep a property literally named "description"
    Object.values(o).forEach((v) => stripKey(v, key));
  }
}

function thinkingLevel(): ThinkingLevel {
  // Thinking makes long structured outputs very slow; LOW is plenty for copywriting. Override with GEMINI_THINKING=MINIMAL|LOW|MEDIUM|HIGH.
  const v = (process.env.GEMINI_THINKING || "LOW").toUpperCase();
  return (ThinkingLevel as Record<string, ThinkingLevel>)[v] ?? ThinkingLevel.LOW;
}

let client: GoogleGenAI | undefined;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ProviderError("gemini", 401, "GEMINI_API_KEY is not set");
  // The SDK sends the key as the x-goog-api-key header on the native Gemini endpoint.
  return (client ??= new GoogleGenAI({ apiKey }));
}

export async function geminiGenerate(args: {
  system: string;
  images: ImagePart[];
  text: string;
  schema: z.ZodType;
  model: string;
  signal?: AbortSignal;
}): Promise<string> {
  const sim = process.env.AI_SIMULATE_429 ?? ""; // test hook: comma-separated model names
  if (sim.split(",").includes(args.model)) throw new ProviderError("gemini", 429, "simulated 429");

  try {
    const res = await getClient().models.generateContent({
      model: args.model,
      contents: [
        {
          role: "user",
          parts: [
            ...args.images.map((i) => ({ inlineData: { mimeType: i.mimeType, data: i.data } })), // images first
            { text: args.text },
          ],
        },
      ],
      config: {
        systemInstruction: args.system,
        responseMimeType: "application/json",
        responseJsonSchema: toJsonSchema(args.schema),
        temperature: 0.8,
        thinkingConfig: { thinkingLevel: thinkingLevel() },
        abortSignal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS) || 70000),
      },
    });
    const out = res.text;
    if (!out) throw new ProviderError("gemini", 502, "Empty response from Gemini");
    return out;
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    const err = e as { status?: number; message?: string; name?: string };
    if (err.name === "AbortError" || err.name === "TimeoutError" || /abort|timed? ?out/i.test(String(err.message))) {
      throw new ProviderError("gemini", 504, "Gemini timed out");
    }
    throw new ProviderError("gemini", err.status ?? 500, String(err.message ?? e).slice(0, 500));
  }
}
