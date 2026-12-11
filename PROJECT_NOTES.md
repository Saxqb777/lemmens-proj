# CardDex: project notes

Running notes so any future chat can pick up where we left off.

## What it is
- Phone-first web app (installable PWA) for collecting business cards.
- Scan a card → AI reads it → filed by industry (new ones auto-created) → shown as a collectible.
- Share by QR or link. Works for people without the app. Send, Receive, or optional Swap.
- One tap saves a contact to the phone (vCard).
- Tiers (set from job title): Standard → Matte → Embossed → Gold Foil.
- Light / dark / System theme. Google login. "Make your card" for people with no paper card.

## Stack
- Next.js 16 (App Router, cacheComponents on), React 19, Tailwind v4, TypeScript.
- Auth.js v5 (Google, JWT sessions) in `src/auth.ts`.
- Neon Postgres + Drizzle (`src/lib/db`). Migration SQL in `drizzle/`.
- Vercel Blob for scan photos (`BLOB_READ_WRITE_TOKEN`; optional).
- Claude API for card reading (`src/lib/ai.ts`), model `claude-opus-5-5`, refusal fallback on.
- `motion` for animations, `qrcode` for QR codes.

## Env vars (never commit values)
- `DATABASE_URL`, `ANTHROPIC_API_KEY`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `BLOB_READ_WRITE_TOKEN`.
- Google OAuth redirect URI: `https://<domain>/api/auth/callback/google`.

## Map of the code
- Pages: `/` landing, `/binder`, `/scan`, `/card/[id]`, `/share`, `/me`, `/settings`, `/c/[code]` (public link page).
- APIs: `src/app/api/*` (scan, cards, shares, inbox, me, s/[code]/{vcard,collect,reply}).
- Data logic: `src/lib/data.ts`. Tier rules: `src/lib/tiers.ts`. Industries: `src/lib/industries.ts`.
- Swap animation: `src/components/InboxWatcher.tsx` polls `/api/inbox` every 5s.
- Design preview canvas (claude.ai artifact): https://claude.ai/artifact/Wktf6kgMmQRpyQa83xPsoP

## Next 16 gotchas hit so far
- Anything reading auth/db goes in `<Suspense>`; call `await connection()` before `auth()`.
- Client hooks like `usePathname()` in a layout also need `<Suspense>`.
- Run `npx next typegen` before `tsc` so `PageProps<"/route">` types exist.

## Known limits (v1)
- Public "send your card back" form has no rate limit.
- Scan photos are public by unguessable URL.
- Deferred: achievements, map, Apple Wallet, NFC.

## Status log
- Old "Keyline" project removed (still in git history / main).
- v1 code written; build, lint and typecheck pass.
- Live: https://carddex-ruddy.vercel.app (Vercel project "carddex", team saxqb777s-projects).
- Neon project "carddex" (id gentle-firefly-48589991), tables created from `drizzle/0000_init.sql`.
- Vercel Blob store "carddex-scans". All env vars set on Vercel.
- Google OAuth client made (project "My First Project"), in Testing mode: only listed test users can sign in.
- Vercel's production branch is NOT this branch. Deploy to production by redeploying from this branch (target production).
- Next: add a /privacy page, fill Google "Branding" page, then "Publish app" so anyone can sign in.

## User preferences
- Keep replies simple, bullets. Explain in depth only when asked.
- Always get a full final confirmation before making changes or creating anything.
