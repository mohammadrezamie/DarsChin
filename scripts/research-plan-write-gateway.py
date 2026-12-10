"""Synthetic restricted write gateway; no real user, JWT, app DSN or production role provisioning."""
import json
import runpy
import uuid
from pathlib import Path

import psycopg
from psycopg import sql

probe = runpy.run_path(str(Path(__file__).with_name('research-plan-receipts.py')))
SCHEMA, Store = probe['SCHEMA'], probe['Store']
PASSWORD = 'synthetic-research-only'


def connect(role):
    return psycopg.connect(host='127.0.0.1', port=55432, dbname='darschin_research',
                           user=role, password=PASSWORD, autocommit=True, connect_timeout=5)


def expect_denial(action, state='42501'):
    try:
        action()
    except psycopg.Error as error:
        if error.sqlstate != state:
            raise
    else:
        raise AssertionError('unexpected authorization or constraint success')


def main():
    suffix = uuid.uuid4().hex
    schema = 'write_' + suffix
    ns = sql.Identifier(schema)
    gateway = 'gateway_' + suffix
    users = ['writer_' + suffix + '_' + str(i) for i in range(3)]
    created = []
    schema_created = False
    with connect('research') as owner:
        try:
            owner.execute(sql.SQL('CREATE SCHEMA {}').format(ns))
            schema_created = True
            owner.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(ns))
            for statement in SCHEMA:
                owner.execute(statement)
            owner.execute('CREATE TABLE actor(role_name TEXT PRIMARY KEY, user_id TEXT NOT NULL, term_id TEXT NOT NULL, session_version INTEGER NOT NULL, active BOOLEAN NOT NULL)')
            for i, role in enumerate(users[:2]):
                owner.execute('INSERT INTO actor VALUES (%s,%s,%s,0,true)', (role, 'student-' + str(i), 'term-a'))
            owner.execute("ALTER TABLE audit ADD CONSTRAINT synthetic_failure CHECK(operation_id <> 'injected-failure')")
            owner.execute(sql.SQL('CREATE ROLE {} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS').format(sql.Identifier(gateway)))
            created.append(gateway)
            owner.execute(sql.SQL('GRANT USAGE ON SCHEMA {} TO {}').format(ns, sql.Identifier(gateway)))
            for table, privileges in [('actor','SELECT, UPDATE'), ('plan_scope','SELECT, INSERT, UPDATE'), ('receipt','SELECT, INSERT'), ('audit','INSERT')]:
                owner.execute(sql.SQL('GRANT ' + privileges + ' ON TABLE {} TO {}').format(sql.Identifier(schema, table), sql.Identifier(gateway)))
            owner.execute(sql.SQL('''
                CREATE FUNCTION {ns}.commit_plan(request_term text, operation text, session_version_arg integer, expected integer, body text)
                RETURNS jsonb
                LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
                AS $function$
                DECLARE
                    actor_row {ns}.actor%ROWTYPE;
                    existing {ns}.receipt%ROWTYPE;
                    current_revision integer;
                    next_revision integer;
                BEGIN
                    -- The login identity is not a request parameter. A real application
                    -- must establish an equivalent trusted identity, not use user input.
                    SELECT * INTO actor_row FROM {ns}.actor WHERE role_name = session_user::text FOR UPDATE;
                    IF NOT FOUND OR NOT actor_row.active OR
                       actor_row.session_version IS DISTINCT FROM session_version_arg OR
                       actor_row.term_id IS DISTINCT FROM request_term THEN
                        RETURN jsonb_build_object('status','denied');
                    END IF;
                    IF operation IS NULL OR btrim(operation) = '' OR expected IS NULL OR expected < 0 OR expected >= 2147483647 OR body IS NULL THEN
                        RETURN jsonb_build_object('status','invalid');
                    END IF;
                    -- This fixture accepts a canonical validated payload only.
                    -- Academic/domain validation is not implemented here.
                    SELECT * INTO existing FROM {ns}.receipt
                        WHERE user_id = actor_row.user_id AND term_id = actor_row.term_id AND operation_id = operation;
                    IF FOUND THEN
                        IF existing.expected_revision = expected AND existing.payload = body THEN
                            RETURN jsonb_build_object('status','committed','revision',existing.revision);
                        END IF;
                        RETURN jsonb_build_object('status','operation-mismatch');
                    END IF;
                    SELECT revision INTO current_revision FROM {ns}.plan_scope
                        WHERE user_id = actor_row.user_id AND term_id = actor_row.term_id FOR UPDATE;
                    IF NOT FOUND THEN
                        IF expected <> 0 THEN RETURN jsonb_build_object('status','conflict'); END IF;
                        INSERT INTO {ns}.plan_scope VALUES (actor_row.user_id,actor_row.term_id,0,NULL);
                        current_revision := 0;
                    END IF;
                    IF current_revision <> expected THEN RETURN jsonb_build_object('status','conflict'); END IF;
                    next_revision := expected + 1;
                    UPDATE {ns}.plan_scope SET revision=next_revision,payload=body
                        WHERE user_id=actor_row.user_id AND term_id=actor_row.term_id;
                    INSERT INTO {ns}.receipt VALUES (actor_row.user_id,actor_row.term_id,operation,expected,next_revision,body);
                    INSERT INTO {ns}.audit VALUES (actor_row.user_id,actor_row.term_id,next_revision,operation);
                    RETURN jsonb_build_object('status','committed','revision',next_revision);
                END;
                $function$
            ''').format(ns=ns))
            signature = sql.SQL('{}(text,text,integer,integer,text)').format(sql.Identifier(schema, 'commit_plan'))
            owner.execute(sql.SQL('REVOKE ALL ON FUNCTION {} FROM PUBLIC').format(signature))
            owner.execute(sql.SQL('ALTER FUNCTION {} OWNER TO {}').format(signature, sql.Identifier(gateway)))
            for role in users:
                owner.execute(sql.SQL('CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD {}').format(sql.Identifier(role), sql.Literal(PASSWORD)))
                created.append(role)
                owner.execute(sql.SQL('GRANT USAGE ON SCHEMA {} TO {}').format(ns, sql.Identifier(role)))
                owner.execute(sql.SQL('GRANT EXECUTE ON FUNCTION {} TO {}').format(signature, sql.Identifier(role)))
            def invoke(db, term='term-a', op='op1', version=0, expected=0, payload='{"selectedOfferingIds":[]}'):
                return db.execute(sql.SQL('SELECT {}(%s,%s,%s,%s,%s)').format(sql.Identifier(schema, 'commit_plan')),
                                  (term, op, version, expected, payload)).fetchone()[0]
            committed = {'status':'committed','revision':1}
            denied = {'status':'denied'}
            with connect(users[0]) as a, connect(users[1]) as b, connect(users[2]) as unknown:
                assert invoke(unknown) == denied
                assert invoke(a, term='term-b') == denied
                assert invoke(a, version=1) == denied
                assert invoke(a, expected=5) == {'status':'conflict'}
                assert owner.execute('SELECT COUNT(*) FROM plan_scope').fetchone()[0] == 0
                assert invoke(a) == committed
                assert invoke(b) == committed
                assert invoke(a) == committed
                assert invoke(a, payload='{}') == {'status':'operation-mismatch'}
                assert invoke(a, op='op2', expected=0) == {'status':'conflict'}
                for table in ('plan_scope','receipt','audit','actor'):
                    expect_denial(lambda table=table: a.execute(sql.SQL('SELECT * FROM {}').format(sql.Identifier(schema,table))))
                    expect_denial(lambda table=table: a.execute(sql.SQL('DELETE FROM {}').format(sql.Identifier(schema,table))))
                expect_denial(lambda: a.execute(sql.SQL('SET ROLE {}').format(sql.Identifier(gateway))))
                expect_denial(lambda: a.execute(sql.SQL('SET ROLE {}').format(sql.Identifier(users[1]))))
                a.execute("SELECT set_config('research.user_id','student-1',false)")
                assert invoke(a) == committed
                expect_denial(lambda: invoke(a, op='injected-failure', expected=1), '23514')
                assert owner.execute('SELECT revision FROM plan_scope WHERE user_id=%s', ('student-0',)).fetchone() == (1,)
                assert owner.execute("SELECT COUNT(*) FROM receipt WHERE operation_id='injected-failure'").fetchone()[0] == 0
                assert invoke(a, op='op2', expected=1) == {'status':'committed','revision':2}
                owner.execute('UPDATE actor SET session_version=1 WHERE role_name=%s',(users[0],))
                assert invoke(a, op='op2', expected=1) == denied
                assert invoke(a, op='op2', expected=1, version=1) == {'status':'committed','revision':2}
                owner.execute('UPDATE actor SET active=false WHERE role_name=%s',(users[0],))
                assert invoke(a, op='op2', expected=1, version=1) == denied
                owner.execute('UPDATE actor SET term_id=%s WHERE role_name=%s',('term-b',users[1]))
                assert invoke(b) == denied
                assert invoke(b,term='term-b') == committed
            assert owner.execute('SELECT user_id,term_id,revision FROM plan_scope ORDER BY user_id,term_id').fetchall() == [('student-0','term-a',2),('student-1','term-a',1),('student-1','term-b',1)]
            for table in ('receipt','audit'):
                assert owner.execute(sql.SQL('SELECT COUNT(*) FROM {}').format(sql.Identifier(schema,table))).fetchone()[0] == 4
            print(json.dumps({'engine':'postgres','verified':True,'restricted_logins':3,'committed_revisions':4,'direct_table_access_denied':True,'revoked_replay_denied':True}),flush=True)
        finally:
            if schema_created:
                owner.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(ns))
            for role in reversed(created):
                owner.execute(sql.SQL('DROP ROLE {}').format(sql.Identifier(role)))


if __name__ == '__main__':
    main()
