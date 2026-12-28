CREATE TABLE IF NOT EXISTS yoda_rate_limits (
  key text PRIMARY KEY,
  bucket bigint NOT NULL,
  hits integer NOT NULL
);
CREATE INDEX IF NOT EXISTS yoda_rate_limits_bucket ON yoda_rate_limits(bucket);
CREATE INDEX IF NOT EXISTS yoda_events_transient_cleanup ON yoda_events(room, created) WHERE kind <> 'chat';
