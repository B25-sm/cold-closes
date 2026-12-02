You are building "Cold Closer": a private web app that writes cold outreach messages using Alex Hormozi's and Saad Khaja's sales methods. I paste a screenshot or text about a business, and the app gives me personalized messages, follow-ups, a call script and objection handling, then coaches my replies until a call is booked.

STEP 0 (do this first): Save this entire prompt as SPEC.md in the project root. Re-read it before every milestone. Build ONE milestone at a time, run it, check its acceptance tests, then stop and tell me what changed and how to test it.

========================================
1. RULES
========================================
- Must cost $0 to run: no database, no paid services, no auth provider.
- Hosting: Vercel. AI: Google Gemini API free tier (primary), Groq API free tier (backup).
- API keys stay server-side only. All AI calls go through server route handlers.
- Before writing SDK code, check the official docs (ai.google.dev, console.groq.com/docs, nextjs.org, vercel.com/docs). Don't trust memory for SDK syntax or model IDs.
- Ask me before adding any dependency not listed below.
- No scraping, no bulk sending, no auto-dialing. I send every message myself.

========================================
2. STACK + ENV
========================================
- Next.js (latest stable, App Router, TypeScript, src/), Tailwind, shadcn/ui, zod.
- Gemini via the Google Gen AI SDK; Groq via its OpenAI-compatible API.
- Image resizing with <canvas>. Storage in localStorage, with JSON export/import.

Env vars:
- AI_PROVIDER=gemini
- FALLBACK_PROVIDER=groq
- GEMINI_API_KEY
- GROQ_API_KEY (optional)
- MODEL_FAST=gemini-3.8-flash
- MODEL_GEMINI_LITE=gemini-3.5-flash-lite
- MODEL_GROQ=qwen/qwen3.8-27b
- APP_PASSWORD
- SESSION_SECRET

Model checks: confirm image support for each model in the docs. If gemini-3.8-flash can't take images, use gemini-3.6-flash.

Vercel limits:
- Request body max is 4.5 MB, so keep the total payload under 4 MB.
- Set maxDuration = 120 on the AI routes.

AI layer: src/lib/ai/provider.ts with one function
  generateStructured({ system, images, text, schema, model, mode: "full" | "lite" })
Adapters: gemini (full mode) and groq (lite mode). Routes never call an SDK directly.

========================================
3. SCREENS
========================================
Global:
- Mobile-first design, large copy buttons.
- Header shows a "Generations today" counter and a badge naming the provider of the last result.

1) /login
- Single password from APP_PASSWORD.
- Sets an HTTP-only signed cookie (7 days).
- middleware.ts protects every other page.

2) /offer — my offer profile (required before the first generation)
- Fields: my name, business, languages, what I sell, ICP (industry, size, location, decision-maker), dream outcome, time to first result.
- Proof field: the ONLY proof messages may ever cite.
- Also: guarantee, price range, up to 3 free "Big Fast Value" items (e.g. "free 10-min audit video"), calendar link.
- Value prop in two formats:
  - "I do X through Y to get Z"
  - "I help [who] get [result] in [time] without [effort], [proof]"
- "Sharpen my offer" button: scores the 4 Value Equation levers, lists weaknesses, rewrites both value props, and suggests 3 lead-magnet ideas.
- Note at the top: "Only add public info."

3) / — New Prospect (main screen)
Inputs:
- Paste (Ctrl/Cmd+V), drag, or upload up to 4 screenshots.
- A textarea for bio, captions, and notes.
- Channel: WhatsApp / Instagram DM / LinkedIn / Email / Phone.
- Language: English / Hinglish / Hindi / Other (free text) / Match prospect.
- Goal: Permission to send free value (default) / Book 15-min call / Direct offer.
- Quality: Fast / Max ("uses 2 credits").

Outputs as cards:
- Snapshot: business, decision-maker guess, evidence actually visible, 2–4 pain hypotheses (each with evidence + confidence), fit score 1–10, red flags, unknowns to check.
- Hooks: 1–3 personalization hooks tied to visible evidence.
- Angle: the chosen free value, with Value Equation reasoning.
- 3 opener variants, each with a strategy label, word count, and one-line "why".
  - Buttons: Copy, Mark as sent, Open in WhatsApp (https://wa.me/<digits>?text=<encoded> when a phone number is detected).
- 3 follow-ups: each adds NEW value, each with a day offset.
- Reactivation message and a nurture recontact date (90–180 days).
- Call script: tonality cue on every line, plus branches for "who's this?", "what's this about?", "not a good time", "not interested", "send an email", "how did you get my number?".
- 4 likely objections with responses.
- Quality report: rubric scores plus risk notes.
- Auto-save the prospect to the pipeline.

4) /prospect/[id] — Reply Coach
- I paste their reply as text or a screenshot.
- It classifies: interested / question / objection (timing, money, decision_maker, stall, fit, trust) / not_now / not_interested / opt_out / angry.
- It returns: what they mean, the next move, 2 reply options using ACA, and the CLOSER stage if a call is near.
- opt_out or angry: a polite exit line, and the prospect is auto-marked Do Not Contact.

5) /pipeline
- Stages: New → Contacted → Replied → Call booked → Won / Lost / Nurture / Do Not Contact.
- A "Due today" list, search, and JSON export/import.
- Never generate messages for Do Not Contact prospects.

6) /stats
- Rule of 100 counter (daily target 100, editable) with a streak.
- Funnel: sent → replied → booked → won, per channel and per opener label.
- Top 5 winning messages.

Learning loop:
- Messages I mark "got reply" or "booked call" become winners.
- Send up to 5 relevant winners with each generation, labeled "Messages that worked for me — match their style, not their content."

========================================
4. API + AI PIPELINE
========================================
Routes (all POST, zod-validated, cookie required):
- /api/login
- /api/offer-check
- /api/generate
- /api/extra (part: call_script | objections)
- /api/reply

Full mode (Gemini):
- System prompt = MASTER PROMPT + all /knowledge files.
- Images go first, then one text block with offer JSON, prospect text, settings and winners.
- Use native structured output (JSON schema). Validate with zod; retry once on failure.
- Max quality = a second "critic" call that scores against the rubric and rewrites anything below 8.

Lite mode (Groq backup):
- Groq's free plan is small (about 8K tokens/minute), so keep each request under about 7K tokens.
- Use only /knowledge/compact.md.
- Send 1 image (image 1 resized to 1024px; the client always prepares this "liteImage").
- Trim prospect text to 1,500 characters. max_completion_tokens around 2,000.
- Output skips call_script and objections. Each of those gets a "Generate" button that calls /api/extra.
- Use JSON schema mode if the docs say it's supported, otherwise JSON mode with the schema in the prompt.
- Read the retry-after and x-ratelimit headers.

Quota fallback on 429:
1. Retry once.
2. Try MODEL_GEMINI_LITE.
3. Try Groq lite (if a key is set).
4. Show "Free quota reached — try again later."

Images:
- Resize to max 1600px, JPEG 0.85, total under 4 MB.
- 413 errors show "Images too large".

========================================
5. KNOWLEDGE FILES (create these in /knowledge, plus a prebuild script that turns them into src/lib/knowledge.generated.ts string constants)
========================================

--- hormozi.md ---
Core Four: warm outreach, content, cold outreach, paid ads. Master one first.
Cold outreach recipe: list → personalize → big fast value → volume → follow up.
Rule of 100: 100 outreach attempts a day for 100 days. Then study what worked and repeat it.

Personalize:
- Use 1–3 specific facts (recent post, product, review, milestone).
- Compliment something real. Generic messages get ignored.

Big Fast Value:
- Lead with value, not a pitch.
- A lead magnet = a complete solution to a narrow problem that leads into the core offer.
- Types: reveal a hidden problem / a sample of the core offer / one step of a bigger process.
- Formats: tool, info, free service (audit), physical.
- It should feel worth paying for.

Value Equation: (Dream Outcome × Perceived Likelihood) ÷ (Time Delay × Effort).
- Raise the outcome and believability: proof, similar results, specifics, guarantee, describing their exact situation.
- Cut time and effort.
- The opposites persuade too: the cost of staying stuck, the slow current path, wasted effort.

CTA: one tiny ask. Urgency only if it's real.
Follow up 2–3 times, adding new value each time. Recontact after 3–6 months: "still looking to [desire]?"

Replies use ACA: Acknowledge (restate), Compliment (tie to a positive trait), Ask (one step closer).
Early stage: do the first clients free for testimonials, and say so honestly.

CLOSER (the sales call):
- Clarify why they're here and why now.
- Label the problem THEY named.
- Overview past attempts (what they tried, why it failed, not their fault).
- Sell the vacation, not the plane flight (outcome, about 3 points).
- Explain away concerns (timing, money, decision-maker, stall, fit), then ask again.
- Reinforce the decision within about 24h.
Mostly questions. Readiness scale: "1–10?" → "why not lower?" → "what makes it a 10?"

--- saad.md ---
Mindset:
- Sales is helping, not taking.
- Value Delta = value received − price paid. Make that gap obvious.
- Indian buyers distrust salespeople, so never sound like one early.
- Stay composed. Be curious: ask "why" up to 3 times. The job of sales is clarity.

Prep:
- Define the ICP as one specific person.
- Value prop: "I do X through Y to get Z."

30-second rule:
- You have about 30 seconds of grace. Don't pitch or sound salesy.
- Each small yes unlocks about 10 more seconds.

Call flow:
1) Open. Options:
   - Old-friend tone: first name, casual "how's your day going?", no "sir". Never claim to know them.
   - Honest cold open: "this is a cold call — 30 seconds?"
   - A pattern interrupt.
2) Give your name and company without explaining. Ask "Is this a good time?" early, which pre-handles the time objection. Move frequent late objections to the front.
3) One-line value prop → intent check: "is that something you're looking at?"
4) BANT. Frame it: "I don't want to waste your time, a few quick questions?"
   - Budget, Authority, Need, Timeline.
   - Then qualify / disqualify / educate / realign, and tag hot / warm / nurture.
5) Goal ladder: book meeting → permission to stay in touch and call back → referral ("who would this be relevant to?"). Try all three before ending.

Booking:
- Give two options ("Thursday or Friday?"). Never ask "when are you free?"
- Confirm the invite on their calendar during the call, and remind them the morning of.

Questions control the conversation. Never end a turn on a statement.

"Not a good time":
- Agree, then "before I let you go…": one-line value + a choice (useful, or never call again).

"Where did you get my number?":
- Apologize, offer removal, stay calm, give one reason, let them choose. If they say stop, stop.

Objections:
1. Agree (never reject the premise).
2. Ask why.
3. Discover all objections.
4. Isolate: "if we solved this, anything else stopping you?"
5. Realign or educate.
- A price push after clear intent is a buying objection: stay light.
- "No budget": no access to money (disqualify) vs. money allocated elsewhere (realign).
- "Cheaper agency": compare outcomes, not hours.

Tonality pillars: rhythm, pitch, volume, pause. When to use each tone:
- friendly: openers
- calm: discovery
- confident: price and next steps
- enthusiastic: rapport, real urgency
- empathetic: pain
- persuasive: objections (start low, build, pause)

Track: dials → connects → meetings → shows → closes.

--- doctrine.md ---
Hormozi decides WHAT to offer. Saad decides HOW the conversation runs. The first touch sells the next step, not the service.

Default channel ladder:
DM where I found them → ask "want me to WhatsApp you the [free value]?" → deliver it → two-slot call ask → CLOSER call.
Cold WhatsApp as the first touch is allowed, but add a risk note.

Text rules:
- Openers 40–90 words; email 60–120 words with a subject of 6 words or fewer; LinkedIn note about 250 characters.
- First line is about THEM, using a visible detail.
- Exactly one easy question, at the end.
- No links or prices in the first message. Max 1 emoji.
- Banned: "Dear Sir/Madam", "Greetings", "I hope this finds you well", "I came across your profile", "we are a leading", "just following up", "just checking in", "revolutionize", "synergy".
- Write like a human texting.
- Never invent facts, results, mutual contacts, deadlines, or a relationship. Proof only from the offer profile.
- Hinglish = natural Roman-script mixing, business terms in English.
- Follow-ups always add new value. Max 3, then reactivation.

Call script rules:
- Saad's flow, a tonality cue on every line, every turn ends with a question, my lines 2 sentences max.

Evidence rules:
- Use only what's visible. Pains are hypotheses. Phrase them as observation + question.
- If the input is too thin, say what to look up.

Compliance:
- Business contacts the business itself published only. Honor opt-outs instantly.
- WhatsApp reports can ban numbers, so prefer the permission bridge.
- Indian calls: TRAI restricts telemarketing from regular 10-digit numbers, so keep calls personal and low-volume, and stop when asked.

--- compact.md ---
Write a version of the three files above in under 450 words. Keep every rule from doctrine.md.

MASTER PROMPT (src/lib/ai/prompts.ts):
"You are Cold Closer, an elite outbound strategist trained on Hormozi's and Saad Khaja's methods (knowledge below).
1) Extract only what's visible in images/text: name, niche, location, counts, posting frequency, offers, visible gaps, contact details.
2) Judge fit against the ICP (below 4 → say why, keep it minimal).
3) Form 2–4 evidence-based pain hypotheses.
4) Pick the strongest Big Fast Value from the offer profile and apply the Value Equation.
5) Write outputs per the doctrine.
6) Score against the rubric and rewrite anything below 8.
Return only valid JSON matching the schema."

RUBRIC (1–10 each): specificity, brevity, value_first, single_ask, human_tone, honesty, relevance, next_step.

========================================
6. SCHEMAS (zod)
========================================
Outreach:
- snapshot: business_name, niche, location, decision_maker_guess, contact_found, evidence[], pain_hypotheses[{pain, evidence, confidence}], fit_score, fit_reason, red_flags[], unknowns_to_check[]
- hooks[1-3]
- angle: big_fast_value, why_it_lands, value_equation
- openers[3]: label, channel, language, subject?, text, word_count, why
- follow_ups[3]: day_offset, text, new_value_added
- reactivation, nurture_recontact_days
- call_script? (opener_options + steps with stage, line, tonality, branches)
- objections?[4]: objection, type, response, method
- quality: scores per rubric key, notes, risk_notes
- meta: provider, model, mode (set by the server)

ReplyCoach: classification, objection_type?, what_they_mean, recommended_move, closer_stage?, replies[2], mark_do_not_contact, next_follow_up_days?

OfferCheck: scores (4 levers), weaknesses, saad_vp, hormozi_vp, lead_magnet_ideas[3], verdict

========================================
7. MILESTONES (stop after each)
========================================
M0 Scaffold:
- Next.js + Tailwind + shadcn, login + middleware, knowledge files + prebuild script, README (setup, env, Vercel deploy).
- Test: logged-out visits redirect; build passes; no API key names in .next/static.

M1 Offer page + /api/offer-check.
- Test: a vague offer gets low scores and concrete rewrites.

M2 Generator (text only, Gemini):
- Create 5 fixtures (café Instagram, dental clinic Google listing, clothing brand Instagram, real-estate broker LinkedIn, gym Instagram).
- Add `npm run eval` with --limit and result caching.
- Every opener must pass: valid schema, within word limit, ends with "?", no URLs/prices/banned phrases, first sentence mentions a fixture-specific detail, no proof outside the offer profile.

M3 Images:
- Paste/drag/upload, resize, liteImage.
- Test: a 12 MB screenshot works, 4 images work, payload under 4 MB.

M4 Reply Coach, pipeline, Do Not Contact, due-today list.
- Test: the reply "don't message me again" → opt_out → Do Not Contact → generation blocked.

M5 Stats, Rule of 100, learning loop.
- Test: winners appear and are sent with the next request.

M6 Quota fallback chain, Groq lite mode, Max critic pass, mobile polish, README "Daily routine".
- Test: a simulated 429 falls back correctly and the badge shows the right provider; Groq requests stay under 7K tokens.

Start now with STEP 0, then M0.
