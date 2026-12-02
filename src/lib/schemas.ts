import { z } from "zod";

export const CHANNELS = ["WhatsApp", "Instagram DM", "LinkedIn", "Email", "Phone"] as const;
export const GOALS = ["permission", "book_call", "direct_offer"] as const;
export const GOAL_LABELS: Record<(typeof GOALS)[number], string> = {
  permission: "Permission to send free value",
  book_call: "Book 15-min call",
  direct_offer: "Direct offer",
};
export const RUBRIC_KEYS = [
  "specificity",
  "brevity",
  "value_first",
  "single_ask",
  "human_tone",
  "honesty",
  "relevance",
  "next_step",
] as const;

// ---------- Offer profile (stored client-side, sent with each request) ----------
export const OfferProfile = z.object({
  name: z.string().max(200),
  business: z.string().max(300),
  languages: z.string().max(200),
  what_i_sell: z.string().max(1500),
  icp_industry: z.string().max(300),
  icp_size: z.string().max(300),
  icp_location: z.string().max(300),
  icp_decision_maker: z.string().max(300),
  dream_outcome: z.string().max(600),
  time_to_result: z.string().max(300),
  proof: z.string().max(1500),
  guarantee: z.string().max(600),
  price_range: z.string().max(300),
  big_fast_values: z.array(z.string().max(300)).max(3),
  calendar_link: z.string().max(500),
  saad_vp: z.string().max(600),
  hormozi_vp: z.string().max(600),
});
export type OfferProfile = z.infer<typeof OfferProfile>;

export const emptyOffer = (): OfferProfile => ({
  name: "",
  business: "",
  languages: "English",
  what_i_sell: "",
  icp_industry: "",
  icp_size: "",
  icp_location: "",
  icp_decision_maker: "",
  dream_outcome: "",
  time_to_result: "",
  proof: "",
  guarantee: "",
  price_range: "",
  big_fast_values: [],
  calendar_link: "",
  saad_vp: "",
  hormozi_vp: "",
});

// ---------- Outreach (model output) ----------
const Score = z.number().min(1).max(10);

export const Snapshot = z.object({
  business_name: z.string(),
  niche: z.string(),
  location: z.string(),
  decision_maker_guess: z.string(),
  contact_found: z.string().describe("Phone/email/handle visible in the input, or empty string"),
  evidence: z.array(z.string()).describe("Only facts actually visible in the input"),
  pain_hypotheses: z
    .array(
      z.object({
        pain: z.string().describe("Phrased as a hypothesis, observation + question"),
        evidence: z.string(),
        confidence: z.enum(["low", "medium", "high"]),
      }),
    )
    .min(2)
    .max(4),
  fit_score: Score,
  fit_reason: z.string(),
  red_flags: z.array(z.string()),
  unknowns_to_check: z.array(z.string()),
});

export const Opener = z.object({
  label: z.string().describe("Short strategy label, e.g. 'Permission bridge'"),
  channel: z.string(),
  language: z.string(),
  subject: z.string().optional().describe("Email only, 6 words or fewer"),
  text: z.string().describe("The message. Ends with exactly one easy question."),
  word_count: z.number(),
  why: z.string().describe("One line"),
});

export const CallLine = z.object({
  line: z.string(),
  tonality: z.string().describe("friendly | calm | confident | enthusiastic | empathetic | persuasive, plus pace/pause cue"),
});

export const CallScript = z.object({
  opener_options: z.array(CallLine.extend({ style: z.string() })).min(2).max(3),
  steps: z.array(CallLine.extend({ stage: z.string() })).min(5),
  branches: z
    .array(
      z.object({
        trigger: z.string().describe("who's this? | what's this about? | not a good time | not interested | send an email | how did you get my number?"),
        lines: z.array(CallLine).min(1),
      }),
    )
    .min(6),
});

export const Objection = z.object({
  objection: z.string(),
  type: z.enum(["timing", "money", "decision_maker", "stall", "fit", "trust"]),
  response: z.string(),
  method: z.string(),
});

export const Quality = z.object({
  scores: z.object({
    specificity: Score,
    brevity: Score,
    value_first: Score,
    single_ask: Score,
    human_tone: Score,
    honesty: Score,
    relevance: Score,
    next_step: Score,
  }),
  notes: z.string(),
  risk_notes: z.array(z.string()),
});

export const OutreachCore = z.object({
  snapshot: Snapshot,
  hooks: z.array(z.string()).min(1).max(3),
  angle: z.object({
    big_fast_value: z.string(),
    why_it_lands: z.string(),
    value_equation: z.string(),
  }),
  openers: z.array(Opener).length(3),
  follow_ups: z
    .array(z.object({ day_offset: z.number(), text: z.string(), new_value_added: z.string() }))
    .length(3),
  reactivation: z.string(),
  nurture_recontact_days: z.number().min(90).max(180),
  call_script: CallScript.optional(),
  objections: z.array(Objection).length(4).optional(),
  quality: Quality,
});
export type OutreachCore = z.infer<typeof OutreachCore>;

/** Lite mode (Groq): no call_script, no objections. */
export const OutreachLite = OutreachCore.omit({ call_script: true, objections: true });

/** Full mode: call_script and objections are required. */
export const OutreachFull = OutreachCore.required({ call_script: true, objections: true });

export const Meta = z.object({
  provider: z.enum(["gemini", "groq"]),
  model: z.string(),
  mode: z.enum(["full", "lite"]),
  critic: z.boolean().optional(),
  note: z.string().optional(),
});
export type Meta = z.infer<typeof Meta>;

export const Outreach = OutreachCore.extend({ meta: Meta.optional() });
export type Outreach = z.infer<typeof Outreach>;

export const CallScriptOnly = z.object({ call_script: CallScript });
export const ObjectionsOnly = z.object({ objections: z.array(Objection).length(4) });

// ---------- Reply coach ----------
export const REPLY_CLASSES = [
  "interested",
  "question",
  "objection",
  "not_now",
  "not_interested",
  "opt_out",
  "angry",
] as const;
export const OBJECTION_TYPES = ["timing", "money", "decision_maker", "stall", "fit", "trust"] as const;

export const ReplyCoach = z.object({
  classification: z.enum(REPLY_CLASSES),
  objection_type: z.enum(OBJECTION_TYPES).optional(),
  what_they_mean: z.string(),
  recommended_move: z.string(),
  closer_stage: z.string().optional().describe("CLOSER stage if a call is near, else omit"),
  replies: z
    .array(
      z.object({
        label: z.string(),
        text: z.string().describe("Uses ACA: Acknowledge, Compliment, Ask. Ends with one question. For opt_out/angry: a short polite exit, no question."),
      }),
    )
    .length(2),
  mark_do_not_contact: z.boolean(),
  next_follow_up_days: z.number().optional(),
});
export type ReplyCoach = z.infer<typeof ReplyCoach>;

// ---------- Offer check ----------
export const OfferCheck = z.object({
  scores: z.object({
    dream_outcome: Score.describe("10 = big, specific, desirable"),
    perceived_likelihood: Score.describe("10 = very believable (proof, guarantee)"),
    time_delay: Score.describe("10 = result arrives very fast"),
    effort: Score.describe("10 = almost no effort/sacrifice for the buyer"),
  }),
  weaknesses: z.array(z.string()),
  saad_vp: z.string().describe("I do X through Y to get Z"),
  hormozi_vp: z.string().describe("I help [who] get [result] in [time] without [effort], [proof]"),
  lead_magnet_ideas: z.array(z.string()).length(3),
  verdict: z.string(),
});
export type OfferCheck = z.infer<typeof OfferCheck>;

// ---------- Requests ----------
export const ImagePart = z.object({
  mimeType: z.string().regex(/^image\/(jpeg|png|webp)$/),
  data: z.string().max(3_000_000), // base64
});
export type ImagePart = z.infer<typeof ImagePart>;

export const Winner = z.object({
  channel: z.string().max(40),
  label: z.string().max(100),
  text: z.string().max(1500),
  outcome: z.enum(["got_reply", "booked"]),
});
export type Winner = z.infer<typeof Winner>;

export const GenerateRequest = z.object({
  offer: OfferProfile,
  prospect_text: z.string().max(12000),
  channel: z.enum(CHANNELS),
  language: z.string().max(100),
  goal: z.enum(GOALS),
  quality: z.enum(["fast", "max"]),
  images: z.array(ImagePart).max(4).default([]),
  lite_image: ImagePart.optional(),
  winners: z.array(Winner).max(5).default([]),
  do_not_contact: z.boolean().optional(),
});
export type GenerateRequest = z.infer<typeof GenerateRequest>;

export const ExtraRequest = z.object({
  part: z.enum(["call_script", "objections"]),
  offer: OfferProfile,
  prospect_text: z.string().max(12000),
  channel: z.enum(CHANNELS),
  language: z.string().max(100),
  goal: z.enum(GOALS),
  snapshot_summary: z.string().max(3000),
  lite_image: ImagePart.optional(),
  do_not_contact: z.boolean().optional(),
});
export type ExtraRequest = z.infer<typeof ExtraRequest>;

export const ReplyRequest = z.object({
  offer: OfferProfile,
  channel: z.enum(CHANNELS),
  language: z.string().max(100),
  context: z.string().max(5000).describe("Snapshot summary + my last message"),
  their_reply: z.string().max(5000),
  images: z.array(ImagePart).max(2).default([]),
});
export type ReplyRequest = z.infer<typeof ReplyRequest>;

export const OfferCheckRequest = z.object({ offer: OfferProfile });
export type OfferCheckRequest = z.infer<typeof OfferCheckRequest>;

// ---------- Live call assist + practice ----------
const Turn = z.object({ who: z.enum(["them", "me"]), text: z.string().max(1200) });
export type Turn = z.infer<typeof Turn>;

export const CallAssistRequest = z.object({
  offer: OfferProfile,
  context: z.string().max(4000), // prospect snapshot or free text
  transcript: z.array(Turn).min(1).max(40),
  language: z.string().max(100).default("English"),
}).refine((r) => r.transcript[r.transcript.length - 1].who === "them", { message: "Last turn must be from the prospect" });
export type CallAssistRequest = z.infer<typeof CallAssistRequest>;

export const CallAssist = z.object({
  stage: z.string().describe("Where the call is in Saad's flow / CLOSER: Open, Good-time check, Value prop + intent, BANT, Objection, Book the meeting, Close"),
  what_they_mean: z.string().describe("One short sentence"),
  next_line: CallLine.describe("What I say next: max 2 sentences, ends with ONE question"),
  backup_line: CallLine.describe("Alternative if the first line doesn't land"),
  objection_type: z.enum(OBJECTION_TYPES).optional(),
  method_step: z.string().optional().describe("Which step of agree / ask why / discover all / isolate / realign-or-educate"),
  tag: z.enum(["hot", "warm", "nurture", "disqualify"]).optional(),
  watch_out: z.string().describe("One short caution, e.g. 'do not pitch yet'"),
  stop_call: z.boolean().describe("true if they asked to stop / not be called again / angry: then next_line is a polite goodbye with no question"),
});
export type CallAssist = z.infer<typeof CallAssist>;

export const DIFFICULTIES = ["friendly", "busy", "skeptical", "tough"] as const;

export const PracticeRequest = z.object({
  action: z.enum(["turn", "score"]),
  offer: OfferProfile,
  persona: z.string().max(1500),
  difficulty: z.enum(DIFFICULTIES),
  transcript: z.array(Turn.extend({ who: z.enum(["them", "me"]) })).min(1).max(60),
  language: z.string().max(100).default("English"),
});
export type PracticeRequest = z.infer<typeof PracticeRequest>;

export const PracticeTurn = z.object({
  prospect_line: z.string().describe("What the prospect says next, in character, 1-3 short sentences, realistic phone speech"),
  mood: z.string().describe("One or two words, e.g. 'impatient', 'curious'"),
  hint: z.string().describe("Private coach whisper for the seller about what to do next (Saad/Hormozi method), one sentence"),
});

export const PracticeScore = z.object({
  scores: z.object({
    opening: Score,
    discovery_questions: Score,
    objection_handling: Score,
    tonality_and_brevity: Score,
    booking_the_next_step: Score,
  }),
  overall: Score,
  strengths: z.array(z.string()).max(4),
  fixes: z.array(z.object({ your_line: z.string(), better_line: z.string(), why: z.string() })).max(4),
  verdict: z.string(),
});
export type PracticeScore = z.infer<typeof PracticeScore>;
