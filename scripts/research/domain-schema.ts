/** Fixed research schema; no identifiers originate from snapshot data. */
export type Field = readonly [column:string,jsonKey:string,optional?:boolean];
type ForeignKey = readonly [columns:readonly string[],table:string,target:readonly string[]];
export type DomainTable = Readonly<{
  collection:string; table:string; fields:readonly Field[];
  singleton?:boolean;
  primary:readonly string[]; unique?:readonly (readonly string[])[];
  foreign?:readonly ForeignKey[];
}>;
const identity:Field=['id','id'];
const idTable=(collection:string,table:string):DomainTable=>({collection,table,fields:[identity],primary:['id']});
// Opaque legacy collections are keyed by original ordinal, not invented IDs.
const opaque=(collection:string,table:string,singleton=false):DomainTable=>({collection,table,fields:[],primary:['ordinal'],singleton});
const field=(column:string,jsonKey:string,optional=false):Field=>[column,jsonKey,optional];
const fk=(column:string,table:string,target='id'):ForeignKey=>[[column],table,[target]];
const entity=(collection:string,table:string,fields:Field[],foreign:ForeignKey[]=[],unique:readonly (readonly string[])[]=[]):DomainTable=>({collection,table,fields:[identity,...fields],primary:['id'],foreign,unique});

export const DOMAIN_TABLES:readonly DomainTable[]=[
  idTable('users','account'),idTable('universities','university'),idTable('provinces','province'),
  idTable('degreeLevels','degree_level'),idTable('entryYears','entry_year'),idTable('academicTerms','academic_term'),idTable('courses','course'),
  entity('campuses','campus',[field('university_id','universityId'),field('province_id','provinceId',true)],[fk('university_id','university'),fk('province_id','province')],[['id','university_id']]),
  entity('majors','major',[field('degree_level_id','degreeLevelId')],[fk('degree_level_id','degree_level')],[['id','degree_level_id']]),
  entity('tracks','track',[field('major_id','majorId')],[fk('major_id','major')]),
  entity('curricula','curriculum',[field('university_id','universityId'),field('campus_id','campusId'),field('degree_level_id','degreeLevelId'),field('major_id','majorId'),field('entry_year_id','entryYearId')],[
    fk('university_id','university'),fk('degree_level_id','degree_level'),fk('entry_year_id','entry_year'),
    [['campus_id','university_id'],'campus',['id','university_id']],[['major_id','degree_level_id'],'major',['id','degree_level_id']]]),
  entity('curriculumCourses','curriculum_course',[field('curriculum_id','curriculumId'),field('course_id','courseId'),field('track_id','trackId',true)],[fk('curriculum_id','curriculum'),fk('course_id','course'),fk('track_id','track')]),
  entity('academicRules','academic_rule',[field('curriculum_id','curriculumId'),field('target_course_id','targetCourseId'),field('major_id','majorId',true),field('entry_year_id','entryYearId',true),field('track_id','trackId',true)],[fk('curriculum_id','curriculum'),fk('target_course_id','course'),fk('major_id','major'),fk('entry_year_id','entry_year'),fk('track_id','track')]),
  entity('courseOfferings','offering',[field('term_id','termId'),field('campus_id','campusId'),field('course_id','courseId')],[fk('term_id','academic_term'),fk('campus_id','campus'),fk('course_id','course')],[['id','term_id'],['id','term_id','course_id']]),
  {collection:'studentProfiles',table:'student_profile',fields:[field('user_id','userId'),field('curriculum_id','curriculumId',true),field('university_id','universityId'),field('province_id','provinceId',true),field('campus_id','campusId'),field('degree_level_id','degreeLevelId'),field('major_id','majorId'),field('entry_year_id','entryYearId'),field('current_term_id','currentTermId',true),field('track_id','selectedTrackId',true)],primary:['user_id'],foreign:[fk('user_id','account'),fk('curriculum_id','curriculum'),fk('university_id','university'),fk('province_id','province'),fk('degree_level_id','degree_level'),fk('entry_year_id','entry_year'),fk('current_term_id','academic_term'),fk('track_id','track'),[['campus_id','university_id'],'campus',['id','university_id']],[['major_id','degree_level_id'],'major',['id','degree_level_id']]]},
  entity('studentPassedCourses','passed_course',[field('user_id','userId'),field('course_id','courseId'),field('term_id','termId',true)],[fk('user_id','account'),fk('course_id','course'),fk('term_id','academic_term')]),
  {collection:'studentPlans',table:'student_plan',fields:[identity,field('user_id','userId'),field('term_id','termId')],primary:['user_id','term_id'],unique:[['id']],foreign:[fk('user_id','account'),fk('term_id','academic_term')]},
  {collection:'studentPlanReceipts',table:'plan_receipt',fields:[field('user_id','userId'),field('term_id','termId'),field('operation_id','operationId'),field('request_hash','requestHash'),field('plan_version','planVersion')],primary:['user_id','term_id','operation_id'],foreign:[[['user_id','term_id'],'student_plan',['user_id','term_id']]]},
  entity('demandSurveys','demand_survey',[field('term_id','targetTermId'),field('major_id','majorId'),field('curriculum_id','curriculumId',true),field('university_id','universityId',true),field('campus_id','campusId',true),field('degree_level_id','degreeLevelId',true)],[fk('term_id','academic_term'),fk('major_id','major'),fk('curriculum_id','curriculum'),fk('university_id','university'),fk('campus_id','campus'),fk('degree_level_id','degree_level')]),
  entity('demandResponses','demand_response',[field('survey_id','surveyId'),field('user_id','userId')],[fk('survey_id','demand_survey'),fk('user_id','account')]),
  entity('importBatches','import_batch',[field('user_id','userId'),field('term_id','termId')],[fk('user_id','account'),fk('term_id','academic_term')]),
  entity('importRecords','import_record',[field('batch_id','batchId'),field('course_id','matchedCourseId',true)],[fk('batch_id','import_batch'),fk('course_id','course')]),
  entity('supportTickets','support_ticket',[field('user_id','userId')],[fk('user_id','account')]),
  entity('supportMessages','support_message',[field('ticket_id','ticketId'),field('sender_id','senderId')],[fk('ticket_id','support_ticket'),fk('sender_id','account')]),
  // Preserve historical opaque and transient/security data privately. No
  // operational retention or authorization semantics are inferred here.
  opaque('syncJobs','sync_job'),opaque('syncSnapshots','sync_snapshot'),
  opaque('demandMultiCohortDrafts','demand_draft'),
  idTable('bugReports','bug_report'),idTable('auditLogs','audit_log'),idTable('errorLogs','error_log'),
  idTable('otpChallenges','otp_challenge'),idTable('captchaChallenges','captcha_challenge'),
  opaque('smsHistory','sms_delivery'),opaque('academicSettings','academic_settings',true),
  opaque('smsSettings','sms_settings',true),
  opaque('refreshSessions','refresh_session'),opaque('smsCampaigns','sms_campaign'),
] as const;

export const SCHEMA='darschin_domain_research';
export const qualified=(table:string)=>SCHEMA+'.'+table;
const columns=(names:readonly string[])=>names.join(',');
const foreignSql=(f:ForeignKey)=>'FOREIGN KEY('+columns(f[0])+') REFERENCES '+qualified(f[1])+'('+columns(f[2])+')';
export const LINK_TABLES=[
  {table:'plan_selection',columns:['user_id','term_id','position','offering_id'],definitions:['user_id text NOT NULL','term_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','offering_id text NOT NULL'],foreign:[[['user_id','term_id'],'student_plan',['user_id','term_id']],[['offering_id','term_id'],'offering',['id','term_id']]] as ForeignKey[]},
  {table:'plan_wishlist',columns:['user_id','term_id','position','course_id'],definitions:['user_id text NOT NULL','term_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','course_id text NOT NULL'],foreign:[[['user_id','term_id'],'student_plan',['user_id','term_id']],fk('course_id','course')] as ForeignKey[]},
  {table:'plan_priority',columns:['user_id','term_id','position','course_id','priority_kind','legacy_rank'],definitions:['user_id text NOT NULL','term_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','course_id text NOT NULL',"priority_kind text NOT NULL CHECK(priority_kind IN ('ordered','legacy'))","legacy_rank double precision","CHECK((priority_kind='ordered' AND legacy_rank IS NULL) OR (priority_kind='legacy' AND legacy_rank IS NOT NULL))"],foreign:[[['user_id','term_id'],'student_plan',['user_id','term_id']],fk('course_id','course')] as ForeignKey[]},
  {table:'plan_fallback',columns:['user_id','term_id','course_id','position','offering_id'],definitions:['user_id text NOT NULL','term_id text NOT NULL','course_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','offering_id text NOT NULL'],foreign:[[['user_id','term_id'],'student_plan',['user_id','term_id']],[['offering_id','term_id','course_id'],'offering',['id','term_id','course_id']]] as ForeignKey[]},
  {table:'survey_course',columns:['survey_id','position','course_id'],definitions:['survey_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','course_id text NOT NULL'],foreign:[fk('survey_id','demand_survey'),fk('course_id','course')] as ForeignKey[]},
  {table:'response_course',columns:['response_id','position','course_id'],definitions:['response_id text NOT NULL','position integer NOT NULL CHECK(position>=0)','course_id text NOT NULL'],foreign:[fk('response_id','demand_response'),fk('course_id','course')] as ForeignKey[]},
] as const;
export const ALL_TABLES=['baseline','collection_presence',...DOMAIN_TABLES.map(t=>t.table),...LINK_TABLES.map(t=>t.table)];

export function domainSchemaSql():string{
  const ddl=[
    'CREATE SCHEMA '+SCHEMA,
    'CREATE TABLE '+qualified('baseline')+" (id integer PRIMARY KEY CHECK(id=1), source_digest text NOT NULL CHECK(source_digest ~ '^[0-9a-f]{64}$'))",
    'CREATE TABLE '+qualified('collection_presence')+' (name text PRIMARY KEY, present boolean NOT NULL, row_count integer NOT NULL CHECK(row_count>=0), CHECK(present OR row_count=0))',
  ];
  for(const spec of DOMAIN_TABLES){
    const defs=['ordinal integer NOT NULL UNIQUE CHECK(ordinal>=0)',"payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object')"];
    for(const [name,key,optional] of spec.fields){
      // Optional historical null/empty values retain their original payload.
      const extracted=optional?"NULLIF(payload->>'"+key+"','')":"payload->>'"+key+"'";
      defs.push(name+' text GENERATED ALWAYS AS ('+extracted+') STORED'+(optional?'':' NOT NULL'));
      defs.push("CHECK(jsonb_typeof(payload->'"+key+"')='string'"+(optional?" OR NOT(payload ? '"+key+"') OR payload->'"+key+"'='null'::jsonb":'')+')');
    }
    if(spec.singleton)defs.push('CHECK(ordinal=0)');
    defs.push('PRIMARY KEY('+columns(spec.primary)+')',...(spec.unique??[]).map(u=>'UNIQUE('+columns(u)+')'),...(spec.foreign??[]).map(foreignSql));
    if(spec.table==='plan_receipt')defs.push("CHECK(operation_id ~ '^[0-9a-f]{32}$')","CHECK(request_hash ~ '^[0-9a-f]{64}$')","CHECK(plan_version ~ '^[0-9a-f]{64}$')");
    ddl.push('CREATE TABLE '+qualified(spec.table)+' ('+defs.join(',')+')');
  }
  for(const spec of LINK_TABLES)ddl.push('CREATE TABLE '+qualified(spec.table)+' (ordinal integer PRIMARY KEY CHECK(ordinal>=0),'+[...spec.definitions,...spec.foreign.map(foreignSql)].join(',')+')');
  // Index FK lookup paths and the main scoped offering/profile queries.
  // This is a candidate index inventory, not a measured performance claim.
  for(const spec of [...DOMAIN_TABLES,...LINK_TABLES]){
    const covered=new Set<string>();
    for(const f of spec.foreign??[]){
      const key=f[0].join(',');
      if(covered.has(key))continue;
      covered.add(key);
      ddl.push('CREATE INDEX '+spec.table+'_fk_'+covered.size+' ON '+qualified(spec.table)+'('+key+')');
    }
  }
  ddl.push('CREATE INDEX offering_term_campus_course ON '+qualified('offering')+'(term_id,campus_id,course_id)',
    'CREATE INDEX profile_cohort ON '+qualified('student_profile')+'(campus_id,major_id,entry_year_id)',
    'CREATE INDEX survey_term_major ON '+qualified('demand_survey')+'(term_id,major_id)',
    'CREATE INDEX response_survey_account ON '+qualified('demand_response')+'(survey_id,user_id)');
  ddl.push('REVOKE ALL ON SCHEMA '+SCHEMA+' FROM PUBLIC','REVOKE ALL ON ALL TABLES IN SCHEMA '+SCHEMA+' FROM PUBLIC');
  return ddl.join(';\n')+';\n';
}
