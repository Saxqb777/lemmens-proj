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
- `DATABASE_URL`, `ANTHROPIC_API_KEY`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `BLOB_READ_WRITE_TOKEN`, `IMAGE_KEY` (encrypts private photos; changing it makes old private photos unreadable).
- Google OAuth redirect URI: `https://<domain>/api/auth/callback/google`.

## Map of the code
- Pages: `/` landing, `/binder`, `/scan` (`?mine=1` for your own cards), `/card/[id]`, `/wallet` (My cards), `/me` (make a card), `/settings` (theme + PIN), `/c/[code]` (public link page). `/share` redirects to `/wallet`.
- APIs: `src/app/api/*` (scan, cards, cards/[id]/{images,corners,primary}, img/[id]/[which], shares, shares/[code], pin, inbox, me, s/[code]/{vcard,collect,reply}).
- v2 helpers: `src/lib/kinds.ts` (card kinds, expiry, masking), `storage.ts` (encrypted blobs), `pin.ts`, `warp.ts` (cut-out), `upload.ts`.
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

## v2 (built 2026-12-11)
- My cards: Business / ID / Membership / Other, AI sorts them. One main business card. Expiry banner.
- Personal cards: share only with a PIN (4-6 digits), links expire 1h/24h/7d, can be cancelled, view only. Photos encrypted. 5 wrong tries = 15 min lock. Forgot PIN = sign in again.
- Card cut-out: AI gives 4 corners, phone flattens the card, user can drag corners. "Fix the crop" on old cards.
- Effects: landing deal + float, binder deal/reshuffle/morph, tilt + glare, scan sweep + lift-out, arrival trail + shine. Respects reduced motion.
- DB migration `drizzle/0001_wallet.sql` already applied to Neon.

## Status log
- Old "Keyline" project removed (still in git history / main).
- v1 code written; build, lint and typecheck pass.
- Live: https://carddex-ruddy.vercel.app (Vercel project "carddex", team saxqb777s-projects).
- Neon project "carddex" (id gentle-firefly-48589991), tables created from `drizzle/0000_init.sql`.
- Vercel Blob store "carddex-scans". All env vars set on Vercel.
- Google OAuth client made (project "My First Project"), in Testing mode: only listed test users can sign in.
- Vercel's production branch is NOT this branch. Deploy to production by redeploying from this branch (target production).
- v2 deployed (see v2 section).
- /privacy page live (contact: owner's Gmail, approved). Deleting a card now also deletes its photos (unless a saved copy still uses them).
- Google app published (In production); login works for other accounts.
- v3 built (pushed, NOT deployed yet; waiting for user OK on screenshots/video):
  - 3 styles in Settings: Collector (default, trading-card), Premium (dark glass), Bright (pastel). `src/components/Look.tsx`, CSS vars in globals.css use light-dark().
  - Crop: AI corners snapped to real edges (`src/lib/edges.ts`), cut from a 2000px photo (sharper). Also used by "Fix the crop".
  - Scan reveal per style (`src/components/Reveal.tsx`): pack opening / spotlight / bounce. Bigger lift-out.
  - Binder: sleeves, deal-in fixed (was off on load), bold headers, empty-state ghost cards, colour glow on card page.
  - Reduce Motion: no longer kills all CSS animation; only page slides are calmed. Motion still skips big moves.

## User preferences
- Keep replies simple, bullets. Explain in depth only when asked.
- Always get a full final confirmation before making changes or creating anything.
