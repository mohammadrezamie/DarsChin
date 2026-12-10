"""PostgreSQL research: enforce scoped read access with real unprivileged logins.

Only disposable CI database and synthetic identities. No production DSN, role
provisioning strategy, authentication implementation or writable API adapter.
"""
import json
import runpy
import uuid
from pathlib import Path

import psycopg
from psycopg import sql

probe = runpy.run_path(str(Path(__file__).with_name('research-plan-receipts.py')))
SCHEMA, Store = probe['SCHEMA'], probe['Store']
PASSWORD = 'synthetic-research-only'


def connect(user):
    return psycopg.connect(host='127.0.0.1', port=55432,
                           dbname='darschin_research', user=user,
                           password=PASSWORD, autocommit=True, connect_timeout=5)


def denied(action):
    try:
        action()
    except psycopg.Error as error:
        if error.sqlstate != '42501':
            raise
    else:
        raise AssertionError('unauthorized operation unexpectedly succeeded')


def main():
    suffix = uuid.uuid4().hex
    schema = 'auth_' + suffix
    namespace = sql.Identifier(schema)
    roles = ['reader_' + suffix + '_' + str(i) for i in range(4)]
    scopes = [('student-a', 'term-a'), ('student-a', 'term-b'), ('student-b', 'term-a')]
    created = []
    schema_created = False
    with connect('research') as owner:
        try:
            owner.execute(sql.SQL('CREATE SCHEMA {}').format(namespace))
            schema_created = True
            owner.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(namespace))
            for statement in SCHEMA:
                owner.execute(statement)
            store = Store(owner, 'postgres')
            for i, scope in enumerate(scopes):
                assert store.commit(scope, 'same-operation', 0, {'marker': i}) == ('committed', 1)
            owner.execute('CREATE TABLE principal_scope(role_name TEXT NOT NULL, user_id TEXT NOT NULL, term_id TEXT NOT NULL, PRIMARY KEY(role_name, user_id, term_id))')
            for role, scope in zip(roles, scopes):
                owner.execute('INSERT INTO principal_scope VALUES (%s, %s, %s)', (role, *scope))
            tables = ('plan_scope', 'receipt', 'audit', 'principal_scope')
            for table in tables:
                ident = sql.Identifier(schema, table)
                owner.execute(sql.SQL('ALTER TABLE {} ENABLE ROW LEVEL SECURITY').format(ident))
                owner.execute(sql.SQL('ALTER TABLE {} FORCE ROW LEVEL SECURITY').format(ident))
                owner.execute(sql.SQL('REVOKE ALL ON TABLE {} FROM PUBLIC').format(ident))
                if table == 'principal_scope':
                    owner.execute(sql.SQL('CREATE POLICY own_mapping ON {} FOR SELECT USING (role_name = current_user::text)').format(ident))
                else:
                    owner.execute(sql.SQL(
                        'CREATE POLICY scoped_read ON {} FOR SELECT USING (EXISTS (SELECT 1 FROM {} AS s WHERE s.role_name = current_user::text AND s.user_id = {}.user_id AND s.term_id = {}.term_id))'
                    ).format(ident, sql.Identifier(schema, 'principal_scope'), sql.Identifier(table), sql.Identifier(table)))
            owner.execute(sql.SQL('REVOKE ALL ON SCHEMA {} FROM PUBLIC').format(namespace))
            for role in roles:
                owner.execute(sql.SQL('CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD {}').format(sql.Identifier(role), sql.Literal(PASSWORD)))
                created.append(role)
                owner.execute(sql.SQL('GRANT USAGE ON SCHEMA {} TO {}').format(namespace, sql.Identifier(role)))
                for table in tables:
                    owner.execute(sql.SQL('GRANT SELECT ON TABLE {} TO {}').format(sql.Identifier(schema, table), sql.Identifier(role)))

            checks = 0
            for i, role in enumerate(roles):
                expected = [scopes[i]] if i < len(scopes) else []
                with connect(role) as reader:
                    reader.execute(sql.SQL('SET search_path TO {}, pg_catalog').format(namespace))
                    assert reader.execute('SELECT current_user::text, session_user::text').fetchone() == (role, role)
                    checks += 1
                    assert reader.execute('SELECT rolsuper, rolbypassrls, rolcreaterole FROM pg_roles WHERE rolname=current_user').fetchone() == (False, False, False)
                    checks += 1
                    for table in tables:
                        table_ident = sql.Identifier(schema, table)
                        assert reader.execute(sql.SQL('SELECT user_id, term_id FROM {}').format(table_ident)).fetchall() == expected
                        checks += 1
                        for scope in scopes:
                            visible = reader.execute(sql.SQL('SELECT user_id, term_id FROM {} WHERE user_id=%s AND term_id=%s').format(table_ident), scope).fetchall()
                            assert visible == ([scope] if scope in expected else [])
                            checks += 1
                    # A caller-controlled custom setting is not the identity source.
                    reader.execute("SELECT set_config('research.user_id', 'student-b', false)")
                    reader.execute("SELECT set_config('research.term_id', 'term-b', false)")
                    assert reader.execute('SELECT user_id, term_id FROM plan_scope').fetchall() == expected
                    checks += 1
                    for query in (
                        'UPDATE plan_scope SET revision=999',
                        'DELETE FROM plan_scope',
                        "INSERT INTO plan_scope VALUES ('forged','term-a',1,'{}')",
                        'TRUNCATE plan_scope',
                        'DELETE FROM receipt',
                        'DELETE FROM audit',
                        'DELETE FROM principal_scope',
                        'CREATE TABLE unauthorized_table(id INTEGER)',
                    ):
                        denied(lambda query=query: reader.execute(query))
                        checks += 1
                    denied(lambda: reader.execute(sql.SQL('SET ROLE {}').format(sql.Identifier(roles[(i + 1) % len(roles)]))))
                    checks += 1
                    reader.execute('SET row_security=off')
                    denied(lambda: reader.execute('SELECT * FROM plan_scope'))
                    reader.execute('RESET row_security')
                    checks += 1
                    # Revocation must affect an already established session.
                    owner.execute('DELETE FROM principal_scope WHERE role_name=%s', (role,))
                    for table in ('plan_scope', 'receipt', 'audit'):
                        assert reader.execute(sql.SQL('SELECT COUNT(*) FROM {}').format(sql.Identifier(schema, table))).fetchone()[0] == 0
                        checks += 1
            for table in ('plan_scope', 'receipt', 'audit'):
                assert owner.execute(sql.SQL('SELECT COUNT(*) FROM {}').format(sql.Identifier(schema, table))).fetchone()[0] == 3
                checks += 1
            for i, scope in enumerate(scopes):
                assert store.read(scope) == (1, {'marker': i})
                checks += 1
            print(json.dumps({'engine': 'postgres', 'verified': True, 'real_unprivileged_logins': 4, 'scope_checks': checks}), flush=True)
        finally:
            # Drop only objects generated by this run; close reader sessions first.
            if schema_created:
                owner.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(namespace))
            for role in reversed(created):
                owner.execute(sql.SQL('DROP ROLE {}').format(sql.Identifier(role)))


if __name__ == '__main__':
    main()
