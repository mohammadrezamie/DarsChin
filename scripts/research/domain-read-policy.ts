/**
 * Research-only read policy for actual restricted PostgreSQL LOGIN roles.
 * Role-to-scope binding is an experiment, not JWT or pooled runtime auth.
 */
import {qualified,SCHEMA} from './domain-schema.ts';
export const READ_ROLES=['domain_student_a','domain_student_b','domain_unmapped'] as const;
const grants=READ_ROLES.join(',');
export const SCOPED_TABLES=['student_plan','plan_receipt','plan_selection','plan_wishlist','plan_priority','plan_fallback'] as const;
export function domainReadPolicySql():string{
  const q=qualified('reader_scope');
  const sql=[
    'CREATE TABLE '+q+' (principal text PRIMARY KEY,user_id text NOT NULL,term_id text NOT NULL,FOREIGN KEY(user_id,term_id) REFERENCES '+qualified('student_plan')+'(user_id,term_id))',
    'ALTER TABLE '+q+' ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE '+q+' FORCE ROW LEVEL SECURITY',
    'CREATE POLICY own_scope ON '+q+' FOR SELECT USING (principal=current_user::text)',
    'REVOKE ALL ON '+q+' FROM PUBLIC',
    'GRANT USAGE ON SCHEMA '+SCHEMA+' TO '+grants,
    'GRANT SELECT ON '+q+' TO '+grants,
  ];
  for(const table of SCOPED_TABLES){
    const t=qualified(table);
    sql.push('ALTER TABLE '+t+' ENABLE ROW LEVEL SECURITY','ALTER TABLE '+t+' FORCE ROW LEVEL SECURITY',
      'CREATE POLICY own_scope ON '+t+' FOR SELECT USING (EXISTS (SELECT 1 FROM '+q+' s WHERE s.principal=current_user::text AND s.user_id='+table+'.user_id AND s.term_id='+table+'.term_id))');
    // Never expose internal request fingerprints or whole receipt payload.
    sql.push(table==='plan_receipt'
      ?'GRANT SELECT(user_id,term_id,operation_id,plan_version) ON '+t+' TO '+grants
      :'GRANT SELECT ON '+t+' TO '+grants);
  }
  return sql.join(';\n')+';\n';
}
