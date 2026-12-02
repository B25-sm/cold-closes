import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays, allWinners, applyCoach, attemptsByDay, dateKey, detectPhone, dueToday, findBlocked, funnel, isBlocked,
  markOutcome, markSent, newProspect, relevantWinners, setStage, streak, topWinners, waLink, type Prospect,
} from "../src/lib/pipeline.ts";
import type { Outreach, ReplyCoach } from "../src/lib/schemas.ts";

const outreach = {
  snapshot: { business_name: "Sunrise Bakery", contact_found: "98221 44556", niche: "bakery", location: "Nagpur", decision_maker_guess: "owner", evidence: [], pain_hypotheses: [], fit_score: 8, fit_reason: "", red_flags: [], unknowns_to_check: [] },
  hooks: ["h"], angle: { big_fast_value: "audit", why_it_lands: "", value_equation: "" },
  openers: [], follow_ups: [
    { day_offset: 3, text: "fu1", new_value_added: "tip" }, { day_offset: 7, text: "fu2", new_value_added: "tip" }, { day_offset: 14, text: "fu3", new_value_added: "tip" },
  ],
  reactivation: "still looking to grow?", nurture_recontact_days: 120,
  quality: { scores: {}, notes: "", risk_notes: [] },
} as unknown as Outreach;

const mk = (over: Partial<Prospect> = {}, channel = "WhatsApp"): Prospect => ({
  ...newProspect({ result: outreach, input_text: "Sunrise Bakery Nagpur +91 98221 44556", channel, language: "English", goal: "permission" }),
  ...over,
});
const coach = (c: Partial<ReplyCoach>): ReplyCoach => ({
  classification: "interested", what_they_mean: "", recommended_move: "", replies: [{ label: "a", text: "x" }, { label: "b", text: "y" }], mark_do_not_contact: false, ...c,
});

// ---------- M4 ----------
test("phone detection and wa.me link", () => {
  assert.equal(detectPhone("call 98221 44556 now"), "919822144556");
  assert.equal(detectPhone("+44 20 7946 0958"), "442079460958");
  assert.equal(detectPhone("no phone here 2024"), undefined);
  assert.equal(waLink("919822144556", "Hi there? ok"), "https://wa.me/919822144556?text=Hi%20there%3F%20ok");
  assert.equal(mk().phone, "919822144556");
});

test("opt_out reply -> Do Not Contact, even if the model forgot the flag", () => {
  let p = markSent(mk(), { kind: "opener", label: "Permission bridge", text: "hello?" });
  assert.equal(p.stage, "Contacted");
  p = applyCoach(p, "don't message me again", coach({ classification: "opt_out", mark_do_not_contact: false }));
  assert.equal(p.stage, "Do Not Contact");
  assert.ok(isBlocked(p));
  p = applyCoach(mk(), "you idiot stop", coach({ classification: "angry", mark_do_not_contact: true }));
  assert.equal(p.stage, "Do Not Contact");
});

test("Do Not Contact blocks sending, due list and regeneration for the same business/phone", () => {
  const dnc = setStage(markSent(mk(), { kind: "opener", label: "x", text: "hello?" }), "Do Not Contact");
  assert.throws(() => markSent(dnc, { kind: "follow_up", label: "f", text: "t" }), /Do Not Contact/);
  assert.equal(dueToday([dnc], addDays(new Date(), 400)).length, 0);
  assert.ok(findBlocked([dnc], "Sunrise Bakery posts daily"));
  assert.ok(findBlocked([dnc], "order on 098221 44556"));
  assert.ok(findBlocked([dnc], "some other text", "SUNRISE BAKERY"));
  assert.equal(findBlocked([dnc], "Totally different cafe 99999 11111"), undefined);
});

test("question / not_now / not_interested stage changes", () => {
  assert.equal(applyCoach(markSent(mk(), { kind: "opener", label: "x", text: "t?" }), "what is it?", coach({ classification: "question" })).stage, "Replied");
  assert.equal(applyCoach(mk(), "later", coach({ classification: "not_now" })).stage, "Nurture");
  assert.equal(applyCoach(mk(), "no", coach({ classification: "not_interested" })).stage, "Lost");
});

test("sending the first opener schedules follow-ups; due-today list works and stops on reply", () => {
  const day0 = new Date(2026, 0, 10, 10, 0);
  let p = markSent(mk(), { kind: "opener", label: "Permission bridge", text: "hi?" }, day0);
  assert.equal(p.follow_ups.length, 4);
  assert.equal(p.follow_ups[0].due_date, "2026-01-13");
  assert.equal(dueToday([p], new Date(2026, 0, 12)).length, 0);
  const due = dueToday([p], new Date(2026, 0, 13));
  assert.equal(due.length, 1);
  assert.equal(due[0].followUp.id, "fu0");
  assert.equal(dueToday([p], new Date(2026, 0, 20)).length, 2); // fu0 (overdue) + fu1
  p = markSent(p, { kind: "follow_up", label: "f", text: "fu1", followUpId: "fu0" }, new Date(2026, 0, 13));
  assert.equal(dueToday([p], new Date(2026, 0, 13)).length, 0);
  const replied = setStage(p, "Replied");
  assert.equal(dueToday([replied], new Date(2026, 0, 30)).length, 0, "no nagging after they replied");
  assert.equal(dueToday([p], new Date(2026, 4, 30)).filter((d) => d.followUp.kind === "reactivation").length, 1);
});

// ---------- M5 ----------
test("winners: got_reply / booked become winners, relevant ones prefer same channel + booked, max 5", () => {
  const a = markOutcome(markSent(mk({}, "WhatsApp"), { kind: "opener", label: "A", text: "msg A?" }, new Date(2026, 0, 1)), "", undefined);
  const withId = (p: Prospect, i: number) => p.messages[i].id;
  let p1 = markSent(mk({}, "WhatsApp"), { kind: "opener", label: "Bridge", text: "WA message?" }, new Date(2026, 0, 2));
  p1 = markOutcome(p1, withId(p1, 0), "got_reply");
  let p2 = markSent(mk({}, "LinkedIn"), { kind: "opener", label: "Note", text: "LI message?" }, new Date(2026, 0, 3));
  p2 = markOutcome(p2, withId(p2, 0), "booked");
  assert.equal(a.messages[0].outcome, undefined);
  assert.equal(allWinners([a, p1, p2]).length, 2);
  const rel = relevantWinners([a, p1, p2], "WhatsApp");
  assert.equal(rel[0].text, "WA message?");
  assert.equal(rel[1].text, "LI message?");
  assert.equal(topWinners([p1, p2])[0].outcome, "booked");
  const many = Array.from({ length: 8 }, (_, i) => {
    let p = markSent(mk(), { kind: "opener", label: "L" + i, text: "m" + i + "?" }, new Date(2026, 0, 1 + i));
    return markOutcome(p, p.messages[0].id, "got_reply");
  });
  assert.equal(relevantWinners(many, "WhatsApp").length, 5);
  assert.equal(p1.stage, "Replied");
  assert.equal(p2.stage, "Call booked");
});

test("Rule of 100 counts and streak", () => {
  const today = new Date(2026, 2, 10, 12);
  const mkSent = (d: Date, n: number) => {
    let p = mk();
    for (let i = 0; i < n; i++) p = markSent(p, { kind: "follow_up", label: "f", text: "t" + i }, d);
    return p;
  };
  const ps = [mkSent(today, 3), mkSent(addDays(today, -1), 3), mkSent(addDays(today, -2), 3), mkSent(addDays(today, -4), 3)];
  const by = attemptsByDay(ps);
  assert.equal(by[dateKey(today)], 3);
  assert.equal(streak(by, 3, today), 3);
  assert.equal(streak(by, 4, today), 0);
  assert.equal(streak(by, 100, today), 0);
  // today not finished yet: streak continues from yesterday
  const by2 = { ...by, [dateKey(today)]: 1 };
  assert.equal(streak(by2, 3, today), 2);
});

test("funnel per channel and per opener label", () => {
  const sendAs = (channel: string, label: string, stage?: "Replied" | "Call booked" | "Won") => {
    let p = markSent(mk({}, channel), { kind: "opener", label, text: label + "?" });
    if (stage) p = setStage(p, stage);
    return p;
  };
  const ps = [sendAs("WhatsApp", "Bridge", "Replied"), sendAs("WhatsApp", "Bridge", "Won"), sendAs("WhatsApp", "Audit"), sendAs("Email", "Audit", "Call booked"), mk()];
  const byCh = Object.fromEntries(funnel(ps, "channel").map((r) => [r.key, r]));
  assert.deepEqual(byCh["WhatsApp"], { key: "WhatsApp", sent: 3, replied: 2, booked: 1, won: 1 });
  assert.deepEqual(byCh["Email"], { key: "Email", sent: 1, replied: 1, booked: 1, won: 0 });
  const byLabel = Object.fromEntries(funnel(ps, "label").map((r) => [r.key, r]));
  assert.equal(byLabel["Bridge"].sent, 2);
  assert.equal(byLabel["Audit"].booked, 1);
});
