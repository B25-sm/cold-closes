import { test } from "node:test";
import assert from "node:assert/strict";
import { activity, isEmptyDoc, mergeDocs, type SyncDoc } from "../src/lib/sync-merge.ts";
import { markSent, newProspect, setStage, type Prospect } from "../src/lib/pipeline.ts";
import { emptyOffer } from "../src/lib/schemas.ts";
import { TEST_OFFER } from "../eval/fixtures.ts";
import { sampleOutreach } from "../eval/sample.ts";

const mk = (name: string, created = "2026-01-01T00:00:00.000Z"): Prospect => ({
  ...newProspect({ result: sampleOutreach() as never, input_text: name, channel: "WhatsApp", language: "English", goal: "permission" }),
  name,
  created_at: created,
});
const doc = (over: Partial<SyncDoc> = {}): SyncDoc => ({
  v: 1, saved_at: "2026-01-01T00:00:00.000Z", offer: emptyOffer(), prospects: [], settings: { target: 100 }, deleted_ids: [], ...over,
});

test("empty doc detection", () => {
  assert.ok(isEmptyDoc(doc()));
  assert.ok(!isEmptyDoc(doc({ offer: TEST_OFFER })));
  assert.ok(!isEmptyDoc(doc({ prospects: [mk("A")] })));
});

test("union of prospects from two devices, newest first", () => {
  const a = mk("A", "2026-01-01T00:00:00.000Z"), b = mk("B", "2026-02-01T00:00:00.000Z");
  const m = mergeDocs(doc({ prospects: [a] }), doc({ prospects: [b] }));
  assert.deepEqual(m.prospects.map((p) => p.name), ["B", "A"]);
});

test("same prospect edited on both: the busier copy wins", () => {
  const base = mk("A");
  const sent = markSent(base, { kind: "opener", label: "x", text: "hi?" });
  assert.ok(activity(sent) > activity(base));
  assert.equal(mergeDocs(doc({ prospects: [base] }), doc({ prospects: [sent] })).prospects[0].messages.length, 1);
  assert.equal(mergeDocs(doc({ prospects: [sent] }), doc({ prospects: [base] })).prospects[0].messages.length, 1);
});

test("Do Not Contact always wins a conflict, whichever side it is on", () => {
  const base = mk("A");
  const busy = markSent(markSent(base, { kind: "opener", label: "x", text: "a?" }), { kind: "follow_up", label: "f", text: "b?" });
  const dnc = setStage(base, "Do Not Contact");
  assert.equal(mergeDocs(doc({ prospects: [busy] }), doc({ prospects: [dnc] })).prospects[0].stage, "Do Not Contact");
  assert.equal(mergeDocs(doc({ prospects: [dnc] }), doc({ prospects: [busy] })).prospects[0].stage, "Do Not Contact");
});

test("deleted prospects stay deleted (tombstones from either side)", () => {
  const a = mk("A"), b = mk("B");
  const m = mergeDocs(doc({ prospects: [b], deleted_ids: [a.id] }), doc({ prospects: [a, b] }));
  assert.deepEqual(m.prospects.map((p) => p.name), ["B"]);
  assert.ok(m.deleted_ids.includes(a.id));
  const m2 = mergeDocs(doc({ prospects: [a, b] }), doc({ prospects: [b], deleted_ids: [a.id] }));
  assert.deepEqual(m2.prospects.map((p) => p.name), ["B"]);
});

test("offer: local wins when filled, otherwise the server copy fills in a fresh browser", () => {
  assert.equal(mergeDocs(doc({ offer: { ...TEST_OFFER, name: "Local" } }), doc({ offer: { ...TEST_OFFER, name: "Remote" } })).offer.name, "Local");
  assert.equal(mergeDocs(doc(), doc({ offer: { ...TEST_OFFER, name: "Remote" } })).offer.name, "Remote");
});
