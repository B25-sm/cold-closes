// Pure, framework-free pipeline logic (unit-tested with node:test).
import type { Outreach, ReplyCoach, Winner } from "./schemas.ts";

export const STAGES = ["New", "Contacted", "Replied", "Call booked", "Won", "Lost", "Nurture", "Do Not Contact"] as const;
export type Stage = (typeof STAGES)[number];

export interface SentMessage {
  id: string;
  kind: "opener" | "follow_up" | "reactivation" | "reply";
  label: string;
  channel: string;
  text: string;
  created_at: string;
  sent_at?: string; // ISO
  outcome?: "got_reply" | "booked";
}

export interface ScheduledFollowUp {
  id: string;
  kind: "follow_up" | "reactivation";
  day_offset: number;
  text: string;
  note: string;
  due_date: string; // YYYY-MM-DD local
  done: boolean;
}

export interface ReplyEntry {
  id: string;
  at: string;
  their_reply: string;
  coach: ReplyCoach;
}

export interface Prospect {
  id: string;
  created_at: string;
  name: string;
  channel: string;
  language: string;
  goal: string;
  input_text: string;
  phone?: string;
  stage: Stage;
  reached: { contacted: boolean; replied: boolean; booked: boolean; won: boolean };
  result?: Outreach;
  messages: SentMessage[];
  follow_ups: ScheduledFollowUp[];
  replies: ReplyEntry[];
  first_opener_label?: string;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

// ---------- phone / WhatsApp ----------
export function detectPhone(text: string): string | undefined {
  const m = text.match(/(?:\+|00)?\d[\d\s().-]{8,16}\d/g);
  if (!m) return undefined;
  for (const raw of m) {
    let digits = raw.replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length === 10) digits = "91" + digits; // default India
    if (digits.length >= 11 && digits.length <= 15) return digits;
  }
  return undefined;
}

export function waLink(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

// ---------- creating a prospect ----------
export function newProspect(args: {
  result: Outreach;
  input_text: string;
  channel: string;
  language: string;
  goal: string;
  now?: Date;
}): Prospect {
  const now = args.now ?? new Date();
  return {
    id: uid(),
    created_at: now.toISOString(),
    name: args.result.snapshot.business_name || "Unnamed prospect",
    channel: args.channel,
    language: args.language,
    goal: args.goal,
    input_text: args.input_text,
    phone: detectPhone(`${args.result.snapshot.contact_found} ${args.input_text}`),
    stage: "New",
    reached: { contacted: false, replied: false, booked: false, won: false },
    result: args.result,
    messages: [],
    follow_ups: [],
    replies: [],
  };
}

export function isBlocked(p: Pick<Prospect, "stage">): boolean {
  return p.stage === "Do Not Contact";
}

// ---------- stages ----------
export function setStage(p: Prospect, stage: Stage): Prospect {
  const reached = { ...p.reached };
  if (stage === "Contacted") reached.contacted = true;
  if (stage === "Replied") Object.assign(reached, { contacted: true, replied: true });
  if (stage === "Call booked") Object.assign(reached, { contacted: true, replied: true, booked: true });
  if (stage === "Won") Object.assign(reached, { contacted: true, replied: true, booked: true, won: true });
  return { ...p, stage, reached };
}

const ORDER: Stage[] = ["New", "Contacted", "Replied", "Call booked", "Won"];
const atLeast = (cur: Stage, min: Stage) => ORDER.indexOf(cur) >= ORDER.indexOf(min);

/** Record that a message was actually sent (the user does the sending). */
export function markSent(
  p: Prospect,
  spec: { kind: SentMessage["kind"]; label: string; text: string; followUpId?: string },
  now: Date = new Date(),
): Prospect {
  if (isBlocked(p)) throw new Error("Do Not Contact");
  const msg: SentMessage = {
    id: uid(),
    kind: spec.kind,
    label: spec.label,
    channel: p.channel,
    text: spec.text,
    created_at: now.toISOString(),
    sent_at: now.toISOString(),
  };
  let next: Prospect = { ...p, messages: [...p.messages, msg] };
  if (next.stage === "New") next = setStage(next, "Contacted");

  if (spec.kind === "opener" && !p.first_opener_label) {
    next.first_opener_label = spec.label;
    if (p.result && p.follow_ups.length === 0) {
      next.follow_ups = [
        ...p.result.follow_ups.map<ScheduledFollowUp>((f, i) => ({
          id: `fu${i}`,
          kind: "follow_up",
          day_offset: f.day_offset,
          text: f.text,
          note: f.new_value_added,
          due_date: dateKey(addDays(now, f.day_offset)),
          done: false,
        })),
        {
          id: "react",
          kind: "reactivation",
          day_offset: p.result.nurture_recontact_days,
          text: p.result.reactivation,
          note: "Reactivation",
          due_date: dateKey(addDays(now, p.result.nurture_recontact_days)),
          done: false,
        },
      ];
    }
  }
  if (spec.followUpId) {
    next.follow_ups = next.follow_ups.map((f) => (f.id === spec.followUpId ? { ...f, done: true } : f));
  }
  return next;
}

export function markOutcome(p: Prospect, messageId: string, outcome: "got_reply" | "booked" | undefined): Prospect {
  let next: Prospect = { ...p, messages: p.messages.map((m) => (m.id === messageId ? { ...m, outcome } : m)) };
  if (outcome === "got_reply" && !atLeast(next.stage, "Replied") && !isBlocked(next)) next = setStage(next, "Replied");
  if (outcome === "booked" && !isBlocked(next)) next = setStage(next, "Call booked");
  return next;
}

/** Apply the Reply Coach result. opt_out / angry always end in Do Not Contact. */
export function applyCoach(p: Prospect, their_reply: string, coach: ReplyCoach, now: Date = new Date()): Prospect {
  let next: Prospect = {
    ...p,
    replies: [...p.replies, { id: uid(), at: now.toISOString(), their_reply, coach }],
  };
  if (coach.mark_do_not_contact || coach.classification === "opt_out" || coach.classification === "angry") {
    return setStage(next, "Do Not Contact");
  }
  if (!atLeast(next.stage, "Replied") && next.stage !== "Lost" && next.stage !== "Nurture") next = setStage(next, "Replied");
  if (coach.classification === "not_now") next = { ...next, stage: "Nurture" };
  if (coach.classification === "not_interested") next = { ...next, stage: "Lost" };
  return next;
}

// ---------- due today ----------
export interface DueItem {
  prospectId: string;
  prospectName: string;
  followUp: ScheduledFollowUp;
  overdueDays: number;
}

export function dueToday(prospects: Prospect[], today: Date = new Date()): DueItem[] {
  const t = dateKey(today);
  const out: DueItem[] = [];
  for (const p of prospects) {
    if (isBlocked(p)) continue;
    for (const f of p.follow_ups) {
      if (f.done || f.due_date > t) continue;
      if (f.kind === "follow_up" && p.stage !== "Contacted") continue; // they replied / closed
      if (f.kind === "reactivation" && !["Contacted", "Nurture", "Lost"].includes(p.stage)) continue;
      const overdue = Math.round((new Date(t).getTime() - new Date(f.due_date).getTime()) / 86400000);
      out.push({ prospectId: p.id, prospectName: p.name, followUp: f, overdueDays: overdue });
    }
  }
  return out.sort((a, b) => b.overdueDays - a.overdueDays);
}

// ---------- learning loop ----------
export function allWinners(prospects: Prospect[]): (Winner & { sent_at: string; prospectId: string })[] {
  const w: (Winner & { sent_at: string; prospectId: string })[] = [];
  for (const p of prospects) {
    for (const m of p.messages) {
      if (m.outcome && m.sent_at && m.kind !== "reply") {
        w.push({ channel: m.channel, label: m.label, text: m.text, outcome: m.outcome, sent_at: m.sent_at, prospectId: p.id });
      }
    }
  }
  return w;
}

/** Up to 5 winners to send with a generation: same channel first, booked before replied, newest first. */
export function relevantWinners(prospects: Prospect[], channel: string, max = 5): Winner[] {
  return allWinners(prospects)
    .sort((a, b) => {
      const ch = Number(b.channel === channel) - Number(a.channel === channel);
      if (ch) return ch;
      const oc = Number(b.outcome === "booked") - Number(a.outcome === "booked");
      if (oc) return oc;
      return b.sent_at.localeCompare(a.sent_at);
    })
    .slice(0, max)
    .map(({ channel, label, text, outcome }) => ({ channel, label, text, outcome }));
}

export function topWinners(prospects: Prospect[], n = 5) {
  return allWinners(prospects)
    .sort((a, b) => Number(b.outcome === "booked") - Number(a.outcome === "booked") || b.sent_at.localeCompare(a.sent_at))
    .slice(0, n);
}

// ---------- stats ----------
export function attemptsByDay(prospects: Prospect[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of prospects) {
    for (const m of p.messages) {
      if (m.sent_at && m.kind !== "reply") {
        const k = dateKey(new Date(m.sent_at));
        out[k] = (out[k] ?? 0) + 1;
      }
    }
  }
  return out;
}

/** Streak = consecutive days (ending today, or yesterday if today isn't done yet) with attempts >= target. */
export function streak(byDay: Record<string, number>, target: number, today: Date = new Date()): number {
  let d = today;
  if ((byDay[dateKey(d)] ?? 0) < target) d = addDays(d, -1);
  let n = 0;
  while ((byDay[dateKey(d)] ?? 0) >= target && target > 0) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export interface FunnelRow {
  key: string;
  sent: number;
  replied: number;
  booked: number;
  won: number;
}

export function funnel(prospects: Prospect[], by: "channel" | "label"): FunnelRow[] {
  const rows = new Map<string, FunnelRow>();
  for (const p of prospects) {
    if (!p.reached.contacted) continue;
    const key = by === "channel" ? p.channel : (p.first_opener_label ?? "(unlabelled)");
    const r = rows.get(key) ?? { key, sent: 0, replied: 0, booked: 0, won: 0 };
    r.sent++;
    if (p.reached.replied) r.replied++;
    if (p.reached.booked) r.booked++;
    if (p.reached.won) r.won++;
    rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => b.sent - a.sent);
}

export function summarizeSnapshot(r: Outreach): string {
  const s = r.snapshot;
  return [
    `${s.business_name} (${s.niche}, ${s.location}). Decision-maker guess: ${s.decision_maker_guess}.`,
    `Evidence: ${s.evidence.join("; ")}`,
    `Pains: ${s.pain_hypotheses.map((p) => p.pain).join(" | ")}`,
    `Free value chosen: ${r.angle.big_fast_value}`,
  ].join("\n");
}

// ---------- Do Not Contact guard ----------
/** Returns the DNC prospect that matches this input (by phone digits or business name), if any. */
export function findBlocked(prospects: Prospect[], inputText: string, businessName?: string): Prospect | undefined {
  const digits = inputText.replace(/\D/g, "");
  const lower = `${inputText} ${businessName ?? ""}`.toLowerCase();
  return prospects.find((p) => {
    if (!isBlocked(p)) return false;
    if (p.phone && digits.includes(p.phone.slice(-10))) return true;
    const n = p.name.trim().toLowerCase();
    return n.length >= 4 && n !== "unnamed prospect" && lower.includes(n);
  });
}
