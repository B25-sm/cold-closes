import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOutreachText, liteSystemPrompt, fullSystemPrompt } from "../src/lib/ai/prompts.ts";
import { TEST_OFFER, FIXTURES, toRequest } from "../eval/fixtures.ts";
import type { Winner } from "../src/lib/schemas.ts";

const winners: Winner[] = Array.from({ length: 7 }, (_, i) => ({
  channel: "WhatsApp", label: "Bridge " + i, text: `WINNER-TEXT-${i} want me to send it?`, outcome: i % 2 ? "booked" : "got_reply",
}));

test("winners are sent with the next request (max 5, labelled)", () => {
  const req = toRequest(FIXTURES[0], { winners: winners.slice(0, 5) });
  const text = buildOutreachText(req);
  assert.ok(text.includes("Messages that worked for me — match their style, not their content"));
  for (let i = 0; i < 5; i++) assert.ok(text.includes(`WINNER-TEXT-${i}`));
  assert.ok(!text.includes("WINNER-TEXT-5"));
  // even if more are passed in, only 5 reach the model
  assert.ok(!buildOutreachText({ ...req, winners }).includes("WINNER-TEXT-5"));
});

test("no winners -> no winners block", () => {
  assert.ok(!buildOutreachText(toRequest(FIXTURES[0])).includes("Messages that worked"));
});

test("lite request trims text to 1500 chars and uses compact knowledge only", () => {
  const long = "x".repeat(5000);
  const text = buildOutreachText({ ...toRequest(FIXTURES[0]), prospect_text: long }, { lite: true });
  assert.ok((text.match(/x+/g) ?? []).every((m) => m.length <= 1500));
  assert.ok(liteSystemPrompt().length < fullSystemPrompt().length * 0.6 && liteSystemPrompt().length < 4800);
  assert.ok(!liteSystemPrompt().includes("CLOSER (the sales call)"));
});
