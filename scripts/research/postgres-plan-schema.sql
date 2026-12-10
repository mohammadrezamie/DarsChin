-- Isolated integration fixture only; never execute on a deployed database.
CREATE SCHEMA darschin_plan_research;
CREATE TABLE darschin_plan_research.actor (
  user_id text PRIMARY KEY, term_id text NOT NULL,
  session_version integer NOT NULL CHECK (session_version >= 0), active boolean NOT NULL
);
CREATE TABLE darschin_plan_research.allowed_group (
  user_id text NOT NULL REFERENCES darschin_plan_research.actor(user_id),
  term_id text NOT NULL, group_id text NOT NULL, PRIMARY KEY (user_id, term_id, group_id)
);
CREATE TABLE darschin_plan_research.plan (
  user_id text NOT NULL REFERENCES darschin_plan_research.actor(user_id),
  term_id text NOT NULL, plan_id text NOT NULL UNIQUE,
  revision integer NOT NULL CHECK (revision > 0), payload jsonb NOT NULL,
  PRIMARY KEY (user_id, term_id),
  CHECK (jsonb_typeof(payload) = 'object'
    AND payload ? 'id' AND payload ? 'userId' AND payload ? 'termId'
    AND (payload->>'id' = plan_id) IS TRUE
    AND (payload->>'userId' = user_id) IS TRUE
    AND (payload->>'termId' = term_id) IS TRUE)
);
CREATE TABLE darschin_plan_research.receipt (
  user_id text NOT NULL, term_id text NOT NULL, operation_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (user_id, term_id, operation_id),
  UNIQUE (user_id, term_id, revision),
  UNIQUE (user_id, term_id, operation_id, revision),
  FOREIGN KEY (user_id, term_id) REFERENCES darschin_plan_research.plan(user_id, term_id)
);
CREATE TABLE darschin_plan_research.audit (
  user_id text NOT NULL, term_id text NOT NULL, operation_id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  PRIMARY KEY (user_id, term_id, revision),
  FOREIGN KEY (user_id, term_id, operation_id, revision)
    REFERENCES darschin_plan_research.receipt(user_id, term_id, operation_id, revision)
);
