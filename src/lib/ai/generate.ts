import { z } from "zod";
import { generateWithFallback, generateStructured, models } from "./provider.ts";
import {
  CRITIC_PROMPT,
  OFFER_PROMPT,
  REPLY_PROMPT,
  buildOutreachText,
  fullSystemPrompt,
  languageInstruction,
  liteSystemPrompt,
  offerJson,
} from "./prompts.ts";
import { COMPACT_MD } from "../knowledge.generated.ts";
import {
  CallScriptOnly,
  ObjectionsOnly,
  OfferCheck,
  OutreachFull,
  OutreachLite,
  ReplyCoach,
  type ExtraRequest,
  type GenerateRequest,
  type Meta,
  type Outreach,
  type ReplyRequest,
  type OfferCheckRequest,
} from "../schemas.ts";
import { ProviderError } from "./errors.ts";

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function fixWordCounts<T extends { openers: { text: string; word_count: number }[] }>(o: T): T {
  for (const op of o.openers) op.word_count = countWords(op.text);
  return o;
}

export async function runOutreach(req: GenerateRequest): Promise<Outreach> {
  if (req.do_not_contact) throw new ProviderError("app", 403, "This prospect is marked Do Not Contact.");

  const full = {
    system: fullSystemPrompt(),
    images: req.images,
    text: buildOutreachText(req),
    schema: OutreachFull,
  };
  const liteImage = req.lite_image ?? undefined;
  const lite = {
    system: liteSystemPrompt(),
    images: liteImage ? [liteImage] : [],
    text: buildOutreachText(req, { lite: true }),
    schema: OutreachLite,
  };

  const res = await generateWithFallback({ full, lite });
  let data = fixWordCounts(res.data as Outreach);
  let meta: Meta = res.meta;

  // Max quality: critic pass (only when the full-mode output exists).
  if (req.quality === "max" && !res.degraded) {
    try {
      const critic = await generateWithFallback({
        full: {
          system: `${CRITIC_PROMPT}\n\n# KNOWLEDGE\n${COMPACT_MD}`,
          images: [],
          text: `${full.text}\n\nDRAFT OUTPUT (JSON):\n${JSON.stringify(data)}`,
          schema: OutreachFull,
        },
      });
      if (!critic.degraded) {
        data = fixWordCounts(critic.data as Outreach);
        meta = { ...critic.meta, critic: true, note: critic.meta.note ?? res.meta.note };
      }
    } catch (e) {
      meta = { ...meta, note: `Critic pass skipped (${e instanceof ProviderError && e.isQuota ? "quota" : "error"})` };
    }
  }
  return { ...data, meta };
}

export async function runExtra(req: ExtraRequest) {
  const schema = req.part === "call_script" ? CallScriptOnly : ObjectionsOnly;
  const ask =
    req.part === "call_script"
      ? "Write the call script (Saad's flow, tonality cue on every line, every turn ends with a question, my lines max 2 sentences) with opener_options, steps, and branches for: who's this?, what's this about?, not a good time, not interested, send an email, how did you get my number?"
      : "Write the 4 most likely objections for THIS prospect (types: timing, money, decision_maker, stall, fit, trust; pick the 4 most relevant, distinct) with a response using Saad's objection method (agree, ask why, isolate, realign) and the method name.";
  const text = `${ask}\n\nOFFER PROFILE (JSON):\n${offerJson(req.offer)}\n\nPROSPECT SNAPSHOT:\n${req.snapshot_summary}\n\nPROSPECT INPUT:\n${req.prospect_text}\n\nChannel: ${req.channel}. ${languageInstruction(req.language)}`;
  const res = await generateWithFallback({
    full: { system: fullSystemPrompt(), images: [], text, schema },
    lite: {
      system: liteSystemPrompt(),
      images: req.lite_image ? [req.lite_image] : [],
      text: text.slice(0, 6000),
      schema,
    },
  });
  return { ...(res.data as z.infer<typeof schema>), meta: res.meta };
}

export async function runReply(req: ReplyRequest) {
  const text = `OFFER PROFILE (JSON; only source of proof):\n${offerJson(req.offer)}\n\nCONTEXT (prospect snapshot + my last message):\n${req.context}\n\nTHEIR REPLY:\n${req.their_reply || "(see screenshot)"}\n\nChannel: ${req.channel}. ${languageInstruction(req.language)}`;
  const res = await generateWithFallback({
    full: { system: `${REPLY_PROMPT}\n\n# KNOWLEDGE\n${fullSystemPrompt().split("# KNOWLEDGE")[1]}`, images: req.images, text, schema: ReplyCoach },
    lite: {
      system: `${REPLY_PROMPT}\n\n# KNOWLEDGE\n${COMPACT_MD}`,
      images: req.images.slice(0, 1),
      text: text.slice(0, 5000),
      schema: ReplyCoach,
    },
  });
  const data = res.data as z.infer<typeof ReplyCoach>;
  // Safety net: opt-outs always end in Do Not Contact, whatever the model says.
  if (data.classification === "opt_out" || data.classification === "angry") data.mark_do_not_contact = true;
  return { ...data, meta: res.meta };
}

export async function runOfferCheck(req: OfferCheckRequest) {
  const res = await generateWithFallback({
    full: {
      system: OFFER_PROMPT,
      images: [],
      text: `OFFER PROFILE (JSON):\n${offerJson(req.offer)}`,
      schema: OfferCheck,
    },
    lite: {
      system: OFFER_PROMPT,
      images: [],
      text: `OFFER PROFILE (JSON):\n${offerJson(req.offer)}`,
      schema: OfferCheck,
    },
  });
  return { ...(res.data as z.infer<typeof OfferCheck>), meta: res.meta };
}

export { generateStructured, models };
