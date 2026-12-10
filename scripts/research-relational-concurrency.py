"""Isolated synthetic multi-client transaction probe; never uses app configuration."""
import argparse
import concurrent.futures
import json
import math
import platform
import sqlite3
import tempfile
import threading
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

CLIENTS = (1, 4, 16, 32)
ROUNDS = 40
REPEATS = 3


def require(value, message):
    if not value:
        raise AssertionError(message)


def initialize(db, clients):
    db.execute('CREATE TABLE plans(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision >= 0))')
    db.execute('CREATE TABLE audit(event_id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL REFERENCES plans(id), revision INTEGER NOT NULL, UNIQUE(plan_id, revision))')
    for i in range(clients):
        db.execute(f'INSERT INTO plans VALUES ({i}, 0)')


@contextmanager
def environment(engine, clients):
    if engine == 'sqlite':
        with tempfile.TemporaryDirectory(prefix='darschin-concurrency-') as tmp:
            file = Path(tmp) / 'probe.sqlite'
            def connect():
                db = sqlite3.connect(file, timeout=15, isolation_level=None)
                db.execute('PRAGMA synchronous=FULL')
                db.execute('PRAGMA foreign_keys=ON')
                return db
            db = connect()
            try:
                require(db.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal', 'WAL unavailable')
                initialize(db, clients)
                yield connect, db
                require(db.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'integrity check failed')
                require(db.execute('PRAGMA foreign_key_check').fetchall() == [], 'foreign key check failed')
            finally:
                db.close()
    else:
        import psycopg
        from psycopg import sql
        def raw():
            return psycopg.connect(host='127.0.0.1', port=55432, dbname='darschin_research', user='research', password='synthetic-research-only', autocommit=True, connect_timeout=5)
        schema = sql.Identifier('race_' + uuid.uuid4().hex)
        with raw() as db:
            for name in ('fsync', 'synchronous_commit', 'full_page_writes'):
                require(db.execute(sql.SQL('SHOW {}').format(sql.Identifier(name))).fetchone()[0] == 'on', f'{name} must be on')
            db.execute(sql.SQL('CREATE SCHEMA {}').format(schema))
            def configure(connection):
                connection.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(schema))
                connection.execute("SET lock_timeout TO '15s'")
                connection.execute("SET statement_timeout TO '20s'")
                connection.execute("SET default_transaction_isolation TO 'read committed'")
                require(connection.execute('SHOW transaction_isolation').fetchone()[0] == 'read committed', 'unexpected transaction isolation')
                return connection
            def connect():
                connection = raw()
                try:
                    return configure(connection)
                except BaseException:
                    connection.close()
                    raise
            try:
                configure(db)
                initialize(db, clients)
                yield connect, db
            finally:
                db.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(schema))


def trial(engine, clients, shared):
    marker = '?' if engine == 'sqlite' else '%s'
    barrier = threading.Barrier(clients + 1, timeout=30)
    phase = threading.Barrier(clients, timeout=30)
    with environment(engine, clients) as (connect, inspector):
        def writer(index):
            db = None
            outcomes = []
            try:
                db = connect()
                def execute(statement, args=()):
                    return db.execute(statement.replace('?', marker), args)
                barrier.wait()
                plan = 0 if shared else index
                for round_id in range(ROUNDS):
                    expected = execute('SELECT revision FROM plans WHERE id=?', (plan,)).fetchone()[0]
                    phase.wait()  # All clients observe the revision before any writes.
                    event_id = round_id * clients + index
                    start = time.perf_counter_ns()
                    db.execute('BEGIN IMMEDIATE' if engine == 'sqlite' else 'BEGIN')
                    try:
                        count = execute('UPDATE plans SET revision=revision+1 WHERE id=? AND revision=?', (plan, expected)).rowcount
                        if count == 0:
                            db.execute('ROLLBACK')
                            outcome = 'conflict'
                        else:
                            require(count == 1, 'unexpected update count')
                            execute('INSERT INTO audit VALUES (?, ?, ?)', (event_id, plan, expected + 1))
                            db.execute('COMMIT')
                            outcome = 'committed'
                    except BaseException:
                        db.execute('ROLLBACK')
                        raise
                    outcomes.append((outcome, event_id, plan, expected + 1, (time.perf_counter_ns() - start) / 1e6))
                    phase.wait()  # No next-round read until all writers finish.
                return outcomes
            except BaseException:
                barrier.abort()
                phase.abort()
                raise
            finally:
                if db is not None:
                    db.close()
        with concurrent.futures.ThreadPoolExecutor(max_workers=clients) as pool:
            futures = [pool.submit(writer, i) for i in range(clients)]
            start = time.perf_counter()
            barrier.wait()
            outcomes = [item for future in futures for item in future.result()]
            elapsed = time.perf_counter() - start
        commits = [item for item in outcomes if item[0] == 'committed']
        expected_commits = ROUNDS if shared else ROUNDS * clients
        require(len(outcomes) == ROUNDS * clients, 'missing results')
        require(len(commits) == expected_commits, 'incorrect commit count')
        expected_rows = [(i, ROUNDS if not shared or i == 0 else 0) for i in range(clients)]
        require(inspector.execute('SELECT id, revision FROM plans ORDER BY id').fetchall() == expected_rows, 'lost update')
        expected_audit = sorted((item[1], item[2], item[3]) for item in commits)
        require(inspector.execute('SELECT event_id, plan_id, revision FROM audit ORDER BY event_id').fetchall() == expected_audit, 'audit mismatch')
        for i, revision in expected_rows:
            require(sorted(item[3] for item in commits if item[2] == i) == list(range(1, revision + 1)), 'audit revision gap')
        latencies = sorted(item[4] for item in outcomes)
        def percentile(p):
            return round(latencies[math.ceil(p * len(latencies)) - 1], 3)
        return {'engine': engine, 'clients': clients, 'mode': 'shared' if shared else 'independent', 'attempts': len(outcomes), 'committed': len(commits), 'conflicts': len(outcomes) - len(commits), 'elapsed_s': round(elapsed, 3), 'attempts_per_s': round(len(outcomes) / elapsed, 1), 'p50_ms': percentile(.50), 'p95_ms': percentile(.95), 'p99_ms': percentile(.99), 'verified': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--postgres', action='store_true')
    args = parser.parse_args()
    engines = ['sqlite', 'postgres'] if args.postgres else ['sqlite']
    print(json.dumps({'python': platform.python_version(), 'platform': platform.platform(), 'sqlite': sqlite3.sqlite_version, 'rounds': ROUNDS, 'repeats': REPEATS}), flush=True)
    for repeat in range(REPEATS):
        for clients in CLIENTS:
            for shared in (False, True):
                for engine in engines if repeat % 2 == 0 else reversed(engines):
                    print(json.dumps({'repeat': repeat + 1, **trial(engine, clients, shared)}), flush=True)


if __name__ == '__main__':
    main()
