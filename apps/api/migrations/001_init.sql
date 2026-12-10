-- Dance Arena v2 leaderboard schema (decision D-026).
CREATE TABLE IF NOT EXISTS players (
  id          text PRIMARY KEY,
  banned      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS runs (
  id           uuid PRIMARY KEY,
  player_id    text NOT NULL,
  mode         text NOT NULL CHECK (mode IN ('random', 'daily')),
  day          text NOT NULL,
  week         text NOT NULL,
  seed         bigint NOT NULL,
  started_at   timestamptz NOT NULL,
  status       text NOT NULL CHECK (status IN ('started', 'accepted', 'held', 'rejected')),
  reason       text,
  score        integer,
  ip_hash      text NOT NULL,
  finished_at  timestamptz
);
-- One ranked daily per player per day, enforced by the database so parallel starts cannot both win.
CREATE UNIQUE INDEX IF NOT EXISTS runs_daily_idx ON runs (player_id, day) WHERE mode = 'daily';
CREATE INDEX IF NOT EXISTS runs_status_idx ON runs (status, started_at);

CREATE TABLE IF NOT EXISTS scores (
  id          bigserial PRIMARY KEY,
  run_id      uuid NOT NULL UNIQUE REFERENCES runs (id) ON DELETE CASCADE,
  player_id   text NOT NULL,
  name        text NOT NULL,
  mode        text NOT NULL,
  day         text NOT NULL,
  week        text NOT NULL,
  score       integer NOT NULL CHECK (score >= 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  hidden      boolean NOT NULL DEFAULT false,
  held        boolean NOT NULL DEFAULT false,
  reports     integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS scores_daily_idx ON scores (day, score DESC) WHERE mode = 'daily';
CREATE INDEX IF NOT EXISTS scores_week_idx ON scores (week, score DESC) WHERE mode = 'random';
CREATE INDEX IF NOT EXISTS scores_all_idx ON scores (score DESC) WHERE mode = 'random';
CREATE INDEX IF NOT EXISTS scores_player_idx ON scores (player_id);

CREATE TABLE IF NOT EXISTS reports (
  score_id     bigint NOT NULL REFERENCES scores (id) ON DELETE CASCADE,
  -- Daily-salted hash of the reporter's IP: player ids are made up by the client, so they can't count.
  reporter     text NOT NULL,
  created_at   timestamptz NOT NULL,
  PRIMARY KEY (score_id, reporter)
);

CREATE TABLE IF NOT EXISTS counters (
  key         text PRIMARY KEY,
  n           integer NOT NULL,
  expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS counters_exp_idx ON counters (expires_at);

CREATE TABLE IF NOT EXISTS errors (
  id       bigserial PRIMARY KEY,
  at       timestamptz NOT NULL,
  message  text NOT NULL,
  stack    text NOT NULL,
  url      text NOT NULL,
  ua       text NOT NULL
);
CREATE INDEX IF NOT EXISTS errors_at_idx ON errors (at);
