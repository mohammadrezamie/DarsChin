"""Synthetic, standalone SQLite/PostgreSQL plan+audit comparison (no app DB)."""
import argparse
import json
import platform
import sqlite3
import statistics
import tempfile
import time
import uuid
from pathlib import Path

SIZES = (100, 1000, 10000)
WARMUP = 5
SAMPLES = 40
PAYLOAD = 'x' * 256


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def measure(conn, engine, size):
    marker = '?' if engine == 'sqlite' else '%s'
    def sql(statement, args=()):
        return conn.execute(statement.replace('?', marker), args)
    conn.execute('CREATE TABLE plans(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision >= 0), payload TEXT NOT NULL)')
    conn.execute('CREATE TABLE audit(id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL REFERENCES plans(id), revision INTEGER NOT NULL, UNIQUE(plan_id, revision))')
    conn.execute('BEGIN')
    try:
        cursor = conn.cursor()
        cursor.executemany(f'INSERT INTO plans VALUES ({marker}, 0, {marker})', ((i, PAYLOAD) for i in range(size)))
        cursor.close()
        conn.execute('COMMIT')
    except BaseException:
        conn.execute('ROLLBACK')
        raise
    expected = [0] * size
    audits = []
    samples = []

    def write(plan, revision, event):
        conn.execute('BEGIN IMMEDIATE' if engine == 'sqlite' else 'BEGIN')
        try:
            changed = sql('UPDATE plans SET revision=revision+1 WHERE id=? AND revision=?', (plan, revision)).rowcount
            if changed == 0:
                conn.execute('ROLLBACK')
                return False
            require(changed == 1, 'unexpected updated row count')
            sql('INSERT INTO audit VALUES (?, ?, ?)', (event, plan, revision + 1))
            conn.execute('COMMIT')
            return True
        except BaseException:
            conn.execute('ROLLBACK')
            raise

    for i in range(WARMUP + SAMPLES):
        plan = (i * 17) % size
        start = time.perf_counter_ns()
        require(write(plan, expected[plan], i), 'expected commit')
        elapsed = (time.perf_counter_ns() - start) / 1e6
        expected[plan] += 1
        audits.append((i, plan, expected[plan]))
        if i >= WARMUP:
            samples.append(elapsed)
    require(not write(0, 0, 999), 'stale revision accepted')
    # Duplicate audit id must roll back a successful plan update.
    try:
        write(0, expected[0], 0)
    except Exception as exc:
        if engine == 'sqlite':
            require(isinstance(exc, sqlite3.IntegrityError), 'unexpected SQLite error')
        else:
            require(getattr(exc, 'sqlstate', None) == '23505', 'unexpected PostgreSQL error')
    else:
        raise AssertionError('duplicate audit accepted')
    require(conn.execute('SELECT id, revision, payload FROM plans ORDER BY id').fetchall() == [(i, rev, PAYLOAD) for i, rev in enumerate(expected)], 'plan mismatch')
    require(conn.execute('SELECT id, plan_id, revision FROM audit ORDER BY id').fetchall() == audits, 'audit mismatch')
    ordered = sorted(samples)
    return {'size': size, 'samples': len(samples), 'p50_ms': round(statistics.median(samples), 3), 'p95_ms': round(ordered[37], 3), 'p99_ms': round(ordered[39], 3), 'verified': True}


def sqlite_trial(size):
    with tempfile.TemporaryDirectory(prefix='darschin-compare-') as tmp:
        conn = sqlite3.connect(Path(tmp) / 'probe.sqlite', isolation_level=None)
        try:
            require(conn.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal', 'WAL unavailable')
            conn.execute('PRAGMA synchronous=FULL')
            conn.execute('PRAGMA foreign_keys=ON')
            require(conn.execute('PRAGMA synchronous').fetchone()[0] == 2, 'FULL unavailable')
            result = measure(conn, 'sqlite', size)
            require(conn.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'integrity check failed')
            return result
        finally:
            conn.close()


def postgres_trial(size):
    import psycopg
    from psycopg import sql
    # Fixed endpoint for the disposable CI service; no application DSN or secrets.
    with psycopg.connect(host='127.0.0.1', port=55432, dbname='darschin_research', user='research', password='synthetic-research-only', autocommit=True, connect_timeout=5) as conn:
        for name in ('fsync', 'synchronous_commit', 'full_page_writes'):
            require(conn.execute(sql.SQL('SHOW {}').format(sql.Identifier(name))).fetchone()[0] == 'on', f'{name} must be on')
        schema = sql.Identifier('probe_' + uuid.uuid4().hex)
        conn.execute(sql.SQL('CREATE SCHEMA {}').format(schema))
        try:
            conn.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(schema))
            result = measure(conn, 'postgres', size)
            result['server_version'] = conn.info.server_version
            return result
        finally:
            conn.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(schema))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--postgres', action='store_true', help='also test the disposable localhost CI service')
    args = parser.parse_args()
    results = {'python': platform.python_version(), 'platform': platform.platform(), 'sqlite_version': sqlite3.sqlite_version, 'warmup': WARMUP, 'samples_per_size': SAMPLES, 'sqlite': [sqlite_trial(size) for size in SIZES]}
    if args.postgres:
        results['postgres'] = [postgres_trial(size) for size in SIZES]
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    main()
