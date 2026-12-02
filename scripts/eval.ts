// Usage: node --env-file=.env.local --experimental-strip-types scripts/eval.ts [--limit N] [--fresh]
// Calls the real generation pipeline per fixture and checks every opener. Results are cached in .eval-cache/.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { FIXTURES, toRequest } from "../eval/fixtures.ts";
import { runOutreach } from "../src/lib/ai/generate.ts";
import { checkOutreach } from "../src/lib/eval-checks.ts";
import { fullSystemPrompt, buildOutreachText } from "../src/lib/ai/prompts.ts";

const args = process.argv.slice(2);
const limitIdx = args.indexOf("--limit");
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : FIXTURES.length;
const fresh = args.includes("--fresh");
const onlyIdx = args.indexOf("--only");
const only = onlyIdx >= 0 ? args[onlyIdx + 1] : undefined;
mkdirSync(".eval-cache", { recursive: true });

let failed = 0;
let live = 0;
for (const fx of FIXTURES.filter((f) => !only || f.id === only).slice(0, limit)) {
  const req = toRequest(fx);
  const key = createHash("sha256")
    .update(fullSystemPrompt() + buildOutreachText(req) + (process.env.MODEL_FAST ?? ""))
    .digest("hex")
    .slice(0, 16);
  const file = `.eval-cache/${fx.id}-${key}.json`;
  let data: unknown;
  let source = "cache";
  if (!fresh && existsSync(file)) {
    data = JSON.parse(readFileSync(file, "utf8"));
  } else {
    try {
      data = await runOutreach(req);
      writeFileSync(file, JSON.stringify(data, null, 2));
      source = "live";
      live++;
    } catch (e) {
      console.log(`SKIP  ${fx.id}: ${(e as Error).message} (cannot test live; not counted as a pass)`);
      failed++;
      continue;
    }
  }
  const meta = (data as { meta?: { model?: string; mode?: string } }).meta;
  const res = checkOutreach(data, { channel: fx.channel, keywords: fx.keywords, offer: req.offer, prospectText: fx.text, lite: meta?.mode === "lite" });
  console.log(`${res.ok ? "PASS" : "FAIL"}  ${fx.id} [${source}${meta?.model ? ", " + meta.model : ""}]`);
  for (const f of res.failures) console.log(`      - ${f}`);
  if (!res.ok) failed++;
}
console.log(`\n${failed === 0 ? "ALL PASSED" : failed + " problem(s)"} (live calls this run: ${live})`);
process.exit(failed ? 1 : 0);
