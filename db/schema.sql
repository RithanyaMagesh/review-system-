-- Google review QR system: our own engagement data only.
-- Google reviews themselves live in the restaurant's Google Business Profile; we never read or store them.

-- One row per step of a guest's visit. A visit = one QR scan session on one phone.
--   scan     : guest opened the QR page
--   draft    : guest asked for a review draft (can repeat if they ask for another version)
--   redirect : guest tapped "Copy & open Google"
CREATE TABLE IF NOT EXISTS qr_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id          UUID NOT NULL,
  event             TEXT NOT NULL CHECK (event IN ('scan', 'draft', 'redirect')),
  table_label       TEXT,
  optional_name     TEXT,
  ratings           JSONB NOT NULL DEFAULT '{}'::jsonb,   -- e.g. {"food":"loved","service":"improve"}
  dishes            TEXT[] NOT NULL DEFAULT '{}',
  occasion          TEXT,
  draft_source      TEXT,                                 -- ai | local | manual
  draft_char_count  INT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS qr_events_created_at_idx ON qr_events (created_at DESC);
CREATE INDEX IF NOT EXISTS qr_events_visit_idx ON qr_events (visit_id, event);
-- A page reload must not count as a second scan.
CREATE UNIQUE INDEX IF NOT EXISTS qr_events_one_scan_per_visit ON qr_events (visit_id) WHERE event = 'scan';

-- Rate limits on AI drafts: one counter per phone or hashed IP per minute/day window.
-- Rows older than two days are deleted by the app.
CREATE TABLE IF NOT EXISTS ai_rate_limits (
  key           TEXT NOT NULL,          -- e.g. ph:d:<phone id> or ip:d:<ip hash>
  window_start  TIMESTAMPTZ NOT NULL,
  count         INT NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);
CREATE INDEX IF NOT EXISTS ai_rate_limits_window_idx ON ai_rate_limits (window_start);
