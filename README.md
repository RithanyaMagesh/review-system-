# Google review QR system

QR code flow that helps restaurant guests write and post a Google review, plus a **read-only** team dashboard for incoming reviews and QR engagement. Next.js App Router on Vercel, serverless Postgres, raw `fetch` to Google (no Google SDKs).

## How it works

**Guest flow (`/r/main?table=4`).** Every guest gets the same page. There is no star rating and no branching on sentiment.
1. Tap how each part of the visit felt (Food, Service, Ambience, Value, Cleanliness, Speed: *Loved it / It was okay / Could be better*), add dishes, occasion and an optional note.
2. **Write my review** calls `POST /api/review-draft`. That uses Gemini (`GEMINI_API_KEY`, REST) to write a short first-person review from only those facts. Without a key, or if Gemini fails, a local composer builds a varied draft. Negatives stay negative.
3. The guest edits it, then taps **Copy & open Google reviews**. That copies the text (with an iOS fallback), logs a `qr_events` row with `fetch(..., { keepalive: true })`, and opens `https://search.google.com/local/writereview?placeid=…`. The guest picks stars, pastes and taps Post. Google has no API to post customer reviews.

**Review sync (`/api/cron/sync-reviews`, every 20 min).** Reads `accounts/{a}/locations/{l}/reviews?orderBy=updateTime desc` and stops at the first unchanged review. It upserts new or edited reviews and links each new one to a QR scan from the previous 30 minutes, preferring a matching first name. It retries 429/5xx with backoff and marks the connection `DISCONNECTED` when Google rejects the refresh token.

**Dashboard (`/dashboard/reviews`).** Password login with two roles: staff, and manager (who can also connect Google). It shows KPIs (average rating, totals, week/month, QR → Google redirects), a filterable review feed with probable-table badges, redirects per table, and a reconnect banner. It has no reply, edit or delete actions.

## Setup

1. `npm install`
2. Create a Neon or Supabase database, set `DATABASE_URL` (pooled URL), then `npm run db:migrate`.
3. Copy `.env.example` to `.env.local` and fill it in. Generate `TOKEN_ENC_KEY` with `openssl rand -base64 32`.
4. `npm run dev`, then open `/r/main?table=1` and `/dashboard/login`.

While waiting for Google's Basic API Access approval, keep `GOOGLE_USE_FIXTURES=true` and set `GOOGLE_PLACE_ID`. The sync then reads `fixtures/*.json`.

### Going live with Google
1. In Google Cloud, enable the Business Profile APIs (Account Management, Business Information, and My Business v4 reviews), then request Basic API Access.
2. Create a Web OAuth client with redirect URI `https://<domain>/api/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
3. Set `GOOGLE_USE_FIXTURES=false`. The manager signs in and clicks **Connect Google** (`/api/auth/google/start`). The first cron run backfills.
4. Print one QR per table pointing to `https://<domain>/r/main?table=<n>`.

### Environment
See `.env.example`. Optional: `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `RESTAURANT_NAME`, `GOOGLE_LOCATION_ID` (if the account has several locations), `TZ_DISPLAY` (default `Asia/Kolkata`).

## Scripts
`npm test` (Vitest: sync logic, backoff, crypto, sessions, drafts, guardrails) · `npm run typecheck` · `npm run build`

## Guardrails
- Same path for every guest; no review gating.
- Drafts are built only from the guest's own choices, vary every time, and are edited and posted by the guest.
- Read-only Google access via OAuth. No scraping and no Google SDKs (enforced by `tests/guardrails.test.ts`).
