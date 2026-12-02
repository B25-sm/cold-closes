// Times one generation: node --env-file=.env.local --experimental-strip-types --no-warnings scripts/time.ts [fixtureIndex]
import { FIXTURES, toRequest } from "../eval/fixtures.ts";
import { fullSystemPrompt, buildOutreachText } from "../src/lib/ai/prompts.ts";
import { generateStructured } from "../src/lib/ai/provider.ts";
import { OutreachFull } from "../src/lib/schemas.ts";

const fx = FIXTURES[Number(process.argv[2] ?? 0)];
const req = toRequest(fx);
const t0 = Date.now();
const r = await generateStructured({
  system: fullSystemPrompt(),
  images: [],
  text: buildOutreachText(req),
  schema: OutreachFull,
  model: process.env.MODEL_FAST!,
  mode: "full",
});
console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, r.meta, "json chars:", JSON.stringify(r.data).length);
