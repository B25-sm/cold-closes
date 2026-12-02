import type { OutreachFull } from "../src/lib/schemas.ts";
import type { z } from "zod";

export type SampleOutreach = z.infer<typeof OutreachFull>;

const opener = (label: string) => ({
  label,
  channel: "WhatsApp",
  language: "English",
  text: "Hey, saw the Monsoon Linen drop on Threadline and the 12-piece limit is a smart touch. Noticed three people asking about price on the post with no reply visible, which usually means lost orders. I help local brands answer DMs fast and I took a Pune bakery from 4 to 31 enquiries a week in 6 weeks. I can record a free 10-minute audit of your Instagram showing where orders slip away. Want me to WhatsApp it to you?",
  word_count: 0,
  why: "Visible gap plus free value",
});
const line = { line: "Hi, is this a good time?", tonality: "friendly, relaxed pace" };

export function sampleOutreach(over: Partial<SampleOutreach> = {}): SampleOutreach {
  return {
    snapshot: {
      business_name: "Threadline", niche: "Handloom linen wear", location: "Kolkata", decision_maker_guess: "Founder",
      contact_found: "", evidence: ["12-piece Monsoon drop", "3 unanswered price comments"],
      pain_hypotheses: [
        { pain: "Are price questions in comments going unanswered?", evidence: "3 comments, no replies", confidence: "medium" },
        { pain: "Is DM ordering slowing sales?", evidence: "Orders mainly by DM", confidence: "low" },
      ],
      fit_score: 8, fit_reason: "Small D2C brand", red_flags: [], unknowns_to_check: ["Who replies to DMs?"],
    },
    hooks: ["Monsoon Linen drop, 12 pieces"],
    angle: { big_fast_value: "Free 10-minute audit video", why_it_lands: "Shows lost orders", value_equation: "Faster result, no effort" },
    openers: [opener("Permission bridge"), opener("Observation + question"), opener("Mini audit")],
    follow_ups: [1, 2, 3].map((i) => ({ day_offset: i * 3, text: `Follow-up ${i}: here is a new tip for you?`, new_value_added: "tip" })),
    reactivation: "Still looking to get more orders from Instagram?",
    nurture_recontact_days: 120,
    call_script: {
      opener_options: [{ style: "Honest cold open", ...line }, { style: "Old friend", ...line }],
      steps: ["Open", "Name", "Value prop", "BANT", "Book"].map((stage) => ({ stage, ...line })),
      branches: ["who is this?", "what is this about?", "not a good time", "not interested", "send an email", "how did you get my number?"].map((trigger) => ({ trigger, lines: [line] })),
    },
    objections: (["timing", "money", "decision_maker", "stall"] as const).map((type) => ({ objection: type, type, response: "Makes sense, why is that?", method: "Agree then ask" })),
    quality: {
      scores: { specificity: 8, brevity: 8, value_first: 8, single_ask: 9, human_tone: 8, honesty: 9, relevance: 8, next_step: 8 },
      notes: "ok", risk_notes: [],
    },
    ...over,
  };
}
