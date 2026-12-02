import { FIXTURES, toRequest, TEST_OFFER } from "../eval/fixtures.ts";
import { buildOutreachText, liteSystemPrompt } from "../src/lib/ai/prompts.ts";
import { estimateGroqTokens } from "../src/lib/ai/groq.ts";
import { toJsonSchema } from "../src/lib/ai/gemini.ts";
import { OutreachLite } from "../src/lib/schemas.ts";

const schemaJson = JSON.stringify(toJsonSchema(OutreachLite, { stripDescriptions: true }));
console.log("lite schema chars:", schemaJson.length, "system chars:", liteSystemPrompt().length);
const winners = [0, 1].map((i) => ({ channel: "WhatsApp", label: "Bridge", text: "w".repeat(400), outcome: "booked" as const }));
const fat = { ...TEST_OFFER, what_i_sell: "s".repeat(600), proof: "p".repeat(500), dream_outcome: "d".repeat(300) };
for (const [name, offer] of [["typical", TEST_OFFER], ["fat", fat]] as const) {
  const req = toRequest(FIXTURES[0], { offer, winners, prospect_text: "t".repeat(3000) });
  const text = buildOutreachText(req, { lite: true });
  console.log(name, "est tokens:", estimateGroqTokens({ system: liteSystemPrompt(), text, schemaJson, images: 1 }));
}
