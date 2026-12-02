import { OutreachFull, OutreachLite, type OfferProfile } from "./schemas.ts";

export const BANNED = [
  "dear sir/madam",
  "dear sir",
  "greetings",
  "i hope this finds you well",
  "i came across your profile",
  "we are a leading",
  "just following up",
  "just checking in",
  "revolutionize",
  "synergy",
];

const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export interface CheckResult {
  ok: boolean;
  failures: string[];
}

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|io|co|app|me|ly|net|org)\b(\/|\b))/i;
const PRICE_RE = /(₹|\$|€|£|\brs\.?\s?\d|\binr\b|\busd\b|\d\s?(k|lakh|lakhs|crore)\b\s?(per|\/|a)\s?(month|mo)|\bpricing\b|\b(our|my|the) price\b|\bwe charge\b|\bstarts? at\b)/i;
const EMOJI_RE = /\p{Extended_Pictographic}/gu;

function firstSentence(text: string): string {
  // End at . ! ? followed by whitespace/end, or a newline. Decimals ("4.6") and abbreviations ("Dr.") don't end a sentence.
  const t = text.trim();
  const re = /[.!?](?=\s|$)|\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const before = t.slice(0, m.index);
    if (m[0] !== "\n" && /\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St)$/i.test(before)) continue;
    return t.slice(0, m.index + 1).trim();
  }
  return t;
}

function numbersIn(s: string): string[] {
  return (s.match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/[,.]$/, ""));
}

/** Checks one opener against the doctrine. `source` = offer JSON + prospect input (the only places a number may come from). */
export function checkOpener(
  opener: { text: string; channel?: string; subject?: string },
  ctx: { channel: string; keywords: string[]; offer: OfferProfile; prospectText: string },
): CheckResult {
  const f: string[] = [];
  const t = opener.text.trim();
  const words = countWords(t);

  if (ctx.channel === "Email") {
    if (words < 60 || words > 120) f.push(`email word count ${words} not in 60-120`);
    if (!opener.subject || countWords(opener.subject) > 6) f.push("email subject missing or longer than 6 words");
  } else if (ctx.channel === "LinkedIn") {
    if (t.length > 300) f.push(`LinkedIn note ${t.length} chars (> ~250, 300 max)`);
    if (t.length < 80) f.push(`LinkedIn note too short (${t.length} chars)`);
  } else if (words < 40 || words > 90) {
    f.push(`word count ${words} not in 40-90`);
  }

  const withoutTrailing = t.replace(/[\s\p{Extended_Pictographic}\uFE0F]+$/gu, "");
  if (!withoutTrailing.endsWith("?")) f.push("does not end with a question mark");
  if (URL_RE.test(t)) f.push("contains a URL");
  if (PRICE_RE.test(t)) f.push("mentions a price");
  const lower = t.toLowerCase();
  for (const b of BANNED) if (lower.includes(b)) f.push(`banned phrase: "${b}"`);
  if ((t.match(EMOJI_RE) ?? []).length > 1) f.push("more than 1 emoji");

  const fs = firstSentence(t).toLowerCase();
  if (ctx.keywords.length > 0 && !ctx.keywords.some((k) => fs.includes(k.toLowerCase()))) {
    f.push(`first sentence has no fixture-specific detail: "${firstSentence(t).slice(0, 80)}"`);
  }

  // Proof: any number must come from the offer profile or the prospect's own input.
  const norm = (n: string) => n.replace(/,/g, "");
  const allowed = new Set(numbersIn(JSON.stringify(ctx.offer) + " " + ctx.prospectText).map(norm));
  // "4.1k" is a fair rewording of "4,100": accept k-suffixed numbers whose thousands value is allowed.
  const okNum = (n: string, k: boolean) => allowed.has(norm(n)) || (k && allowed.has(String(Math.round(parseFloat(norm(n)) * 1000))));
  for (const m of t.matchAll(/(\d[\d,.]*\d|\d)(\s?[kK]\b)?/g)) {
    const n = m[1].replace(/[,.]$/, "");
    if (!okNum(n, Boolean(m[2]))) f.push(`number "${n}" not in offer profile or input (invented proof?)`);
  }
  if (/\bmutual (friend|connection)s?\b|\bwe (have )?worked with\b|\bour clients\b/i.test(t) && !/our clients/i.test(JSON.stringify(ctx.offer))) {
    f.push("claims a relationship/client base not in the offer profile");
  }
  return { ok: f.length === 0, failures: f };
}

export function checkOutreach(
  data: unknown,
  ctx: { channel: string; keywords: string[]; offer: OfferProfile; prospectText: string; lite?: boolean },
): CheckResult {
  const failures: string[] = [];
  const parsed = (ctx.lite ? OutreachLite : OutreachFull).safeParse(data);
  if (!parsed.success) return { ok: false, failures: ["schema: " + JSON.stringify(parsed.error.issues.slice(0, 3))] };
  parsed.data.openers.forEach((o, i) => {
    const r = checkOpener(o, ctx);
    r.failures.forEach((x) => failures.push(`opener ${i + 1} (${o.label}): ${x}`));
  });
  parsed.data.follow_ups.forEach((fu, i) => {
    const lower = fu.text.toLowerCase();
    for (const b of BANNED) if (lower.includes(b)) failures.push(`follow-up ${i + 1} banned phrase "${b}"`);
  });
  return { ok: failures.length === 0, failures };
}
