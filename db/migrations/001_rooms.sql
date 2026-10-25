CREATE TABLE IF NOT EXISTS yoda_rooms (
  id uuid PRIMARY KEY,
  created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS yoda_members (
  id uuid PRIMARY KEY,
  room uuid NOT NULL REFERENCES yoda_rooms(id) ON DELETE CASCADE,
  name varchar(28) NOT NULL,
  token uuid NOT NULL,
  seen bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS yoda_members_room_seen ON yoda_members(room, seen);
CREATE TABLE IF NOT EXISTS yoda_events (
  id bigserial PRIMARY KEY,
  room uuid NOT NULL REFERENCES yoda_rooms(id) ON DELETE CASCADE,
  sender uuid NOT NULL,
  sender_name varchar(28) NOT NULL,
  target uuid,
  kind text NOT NULL CHECK (kind IN ('chat','signal','state')),
  body text NOT NULL,
  created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS yoda_events_room_id ON yoda_events(room, id);
