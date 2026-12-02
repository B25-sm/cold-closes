import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { adapters } from "../src/lib/ai/provider.ts";
import { ProviderError } from "../src/lib/ai/errors.ts";
import { runCallAssist, runPractice } from "../src/lib/ai/generate.ts";
import { CallAssistRequest, PracticeRequest } from "../src/lib/schemas.ts";
import { TEST_OFFER } from "../eval/fixtures.ts";

const real = { ...adapters };
const models: string[] = [];
const line = { line: "Totally fair. Is now a bad time, or can I take 30 seconds?", tonality: "friendly, relaxed" };
const assist = (over = {}) => ({
  stage: "Good-time check", what_they_mean: "busy", next_line: line, backup_line: line, watch_out: "do not pitch yet", stop_call: false, ...over,
});

beforeEach(() => {
  models.length = 0;
  process.env.MODEL_FAST = "m-fast";
  process.env.MODEL_GEMINI_LITE = "m-lite";
  process.env.MODEL_GROQ = "m-groq";
  delete process.env.GROQ_API_KEY;
});
afterEach(() => Object.assign(adapters, real));

const mkReq = (them: string) => CallAssistRequest.parse({ offer: TEST_OFFER, context: "", transcript: [{ who: "me", text: "Hi, Raj here from Reelwise?" }, { who: "them", text: them }] });

test("call assist uses the light fast model first (speed order)", async () => {
  adapters.gemini = async (a) => { models.push(a.model); return JSON.stringify(assist()); };
  const r = await runCallAssist(mkReq("Who is this? I am busy."));
  assert.deepEqual(models, ["m-lite"]);
  assert.equal(r.next_line.line, line.line);
  assert.equal(r.stop_call, false);
});

test("opt-out phrases force stop_call even if the model says false", async () => {
  adapters.gemini = async () => JSON.stringify(assist({ stop_call: false }));
  for (const s of ["Please stop calling me", "don't call me again", "remove my number", "take me off your list", "leave me alone"]) {
    assert.equal((await runCallAssist(mkReq(s))).stop_call, true, s);
  }
  assert.equal((await runCallAssist(mkReq("Not a good time, call me tomorrow"))).stop_call, false);
});

test("call assist falls back to the main model if light models are overloaded", async () => {
  adapters.gemini = async (a) => {
    models.push(a.model);
    if (a.model === "m-lite") throw new ProviderError("gemini", 503, "busy");
    return JSON.stringify(assist());
  };
  const r = await runCallAssist(mkReq("hello who is this"));
  assert.equal(models.at(-1), "m-fast");
  assert.equal(r.meta.model, "m-fast");
});

test("request validation: last turn must be from the prospect", () => {
  assert.throws(() => CallAssistRequest.parse({ offer: TEST_OFFER, context: "", transcript: [{ who: "them", text: "hi" }, { who: "me", text: "hello" }] }));
  assert.ok(PracticeRequest.safeParse({ action: "turn", offer: TEST_OFFER, persona: "x", difficulty: "tough", transcript: [{ who: "them", text: "Hello?" }] }).success);
  assert.ok(!PracticeRequest.safeParse({ action: "turn", offer: TEST_OFFER, persona: "x", difficulty: "impossible", transcript: [{ who: "them", text: "Hello?" }] }).success);
});

test("practice: turn and score return the right shapes", async () => {
  const base = { offer: TEST_OFFER, persona: "busy owner", difficulty: "busy" as const, language: "English", transcript: [{ who: "them" as const, text: "Hello?" }, { who: "me" as const, text: "Hi, Raj here. Is this a good time?" }] };
  adapters.gemini = async () => JSON.stringify({ prospect_line: "Who? I'm in the middle of something.", mood: "impatient", hint: "Give a one-line reason and ask permission." });
  const t = await runPractice(PracticeRequest.parse({ ...base, action: "turn" }));
  assert.equal(t.action, "turn");
  assert.ok("prospect_line" in t && t.prospect_line.length > 0);
  adapters.gemini = async () => JSON.stringify({
    scores: { opening: 6, discovery_questions: 4, objection_handling: 5, tonality_and_brevity: 7, booking_the_next_step: 3 }, overall: 5,
    strengths: ["Asked for permission"], fixes: [{ your_line: "Hi, Raj here.", better_line: "Hi, Raj here, is this a good time?", why: "pre-handles timing" }], verdict: "ok",
  });
  const s = await runPractice(PracticeRequest.parse({ ...base, action: "score" }));
  assert.equal(s.action, "score");
  assert.ok("overall" in s && s.overall === 5);
});
