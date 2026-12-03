# Cold Closer

Private web app that writes cold outreach using Hormozi's and Saad Khaja's methods. You send every message yourself. No scraping, no bulk sending, no auto-dialing. See [SPEC.md](SPEC.md).

## Setup

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev                  # http://localhost:3000
```

`npm run dev` / `npm run build` first run `scripts/build-knowledge.mjs`, which turns `/knowledge/*.md` into `src/lib/knowledge.generated.ts`. Edit the markdown, not the generated file.

## Environment variables

| Var | Purpose |
|---|---|
| `APP_PASSWORD` | The single login password |
| `SESSION_SECRET` | 32+ random chars; signs the session cookie (`openssl rand -hex 32`) |
| `GEMINI_API_KEY` | Free key from Google AI Studio |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (private store) token; saves your offer and prospects on the server so every browser sees them |
| `NEXT_PUBLIC_AUTH_DISABLED` | `true` = no login (single-user mode) |
| `GROQ_API_KEY` | Optional backup, free key from console.groq.com |
| `AI_PROVIDER`, `FALLBACK_PROVIDER` | `gemini` / `groq` |
| `MODEL_FAST`, `MODEL_GEMINI_LITE`, `MODEL_GROQ` | Model IDs, verified against the provider docs. If `gemini-3.8-flash` keeps returning 503 (high demand), set `MODEL_FAST=gemini-3.6-flash` |

Keys are read only in server route handlers. Nothing is prefixed `NEXT_PUBLIC_`.

## Deploy to Vercel (free Hobby plan)

1. Push this folder to a GitHub repo (`.env.local` is git-ignored).
2. vercel.com → Add New → Project → import the repo. Framework preset: Next.js.
3. Settings → Environment Variables: add every var above for Production.
4. Deploy. Open the URL and log in with `APP_PASSWORD`.

Vercel limits to remember: request body max 4.5 MB (the app keeps uploads under 4 MB); AI routes set `maxDuration = 120`.

## Notes

- Next.js 16 renamed `middleware.ts` to `proxy.ts`. Auth lives in `src/proxy.ts`.
- Data is saved to a private Vercel Blob file (one JSON document) and mirrored in localStorage. The header shows Saved / Saving / Offline. Edits made offline are kept and sent when you reconnect; devices are merged by prospect id (the busier copy wins, Do Not Contact always wins, deletes stick).
- Production and local dev use different blob files. Sync caps at about 4.2 MB (Vercel body limit); the header says 'Too big to sync' if you hit it, so export and clean up.
- With the login off, anyone who has the URL can read and overwrite the saved data. Turn auth back on (remove `NEXT_PUBLIC_AUTH_DISABLED`, set `APP_PASSWORD`) if you share the link.
- Export/import on the Pipeline page still works as a manual backup.

## Daily routine

Target: the Rule of 100. 100 outreach attempts a day, 100 days in a row, then study what worked and repeat it. About 90 minutes with this app once you're warmed up.

1. **Morning, 10 min: Pipeline → "Due today".** Send every follow-up that's due (copy → send → *Mark as sent*). Follow-ups that add new value get replies; skip none. Reactivations (3–6 months later) show up here too.
2. **Build the list, 20 min.** Find 20–30 businesses that match your ICP on Instagram, Google Maps or LinkedIn. Public info only, only contacts the business itself published. Open each profile and screenshot it (or copy the bio and captions).
3. **Generate, 30 min: New tab.** Paste/drag up to 4 screenshots, choose the channel, hit *Generate* (use *Max* only for your best-fit prospects, it costs 2 credits). Read the snapshot: fit score under 4 or red flags? Skip it.
4. **Send, 30 min, by hand.** Pick the opener that fits, tweak anything that doesn't sound like you, copy it, send it yourself, then press *Mark as sent*. Default ladder: DM where you found them → "want me to WhatsApp you the [free value]?" → deliver it → two-slot call ask → CLOSER call. Cold WhatsApp first touch can get your number reported, so prefer the permission bridge.
5. **Replies, as they come.** Open the prospect, paste their reply (or a screenshot) into *Reply coach*, send one of the two replies. On the message you sent, tap *Got reply* or *Booked call*: that's how the app learns what works for you (the best 5 are sent with your next generations).
6. **Opt-outs.** "Stop", "don't message me again" or an angry reply marks the prospect **Do Not Contact** automatically. Send the polite exit line (or nothing) and move on. Never generate or send to them again.
7. **Evening, 5 min: Stats.** Check today's count against your target and your streak. Look at which opener labels and channels get replies, and do more of those.
8. **Weekly: Pipeline → Export JSON.** Your data lives only in this browser; a backup takes five seconds.

Calls: you place them yourself, a few a day. In India, TRAI limits telemarketing from regular 10-digit numbers, so keep calls personal and low-volume and stop the moment someone asks. Use the call script on the prospect page (tonality cue on every line), and track dials → connects → meetings → shows → closes.

## Call tab: live assist and practice

- **Live assist** (`/call`, or "Start a live call with this prospect" on a prospect page): put the call on speaker, tap *Dictate* (browser speech recognition, nothing is recorded) or type what they just said, and get your next line in about 2 seconds: max 2 sentences, one closing question, a tonality cue, a backup line, what they mean, a "watch out", the objection type and method step, and a hot/warm/nurture tag. Tap *I said this* so it tracks the conversation. "Stop calling me" forces a polite goodbye and marks the prospect Do Not Contact.
- **Practice**: the AI plays a prospect (friendly / busy / skeptical / tough, optionally modelled on a real prospect from your pipeline). You open the call, it answers in character with a private coach hint after each turn, and *End & score* grades you on opening, discovery, objection handling, tonality and booking the next step, with your own lines rewritten better.
- Live turns try the light Gemini model first (fast), then Groq, then the main model.

## Testing

```bash
npm test                          # 35 unit tests: schemas/doctrine checks, pipeline, learning loop, fallback chain, Groq limits (all mocked, no quota used)
npm run eval -- --limit 2         # live Gemini on 2 of the 5 fixtures; results cached in .eval-cache/ (add --fresh to re-run)
npm run eval                      # all 5 fixtures
node --env-file=.env.local --experimental-strip-types --no-warnings scripts/tokens.ts   # Groq lite token estimate
```

The eval checks every opener: valid schema, word limit for the channel, ends with "?", no URLs/prices/banned phrases, the first sentence mentions a fixture-specific detail, and no numbers or proof outside the offer profile.

Optional env vars (all have defaults): `GEMINI_THINKING` (MINIMAL/LOW/MEDIUM/HIGH, default LOW), `GEMINI_TIMEOUT_MS` (default 70000), `AI_SIMULATE_429` (comma-separated model names to pretend are rate-limited, for testing the fallback chain).
