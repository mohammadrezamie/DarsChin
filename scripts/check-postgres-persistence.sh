#!/usr/bin/env bash
# Execute ONLY inside the disposable PostgreSQL service container in the probe workflow.
set -Eeuo pipefail
[[ "${POSTGRES_DB:-}" == darschin_probe && "${POSTGRES_USER:-}" == darschin_probe ]]
unset PGHOST PGHOSTADDR PGPORT PGSERVICE PGSERVICEFILE PGDATABASE PGUSER
export PGCONNECT_TIMEOUT=5
sql() { psql -X -w -v ON_ERROR_STOP=1 -At -U darschin_probe -d darschin_probe "$@"; }
[[ "$(sql -c 'SELECT current_database()')" == darschin_probe ]]
sql <<'SQL'
CREATE TABLE probe_plan (id integer PRIMARY KEY, revision integer NOT NULL CHECK (revision >= 0));
INSERT INTO probe_plan VALUES (1,0),(2,0);
CREATE TABLE probe_audit (operation text PRIMARY KEY, revision integer NOT NULL UNIQUE);
CREATE FUNCTION probe_apply(expected integer, operation_id text, inject_failure boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE changed integer;
BEGIN
  UPDATE probe_plan SET revision=revision+1 WHERE id=1 AND revision=expected;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed=0 THEN RETURN false; END IF;
  IF inject_failure THEN RAISE EXCEPTION 'synthetic rollback'; END IF;
  INSERT INTO probe_audit VALUES (operation_id,expected+1);
  RETURN true;
END;
$$;
SQL

# The first attempt of every writer uses the same baseline revision.
worker() {
  local w="$1" i expected result attempt accepted stale=0
  for ((i=0;i<25;i++)); do
    accepted=0
    for ((attempt=0;attempt<200;attempt++)); do
      if ((i==0 && attempt==0)); then expected=0
      else expected="$(sql -c 'SELECT revision FROM probe_plan WHERE id=1')"; fi
      result="$(sql -c "SELECT probe_apply($expected,'$w:$i')")"
      case "$result" in
        t) accepted=1; break;;
        f) stale=$((stale+1));;
        *) echo "Unexpected transaction result" >&2; return 1;;
      esac
    done
    [[ "$accepted" == 1 ]] || return 1
  done
  printf '%s\n' "$stale" > "$scratch/worker-$w"
}
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
pids=()
start="$(date +%s%N)"
for w in 0 1 2 3; do worker "$w" & pids+=("$!"); done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
[[ "$failed" == 0 ]]
elapsed=$((($(date +%s%N)-start)/1000000))
stale=0
for w in 0 1 2 3; do stale=$((stale+$(cat "$scratch/worker-$w"))); done
[[ "$stale" -ge 3 ]]
[[ "$(sql -c 'SELECT revision FROM probe_plan WHERE id=1')" == 100 ]]
[[ "$(sql -c 'SELECT revision FROM probe_plan WHERE id=2')" == 0 ]]
[[ "$(sql -c 'SELECT count(*) FROM probe_audit')" == 100 ]]
[[ "$(sql -c 'SELECT count(*) FROM generate_series(1,100) r LEFT JOIN probe_audit a ON a.revision=r WHERE a.revision IS NULL')" == 0 ]]
[[ "$(sql -c "SELECT count(*) FROM generate_series(0,3) w CROSS JOIN generate_series(0,24) i LEFT JOIN probe_audit a ON a.operation=w::text||':'||i::text WHERE a.operation IS NULL")" == 0 ]]
# A failed update must not leak a new revision or audit row.
if sql -c "SELECT probe_apply(100,'rollback',true)" >"$scratch/rollback.log" 2>&1; then
  echo 'Expected injected failure' >&2; exit 1
fi
grep -Fq 'synthetic rollback' "$scratch/rollback.log"
[[ "$(sql -c 'SELECT revision FROM probe_plan WHERE id=1')" == 100 ]]
[[ "$(sql -c 'SELECT count(*) FROM probe_audit')" == 100 ]]
[[ "$(sql -c "SELECT probe_apply(100,'retry')")" == t ]]
# Uniqueness violation after UPDATE must also roll back.
if sql -c "SELECT probe_apply(101,'retry')" >"$scratch/duplicate.log" 2>&1; then
  echo 'Expected uniqueness violation' >&2; exit 1
fi
grep -Fq 'duplicate key value violates unique constraint' "$scratch/duplicate.log"
[[ "$(sql -c 'SELECT revision FROM probe_plan WHERE id=1')" == 101 ]]
[[ "$(sql -c 'SELECT count(*) FROM probe_audit')" == 101 ]]
printf 'PASS: four concurrent workers; 100/100 unique operations; %s stale attempts; elapsed %s ms (includes psql startups)\n' "$stale" "$elapsed"
printf 'PASS: injected failure and duplicate operation roll back; one successful retry; unrelated record unchanged\n'
sql -c 'SHOW server_version'
