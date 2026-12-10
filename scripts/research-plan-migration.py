"""Synthetic StudentPlan migration rehearsal. Never reads a real snapshot or DSN."""
import argparse
import copy
import hashlib
import json
import runpy
from pathlib import Path

probe = runpy.run_path(str(Path(__file__).with_name('research-plan-receipts.py')))
database, Store, canonical = (probe[name] for name in ('database', 'Store', 'canonical'))


def fixture():
    return {
        'users': [{'id': 'student-a'}, {'id': 'student-b'}],
        'academicTerms': [{'id': 'term-a'}, {'id': 'term-b'}],
        'studentPlans': [
            {'id': 'old-plan-1', 'userId': 'student-a', 'termId': 'term-a',
             'selectedOfferingIds': ['retired-group', 'active-group'],
             'coursePriorities': {'c2': 2, 'c1': 1},
             'offeringPriorities': {'c1': ['g2', 'g1']},
             'updatedAt': '2026-01-02T03:04:05.123Z'},
            {'id': 'old-plan-2', 'userId': 'student-a', 'termId': 'term-b',
             'selectedOfferingIds': [], 'coursePriorities': ['c2', 'c1'],
             'wishlistCourseIds': [], 'journeyStep': 0,
             'updatedAt': '2026-02-01T00:00:00Z'},
            {'id': 'old-plan-3', 'userId': 'student-b', 'termId': 'term-a',
             'selectedOfferingIds': [], 'updatedAt': '2026-03-01T00:00:00Z'},
        ],
    }


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def identities(rows):
    require(isinstance(rows, list), 'identity collection is not an array')
    result = set()
    for row in rows:
        require(isinstance(row, dict), 'invalid identity row')
        identity = row.get('id')
        require(isinstance(identity, str) and bool(identity.strip()), 'missing identity')
        require(identity not in result, 'duplicate identity')
        result.add(identity)
    return result


def validated_rows(source):
    require(isinstance(source, dict), 'invalid snapshot')
    users = identities(source.get('users'))
    terms = identities(source.get('academicTerms'))
    plans = source.get('studentPlans', [])
    identities(plans)
    scopes = set()
    for row in plans:
        scope = (row.get('userId'), row.get('termId'))
        require(all(isinstance(x, str) for x in scope), 'invalid scope')
        require(scope[0] in users and scope[1] in terms, 'orphan scope')
        require(scope not in scopes, 'duplicate plan scope')
        scopes.add(scope)
        require(isinstance(row.get('updatedAt'), str) and bool(row['updatedAt']), 'missing timestamp')
        def ids(value):
            return isinstance(value, list) and all(isinstance(x, str) for x in value)
        require(ids(row.get('selectedOfferingIds')), 'invalid selected groups')
        if 'wishlistCourseIds' in row:
            require(ids(row['wishlistCourseIds']), 'invalid wishlist')
        if 'journeyStep' in row:
            require(type(row['journeyStep']) is int and 0 <= row['journeyStep'] <= 6, 'invalid journey')
        if 'coursePriorities' in row:
            value = row['coursePriorities']
            require(ids(value) or (isinstance(value, dict) and all(type(rank) in (int, float) for rank in value.values())), 'invalid course priorities')
        if 'offeringPriorities' in row:
            value = row['offeringPriorities']
            require(isinstance(value, dict) and all(ids(groups) for groups in value.values()), 'invalid offering priorities')
        # Preserve historical/stale selections and unknown JSON fields rather
        # than silently repair or erase them. Full catalogue review is separate.
        canonical(row)
    return plans


def migrate(store, source, *, fail_after_first=False):
    rows = validated_rows(source)
    digest = hashlib.sha256(canonical(source).encode()).hexdigest()
    store.execute('BEGIN IMMEDIATE' if store.engine == 'sqlite' else 'BEGIN')
    try:
        # A rehearsal only accepts an empty target and records one baseline.
        store.execute('CREATE TABLE migration_manifest(id INTEGER PRIMARY KEY CHECK(id=1), source_digest TEXT NOT NULL, plan_count INTEGER NOT NULL)')
        store.execute('CREATE TABLE migration_order(ordinal INTEGER PRIMARY KEY, user_id TEXT NOT NULL, term_id TEXT NOT NULL, UNIQUE(user_id, term_id), FOREIGN KEY(user_id, term_id) REFERENCES plan_scope(user_id, term_id))')
        require(store.execute('SELECT COUNT(*) FROM plan_scope').fetchone()[0] == 0, 'target not empty')
        for ordinal, row in enumerate(rows):
            scope = (row['userId'], row['termId'])
            # Baseline revision 1 represents imported state, not an invented
            # historical user action. No operation receipt or audit is created.
            store.execute('INSERT INTO plan_scope VALUES (?, ?, 1, ?)', (*scope, canonical(row)))
            store.execute('INSERT INTO migration_order VALUES (?, ?, ?)', (ordinal, *scope))
            if fail_after_first and ordinal == 0:
                raise RuntimeError('injected migration failure')
        store.execute('INSERT INTO migration_manifest VALUES (1, ?, ?)', (digest, len(rows)))
        store.execute('COMMIT')
    except BaseException:
        store.execute('ROLLBACK')
        raise
    return digest


def export_unchanged_baseline(store):
    rows = store.execute('SELECT p.revision, p.payload FROM migration_order m JOIN plan_scope p ON p.user_id=m.user_id AND p.term_id=m.term_id ORDER BY m.ordinal').fetchall()
    count = store.execute('SELECT plan_count FROM migration_manifest WHERE id=1').fetchone()[0]
    require(len(rows) == count and store.execute('SELECT COUNT(*) FROM plan_scope').fetchone()[0] == count, 'scope set changed')
    require(all(revision == 1 for revision, _ in rows), 'post-migration writes prevent simple rollback')
    require(store.execute('SELECT COUNT(*) FROM receipt').fetchone()[0] == 0, 'post-migration receipts prevent simple rollback')
    require(store.execute('SELECT COUNT(*) FROM audit').fetchone()[0] == 0, 'post-migration audit prevents simple rollback')
    return [json.loads(payload) for _, payload in rows]


def verify(engine):
    source = fixture()
    original = canonical(source)
    with database(engine) as connect:
        db = connect()
        try:
            s = Store(db, engine)
            # Malformed sources must fail before modifying the target.
            bad_sources = []
            for field in ('users', 'academicTerms', 'studentPlans'):
                bad = copy.deepcopy(source)
                bad[field].append(copy.deepcopy(bad[field][0]))
                bad_sources.append(bad)
            for field, value in [('userId', 'unknown'), ('termId', 'unknown'), ('journeyStep', 7), ('coursePriorities', None)]:
                bad = copy.deepcopy(source)
                bad['studentPlans'][0][field] = value
                bad_sources.append(bad)
            bad = copy.deepcopy(source)
            duplicate = {**bad['studentPlans'][0], 'id': 'different-id'}
            bad['studentPlans'].append(duplicate)
            bad_sources.append(bad)
            for bad in bad_sources:
                try:
                    migrate(s, bad)
                except ValueError:
                    pass
                else:
                    raise AssertionError('malformed migration accepted')
                assert s.execute('SELECT COUNT(*) FROM plan_scope').fetchone()[0] == 0
            try:
                migrate(s, source, fail_after_first=True)
            except RuntimeError as error:
                assert str(error) == 'injected migration failure'
            else:
                raise AssertionError('failure injection did not trigger')
            assert s.execute('SELECT COUNT(*) FROM plan_scope').fetchone()[0] == 0
            digest = migrate(s, source)
        finally:
            db.close()
        db = connect()
        try:
            s = Store(db, engine)
            assert canonical(export_unchanged_baseline(s)) == canonical(source['studentPlans'])
            assert canonical(source) == original
            assert digest == hashlib.sha256(original.encode()).hexdigest()
            assert s.execute('SELECT source_digest, plan_count FROM migration_manifest').fetchone() == (digest, 3)
            assert s.execute('SELECT COUNT(*) FROM receipt').fetchone()[0] == 0
            assert s.execute('SELECT COUNT(*) FROM audit').fetchone()[0] == 0
            # Do not silently repeat a successful import.
            try:
                migrate(s, source)
            except Exception as error:
                if engine == 'sqlite':
                    assert 'already exists' in str(error)
                else:
                    assert getattr(error, 'sqlstate', None) == '42P07'
            else:
                raise AssertionError('repeat import accepted')
            assert canonical(export_unchanged_baseline(s)) == canonical(source['studentPlans'])
            scope = ('student-a', 'term-a')
            payload = {**source['studentPlans'][0], 'wishlistCourseIds': ['c1']}
            assert s.commit(scope, 'new-operation', 1, payload) == ('committed', 2)
            assert s.read(scope) == (2, payload)
            assert s.receipt(scope, 'new-operation') == 2
            try:
                export_unchanged_baseline(s)
            except ValueError:
                pass
            else:
                raise AssertionError('unsafe rollback accepted after new writes')
        finally:
            db.close()
    print(json.dumps({'engine': engine, 'verified': True, 'imported_plans': 3, 'rejected_invalid_sources': len(bad_sources), 'injected_failure_rolled_back': True, 'post_write_rollback_blocked': True}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--postgres', action='store_true')
    args = parser.parse_args()
    verify('sqlite')
    if args.postgres:
        verify('postgres')
