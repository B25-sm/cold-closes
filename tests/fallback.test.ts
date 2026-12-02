import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import type { z } from "zod";
import type { ImagePart } from "../src/lib/schemas.ts";
import { adapters, generateStructured, generateWithFallback } from "../src/lib/ai/provider.ts";
import { runOutreach } from "../src/lib/ai/generate.ts";
import { groqGenerate, estimateGroqTokens, GROQ_MAX_COMPLETION } from "../src/lib/ai/groq.ts";
import { ProviderError, QUOTA_MESSAGE } from "../src/lib/ai/errors.ts";
import { OutreachFull, OutreachLite } from "../src/lib/schemas.ts";
import { sampleOutreach } from "../eval/sample.ts";
import { FIXTURES, toRequest } from "../eval/fixtures.ts";

const real = { ...adapters };
const calls: { who: string; model: string }[] = [];
const FAST = "m-fast", LITE = "m-lite", GROQ = "m-groq";

const lite = () => {
  const { call_script, objections, ...rest } = sampleOutreach();
  void call_script; void objections;
  return rest;
};
const req = (schema: z.ZodType = OutreachFull) => ({ system: "s", images: [] as ImagePart[], text: "t", schema });

beforeEach(() => {
  calls.length = 0;
  process.env.MODEL_FAST = FAST;
  process.env.MODEL_GEMINI_LITE = LITE;
  process.env.MODEL_GROQ = GROQ;
  process.env.GROQ_API_KEY = "test-key";
});
afterEach(() => Object.assign(adapters, real));

const quota = (status = 429) => new ProviderError("x", status, "quota");
const run = (opts: Parameters<typeof generateWithFallback>[0]) => generateWithFallback({ ...opts, retryDelayMs: 1 });

test("429 on the main model: retries once, then falls to the Gemini lite model", async () => {
  adapters.gemini = async (a) => {
    calls.push({ who: "gemini", model: a.model });
    if (a.model === FAST) throw quota();
    return JSON.stringify(sampleOutreach());
  };
  const r = await run({ full: req(), lite: req(OutreachLite) });
  assert.deepEqual(calls.map((c) => c.model), [FAST, FAST, LITE]); // retry once, then lite
  assert.equal(r.meta.provider, "gemini");
  assert.equal(r.meta.model, LITE);
  assert.equal(r.degraded, false);
});

test("a single 429 then success keeps the main model", async () => {
  let n = 0;
  adapters.gemini = async (a) => {
    calls.push({ who: "gemini", model: a.model });
    if (n++ === 0) throw quota();
    return JSON.stringify(sampleOutreach());
  };
  const r = await run({ full: req() });
  assert.equal(r.meta.model, FAST);
  assert.equal(calls.length, 2);
});

test("503 overload is treated like a quota error", async () => {
  adapters.gemini = async (a) => {
    calls.push({ who: "gemini", model: a.model });
    if (a.model === FAST) throw quota(503);
    return JSON.stringify(sampleOutreach());
  };
  assert.equal((await run({ full: req() })).meta.model, LITE);
});

test("both Gemini models 429 -> Groq lite; badge provider = groq; degraded (no call script)", async () => {
  adapters.gemini = async (a) => { calls.push({ who: "gemini", model: a.model }); throw quota(); };
  adapters.groq = async (a) => {
    calls.push({ who: "groq", model: a.model });
    return JSON.stringify(lite());
  };
  const r = await run({ full: req(), lite: req(OutreachLite) });
  assert.deepEqual(calls.map((c) => `${c.who}:${c.model}`), [`gemini:${FAST}`, `gemini:${FAST}`, `gemini:${LITE}`, `groq:${GROQ}`]);
  assert.equal(r.meta.provider, "groq");
  assert.equal(r.meta.mode, "lite");
  assert.equal(r.degraded, true);
  assert.equal((r.data as { call_script?: unknown }).call_script, undefined);
});

test("everything 429 -> friendly quota message", async () => {
  adapters.gemini = async () => { throw quota(); };
  adapters.groq = async () => { throw quota(); };
  await assert.rejects(run({ full: req(), lite: req(OutreachLite) }), (e: ProviderError) => e.isQuota && e.message === QUOTA_MESSAGE);
});

test("no GROQ_API_KEY -> Groq is skipped", async () => {
  delete process.env.GROQ_API_KEY;
  adapters.gemini = async () => { throw quota(); };
  adapters.groq = async (a) => { calls.push({ who: "groq", model: a.model }); return "{}"; };
  await assert.rejects(run({ full: req(), lite: req(OutreachLite) }), /Free quota reached/);
  assert.equal(calls.length, 0);
});

test("non-quota errors are not retried or swallowed", async () => {
  adapters.gemini = async (a) => { calls.push({ who: "gemini", model: a.model }); throw new ProviderError("gemini", 400, "bad request"); };
  await assert.rejects(run({ full: req() }), /bad request/);
  assert.equal(calls.length, 1);
});

test("timeouts skip to the next model without retrying the slow one", async () => {
  adapters.gemini = async (a) => {
    calls.push({ who: "gemini", model: a.model });
    if (a.model === FAST) throw new ProviderError("gemini", 504, "timeout");
    return JSON.stringify(sampleOutreach());
  };
  const r = await run({ full: req() });
  assert.deepEqual(calls.map((c) => c.model), [FAST, LITE]);
  assert.equal(r.meta.model, LITE);
});

test("invalid JSON is retried once with a correction, then succeeds; twice invalid fails", async () => {
  let n = 0;
  adapters.gemini = async (a) => { calls.push({ who: "g", model: a.model }); return n++ === 0 ? "not json" : JSON.stringify(sampleOutreach()); };
  const ok = await generateStructured({ ...req(), model: FAST, mode: "full" });
  assert.equal(ok.meta.model, FAST);
  assert.equal(calls.length, 2);
  adapters.gemini = async () => '{"snapshot":1}';
  await assert.rejects(generateStructured({ ...req(), model: FAST, mode: "full" }), /invalid JSON twice/);
});

test("Max quality runs a critic pass (2nd call) and flags meta.critic; Fast does not", async () => {
  let n = 0;
  adapters.gemini = async (a) => {
    n++;
    calls.push({ who: "gemini", model: a.model });
    const s = sampleOutreach();
    if (a.text.includes("DRAFT OUTPUT") && !a.text.includes("RULE VIOLATIONS")) s.quality.notes = "critic rewrote opener 2";
    return JSON.stringify(s);
  };
  const base = toRequest(FIXTURES[2], { channel: "WhatsApp", prospect_text: "Threadline Kolkata 12 pieces monsoon linen drop" });
  const max = await runOutreach({ ...base, quality: "max" });
  assert.ok(max.meta?.critic);
  assert.equal(max.quality.notes, "critic rewrote opener 2");
  assert.ok(n >= 2);
  n = 0;
  const fast = await runOutreach({ ...base, quality: "fast" });
  assert.ok(!fast.meta?.critic);
});

test("server recomputes word_count and refuses Do Not Contact", async () => {
  adapters.gemini = async () => JSON.stringify(sampleOutreach());
  const base = toRequest(FIXTURES[2], { prospect_text: "Threadline" });
  const out = await runOutreach(base);
  assert.ok(out.openers.every((o) => o.word_count > 40 && o.word_count < 90));
  await assert.rejects(runOutreach({ ...base, do_not_contact: true }), /Do Not Contact/);
});

test("Groq adapter: one image first, json_schema mode, ~2000 completion tokens, reads rate-limit headers", async () => {
  const sent: { url: string; body: any }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(lite()) } }] }), {
      status: 200, headers: { "x-ratelimit-remaining-tokens": "5000", "x-ratelimit-reset-tokens": "2.5s" },
    });
  }) as typeof fetch;
  try {
    const img = { mimeType: "image/jpeg", data: "AAAA" };
    await groqGenerate({ system: "s", images: [img, img, img], text: "hello", schema: OutreachLite, model: GROQ });
    const b = sent[0].body;
    assert.equal(sent[0].url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(b.model, GROQ);
    assert.equal(b.max_completion_tokens, GROQ_MAX_COMPLETION);
    assert.equal(b.response_format.type, "json_schema");
    const userParts = b.messages[1].content;
    assert.equal(userParts.filter((p: any) => p.type === "image_url").length, 1, "only one image goes to Groq");
    assert.equal(userParts[0].type, "image_url", "image first");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Groq adapter: 400 on json_schema falls back to JSON mode; 429 surfaces retry-after", async () => {
  const realFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async (_u: string, init: any) => {
    const fmt = JSON.parse(init.body).response_format.type;
    n++;
    if (fmt === "json_schema") return new Response("{}", { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    assert.equal(await groqGenerate({ system: "s", images: [], text: "t", schema: OutreachLite, model: GROQ }), "{}");
    assert.equal(n, 2);
    globalThis.fetch = (async () => new Response("rate", { status: 429, headers: { "retry-after": "12" } })) as typeof fetch;
    await assert.rejects(groqGenerate({ system: "s", images: [], text: "t", schema: OutreachLite, model: GROQ }), (e: ProviderError) => e.status === 429 && e.retryAfterSec === 12);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Groq lite request stays under 7K tokens (typical and fat offers, 2 winners, 1 image)", async () => {
  const { buildOutreachText, liteSystemPrompt } = await import("../src/lib/ai/prompts.ts");
  const { toJsonSchema } = await import("../src/lib/ai/gemini.ts");
  const { TEST_OFFER } = await import("../eval/fixtures.ts");
  const schemaJson = JSON.stringify(toJsonSchema(OutreachLite, { stripDescriptions: true }));
  const winners = [0, 1].map(() => ({ channel: "WhatsApp", label: "Bridge", text: "w".repeat(900), outcome: "booked" as const }));
  const fat = { ...TEST_OFFER, what_i_sell: "s".repeat(1500), proof: "p".repeat(1500), dream_outcome: "d".repeat(600), icp_industry: "i".repeat(300) };
  for (const offer of [TEST_OFFER, fat]) {
    const text = buildOutreachText(toRequest(FIXTURES[0], { offer, winners, prospect_text: "t".repeat(12000) }), { lite: true });
    const est = estimateGroqTokens({ system: liteSystemPrompt(), text, schemaJson, images: 1 });
    assert.ok(est < 7000, `estimated ${est} tokens`);
  }
});

test("all models overloaded (503) -> honest busy message, not a quota message", async () => {
  adapters.gemini = async () => { throw quota(503); };
  delete process.env.GROQ_API_KEY;
  await assert.rejects(run({ full: req(), lite: req(OutreachLite) }), (e: ProviderError) => e.isQuota && /overloaded/i.test(e.message));
});
