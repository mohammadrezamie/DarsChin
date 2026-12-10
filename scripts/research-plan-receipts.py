"""Research-only durable plan/receipt/audit contract, with synthetic fixtures.

The scope and payload must already be authorized and validated by the caller.
Not an application adapter, migration tool, or production schema.
"""
import json
import sqlite3
import tempfile
import uuid
from contextlib import contextmanager
from pathlib import Path
import argparse

SCHEMA = (
    "CREATE TABLE plan_scope(user_id TEXT NOT NULL, term_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision >= 0), payload TEXT, PRIMARY KEY(user_id, term_id))",
    "CREATE TABLE receipt(user_id TEXT NOT NULL, term_id TEXT NOT NULL, operation_id TEXT NOT NULL, expected_revision INTEGER NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), payload TEXT NOT NULL, PRIMARY KEY(user_id, term_id, operation_id), UNIQUE(user_id, term_id, revision), FOREIGN KEY(user_id, term_id) REFERENCES plan_scope(user_id, term_id))",
    "CREATE TABLE audit(user_id TEXT NOT NULL, term_id TEXT NOT NULL, revision INTEGER NOT NULL, operation_id TEXT NOT NULL, PRIMARY KEY(user_id, term_id, revision), FOREIGN KEY(user_id, term_id, operation_id) REFERENCES receipt(user_id, term_id, operation_id))",
)


def canonical(payload):
    return json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


class Store:
    def __init__(self, db, engine):
        self.db = db
        self.engine = engine

    def execute(self, query, args=()):
        return self.db.execute(query.replace('?', '%s') if self.engine == 'postgres' else query, args)

    def commit(self, scope, operation, expected, payload, *, fail_after_receipt=False):
        if not operation or type(expected) is not int or expected < 0 or expected >= 2147483647:
            raise ValueError('invalid synthetic command metadata')
        encoded = canonical(payload)
        self.execute('BEGIN IMMEDIATE' if self.engine == 'sqlite' else 'BEGIN')
        try:
            self.execute('INSERT INTO plan_scope VALUES (?, ?, 0, NULL) ON CONFLICT(user_id, term_id) DO NOTHING', scope)
            lock = ' FOR UPDATE' if self.engine == 'postgres' else ''
            current = self.execute('SELECT revision FROM plan_scope WHERE user_id=? AND term_id=?' + lock, scope).fetchone()[0]
            old = self.execute('SELECT expected_revision, revision, payload FROM receipt WHERE user_id=? AND term_id=? AND operation_id=?', (*scope, operation)).fetchone()
            if old is not None:
                self.execute('ROLLBACK')
                return ('committed', old[1]) if old[0] == expected and old[2] == encoded else ('operation-mismatch', None)
            if current != expected:
                self.execute('ROLLBACK')
                return ('conflict', None)
            revision = expected + 1
            changed = self.execute('UPDATE plan_scope SET revision=?, payload=? WHERE user_id=? AND term_id=? AND revision=?', (revision, encoded, *scope, expected)).rowcount
            if changed != 1:
                raise RuntimeError('unexpected revision change')
            self.execute('INSERT INTO receipt VALUES (?, ?, ?, ?, ?, ?)', (*scope, operation, expected, revision, encoded))
            if fail_after_receipt:
                raise RuntimeError('injected pre-commit failure')
            self.execute('INSERT INTO audit VALUES (?, ?, ?, ?)', (*scope, revision, operation))
            self.execute('COMMIT')
            return ('committed', revision)
        except BaseException:
            self.execute('ROLLBACK')
            raise

    def read(self, scope):
        row = self.execute('SELECT revision, payload FROM plan_scope WHERE user_id=? AND term_id=? AND revision>0', scope).fetchone()
        return (row[0], json.loads(row[1])) if row else None

    def receipt(self, scope, operation):
        row = self.execute('SELECT revision FROM receipt WHERE user_id=? AND term_id=? AND operation_id=?', (*scope, operation)).fetchone()
        return row[0] if row else None


@contextmanager
def database(engine):
    if engine == 'sqlite':
        with tempfile.TemporaryDirectory(prefix='darschin-receipts-') as directory:
            path = Path(directory) / 'probe.sqlite'
            def connect():
                db = sqlite3.connect(path, isolation_level=None, timeout=15)
                db.execute('PRAGMA foreign_keys=ON')
                db.execute('PRAGMA synchronous=FULL')
                return db
            db = connect()
            try:
                assert db.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal'
                for statement in SCHEMA:
                    db.execute(statement)
                yield connect
                assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)
                assert db.execute('PRAGMA foreign_key_check').fetchall() == []
            finally:
                db.close()
    else:
        import psycopg
        from psycopg import sql
        schema = sql.Identifier('receipt_' + uuid.uuid4().hex)
        def raw():
            return psycopg.connect(host='127.0.0.1', port=55432, dbname='darschin_research', user='research', password='synthetic-research-only', autocommit=True, connect_timeout=5)
        with raw() as owner:
            for name in ('fsync', 'synchronous_commit', 'full_page_writes'):
                assert owner.execute(sql.SQL('SHOW {}').format(sql.Identifier(name))).fetchone()[0] == 'on'
            owner.execute(sql.SQL('CREATE SCHEMA {}').format(schema))
            def connect():
                db = raw()
                try:
                    db.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(schema))
                    db.execute("SET default_transaction_isolation TO 'read committed'")
                    db.execute("SET lock_timeout TO '15s'")
                    db.execute("SET statement_timeout TO '20s'")
                    return db
                except BaseException:
                    db.close()
                    raise
            try:
                owner.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(schema))
                for statement in SCHEMA:
                    owner.execute(statement)
                yield connect
            finally:
                owner.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(schema))


def verify(engine):
    a = ('student-a', 'term-a')
    b = ('student-a', 'term-b')
    c = ('student-b', 'term-a')
    payload = {'id': 'synthetic-plan', 'updatedAt': '2026-01-01T00:00:00Z', 'selectedOfferingIds': ['g1'], 'coursePriorities': {'c1': 2, 'c2': 1}, 'offeringPriorities': {'c1': ['g2', 'g3']}}
    later = {**payload, 'coursePriorities': ['c2', 'c1'], 'wishlistCourseIds': [], 'journeyStep': 0}
    with database(engine) as connect:
        db = connect()
        try:
            s = Store(db, engine)
            assert s.read(a) is None
            assert s.commit(a, 'op1', 0, payload) == ('committed', 1)
            assert s.commit(a, 'op2', 1, later) == ('committed', 2)
            assert s.commit(a, 'stale', 0, payload) == ('conflict', None)
            assert s.receipt(a, 'stale') is None
            try:
                s.commit(a, 'injected', 2, payload, fail_after_receipt=True)
            except RuntimeError as error:
                assert str(error) == 'injected pre-commit failure'
            else:
                raise AssertionError('injection did not fail')
        finally:
            db.close()
        db = connect()
        try:
            s = Store(db, engine)
            assert s.read(a) == (2, later)
            assert s.receipt(a, 'op1') == 1
            assert s.receipt(a, 'injected') is None
            assert s.commit(a, 'op1', 0, {**payload, 'coursePriorities': {'c2': 1, 'c1': 2}}) == ('committed', 1)
            assert s.commit(a, 'op1', 0, {**payload, 'offeringPriorities': {'c1': ['g3', 'g2']}}) == ('operation-mismatch', None)
            assert s.read(a) == (2, later)
            for scope in (b, c):
                assert s.read(scope) is None
                assert s.receipt(scope, 'op1') is None
                assert s.commit(scope, 'op1', 0, payload) == ('committed', 1)
            assert s.commit(a, 'injected', 2, payload) == ('committed', 3)
            assert s.read(a) == (3, payload)
            assert s.execute('SELECT user_id, term_id, revision, operation_id FROM audit ORDER BY user_id, term_id, revision').fetchall() == [
                (*a, 1, 'op1'), (*a, 2, 'op2'), (*a, 3, 'injected'), (*b, 1, 'op1'), (*c, 1, 'op1')]
            assert s.execute('SELECT COUNT(*) FROM receipt').fetchone()[0] == 5
        finally:
            db.close()
    print(json.dumps({'engine': engine, 'verified': True, 'committed_revisions': 5, 'scopes': 3}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--postgres', action='store_true')
    args = parser.parse_args()
    verify('sqlite')
    if args.postgres:
        verify('postgres')
