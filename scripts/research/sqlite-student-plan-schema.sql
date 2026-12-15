-- Synthetic research only. Never apply to either product's real database.
CREATE TABLE successor_actor(
 user_id TEXT PRIMARY KEY NOT NULL, term_id TEXT NOT NULL,
 session_version INTEGER NOT NULL CHECK(session_version BETWEEN 0 AND 2147483647),
 active INTEGER NOT NULL CHECK(active IN(0,1))
) STRICT;
CREATE TABLE successor_allowed_group(
 user_id TEXT NOT NULL REFERENCES successor_actor(user_id), term_id TEXT NOT NULL,
 group_id TEXT NOT NULL, PRIMARY KEY(user_id,term_id,group_id)
) STRICT;
CREATE TABLE successor_plan(
 user_id TEXT NOT NULL REFERENCES successor_actor(user_id), term_id TEXT NOT NULL,
 plan_id TEXT NOT NULL UNIQUE, revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 PRIMARY KEY(user_id,term_id),
 CHECK(json_extract(payload,'$.id') IS plan_id),
 CHECK(json_extract(payload,'$.userId') IS user_id),
 CHECK(json_extract(payload,'$.termId') IS term_id)
) STRICT;
CREATE TABLE successor_receipt(
 user_id TEXT NOT NULL, term_id TEXT NOT NULL, operation_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 PRIMARY KEY(user_id,term_id,operation_id),
 UNIQUE(user_id,term_id,revision),
 FOREIGN KEY(user_id,term_id) REFERENCES successor_plan(user_id,term_id)
) STRICT;
CREATE TABLE successor_audit(
 user_id TEXT NOT NULL, term_id TEXT NOT NULL, operation_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483647),
 PRIMARY KEY(user_id,term_id,revision),
 FOREIGN KEY(user_id,term_id,operation_id) REFERENCES successor_receipt(user_id,term_id,operation_id)
) STRICT;
