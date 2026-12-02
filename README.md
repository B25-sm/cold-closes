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
| `GROQ_API_KEY` | Optional backup, free key from console.groq.com |
| `AI_PROVIDER`, `FALLBACK_PROVIDER` | `gemini` / `groq` |
| `MODEL_FAST`, `MODEL_GEMINI_LITE`, `MODEL_GROQ` | Model IDs (verified against provider docs in M2/M6) |

Keys are read only in server route handlers. Nothing is prefixed `NEXT_PUBLIC_`.

## Deploy to Vercel (free Hobby plan)

1. Push this folder to a GitHub repo (`.env.local` is git-ignored).
2. vercel.com → Add New → Project → import the repo. Framework preset: Next.js.
3. Settings → Environment Variables: add every var above for Production.
4. Deploy. Open the URL and log in with `APP_PASSWORD`.

Vercel limits to remember: request body max 4.5 MB (the app keeps uploads under 4 MB); AI routes set `maxDuration = 120`.

## Notes

- Next.js 16 renamed `middleware.ts` to `proxy.ts`. Auth lives in `src/proxy.ts`.
- Data lives in your browser's localStorage. Use export/import on the Pipeline page to back it up or move devices.

## Daily routine

Added in M6.
