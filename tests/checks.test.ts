import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOpener } from "../src/lib/eval-checks.ts";
import { TEST_OFFER } from "../eval/fixtures.ts";

const ctx = { channel: "Instagram DM", keywords: ["Brew Bench", "cold brew"], offer: TEST_OFFER, prospectText: "The Brew Bench has 4.6 stars and 800 reviews" };
const good =
  "Hey Meera, your cold brew tonic Reel looked great and the 4.6 stars on Google says people really love The Brew Bench. I help local cafes get more WhatsApp enquiries, and I took a Pune bakery from 4 to 31 enquiries a week in 6 weeks. I could record a free 10-minute audit video of your Instagram with three quick wins you can use this week. Want me to WhatsApp it to you?";

test("a good opener passes", () => {
  const r = checkOpener({ text: good }, ctx);
  assert.deepEqual(r.failures, []);
});

test("catches banned phrase, URL, price, missing question, invented number, bad first line", () => {
  const bad = "Greetings from Reelwise! I hope this finds you well. We charge Rs 15000 and got 500% growth for a client, see https://reelwise.in for details. Call me anytime";
  const r = checkOpener({ text: bad }, ctx);
  const joined = r.failures.join(" | ");
  for (const needle of ["banned phrase", "URL", "price", "question mark", "500", "fixture-specific", "word count"]) {
    assert.ok(joined.includes(needle), `expected failure mentioning "${needle}" in: ${joined}`);
  }
});

test("email needs a subject of 6 words or fewer and 60-120 words", () => {
  const r = checkOpener({ text: good, subject: "one two three four five six seven" }, { ...ctx, channel: "Email" });
  assert.ok(r.failures.some((f) => f.includes("subject")));
});

test("decimals and Dr. do not end the first sentence", () => {
  const t = "Dr. Kapoor, your 4.8 rating at Smile Craft stands out because patients mention braces explanations a lot, and many also mention slow WhatsApp replies which is where I help local clinics every single week. I made a free 10-minute audit video of your Instagram with three quick wins for you. Want me to send it over?";
  const r = checkOpener({ text: t }, { ...ctx, keywords: ["Kapoor"], prospectText: "Dr. Kapoor 4.8 rating Smile Craft" });
  assert.ok(!r.failures.some((f) => f.includes("first sentence")), r.failures.join("|"));
});
