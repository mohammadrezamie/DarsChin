-- Synthetic transfer envelope ONLY. Not the operational relational schema.
CREATE SCHEMA darschin_snapshot_research;
CREATE TABLE darschin_snapshot_research.baseline (
  id integer PRIMARY KEY CHECK(id=1),
  source_digest text NOT NULL CHECK(source_digest ~ '^[0-9a-f]{64}$')
);
CREATE TABLE darschin_snapshot_research.collection (
  name text PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('array','object','absent')),
  row_count integer NOT NULL CHECK(row_count>=0),
  digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
  CHECK((kind='absent' AND row_count=0) OR (kind='object' AND row_count=1) OR kind='array')
);
CREATE TABLE darschin_snapshot_research.item (
  name text NOT NULL REFERENCES darschin_snapshot_research.collection(name),
  ordinal integer NOT NULL CHECK(ordinal>=0),
  payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
  PRIMARY KEY(name,ordinal)
);
REVOKE ALL ON SCHEMA darschin_snapshot_research FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA darschin_snapshot_research FROM PUBLIC;
