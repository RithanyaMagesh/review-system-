-- Google review QR system: minimal schema (Postgres 13+; gen_random_uuid is built in)

-- 1. Single-branch Google OAuth credentials (refresh token encrypted at rest)
CREATE TABLE IF NOT EXISTS google_connection (
  id                TEXT PRIMARY KEY DEFAULT 'primary_branch',
  account_id        TEXT NOT NULL,
  location_id       TEXT NOT NULL,
  place_id          TEXT NOT NULL,
  refresh_token_enc TEXT NOT NULL,
  access_token      TEXT,
  token_expires_at  TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISCONNECTED')),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Customer QR funnel telemetry (logged before redirecting to Google)
CREATE TABLE IF NOT EXISTS qr_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_label       TEXT,
  optional_name     TEXT,
  selected_tags     TEXT[] NOT NULL DEFAULT '{}',
  draft_char_count  INT NOT NULL DEFAULT 0,
  draft_source      TEXT NOT NULL DEFAULT 'manual',          -- ai | local | manual
  status            TEXT NOT NULL DEFAULT 'REDIRECTED',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS qr_events_created_at_idx ON qr_events (created_at DESC);

-- 3. Authoritative live reviews synced from the Google Business Profile API
CREATE TABLE IF NOT EXISTS google_reviews (
  review_id         TEXT PRIMARY KEY,
  reviewer_name     TEXT NOT NULL,
  reviewer_photo    TEXT,
  star_rating       INT NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
  comment           TEXT,
  has_owner_reply   BOOLEAN NOT NULL DEFAULT FALSE,
  google_create_at  TIMESTAMPTZ NOT NULL,
  google_update_at  TIMESTAMPTZ NOT NULL,
  matched_qr_id     UUID REFERENCES qr_events(id) ON DELETE SET NULL,
  synced_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS google_reviews_create_at_idx ON google_reviews (google_create_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS google_reviews_matched_qr_uidx ON google_reviews (matched_qr_id) WHERE matched_qr_id IS NOT NULL;

-- Upgrade path for databases created before draft_source existed
ALTER TABLE qr_events ADD COLUMN IF NOT EXISTS draft_source TEXT NOT NULL DEFAULT 'manual';
