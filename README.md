# Google review QR system

A QR flow that helps restaurant guests write and post a Google review, and a small team dashboard that shows how the QR codes are being used. Next.js App Router on Vercel with serverless Postgres. It does not connect to Google's APIs: the restaurant reads and answers its real reviews in Google Business Profile.

## Guest flow (`/r/main?table=4`)
Every guest gets the same page. There is no star rating and no branching on sentiment.
1. The guest taps how each part of the visit felt (*Loved it / It was okay / Could be better*), plus dishes, occasion and an optional note.
2. **Write my review** asks `POST /api/review-draft`, which uses Gemini (REST) if `GEMINI_API_KEY` is set and otherwise a built-in writer. The guest edits the draft.
3. **Copy & open Google** copies the text and opens `https://search.google.com/local/writereview?placeid=…`. The guest picks stars, pastes and posts with their own account.

Each visit logs three events to `qr_events`: `scan` (page opened, counted once per visit), `draft`, and `redirect`.

## Dashboard (`/dashboard`)
A single team password. The dashboard shows:
- QR scans, guests who used the AI draft, and guests **sent to Google**, for the last 7, 30 or 90 days
- Scans per day, and results per table
- What guests tapped (topic trends), dishes mentioned and occasions
- Recent guests sent to Google
- A **Manage Google Reviews** button that opens Google Business Profile

"Sent to Google" means the guest tapped the button. The app can't see whether they pressed Post, so the dashboard never calls these reviews.

## Setup
1. `npm install`
2. Create a Neon or Supabase database, set `DATABASE_URL` (pooled URL), then run `npm run db:migrate`.
3. Copy `.env.example` to `.env.local` and set `GOOGLE_PLACE_ID`, `DASHBOARD_PASSWORD` and `SESSION_SECRET` (`openssl rand -base64 32`).
4. Run `npm run dev`, then open `/r/main?table=1` and `/dashboard/login`.
5. Print one QR code per table, pointing to `https://<domain>/r/main?table=<n>`.

## Scripts
`npm test` · `npm run typecheck` · `npm run build`
