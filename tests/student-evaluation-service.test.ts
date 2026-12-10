import {describe,expect,it} from 'vitest';
import {buildStudentEvaluation,type StudentEvaluationSource} from '../server/utils/student-evaluation';
import {calculateAcademicLimits} from '../server/utils/academic-limits';

function fixture(){
  const profile={userId:'a',universityId:'u',campusId:'camp',degreeLevelId:'degree',majorId:'major',entryYearId:'entry',currentTermId:'term',isTrackSelected:false,desiredTrackIds:[]};
  const courses=['basic','advanced'].map(id=>({id,code:id,name:id,category:'پایه',units:3,active:true}));
  return {studentProfiles:[profile],curricula:[{...profile,id:'chart',name:'chart',status:'active'}],
    curriculumCourses:courses.map(c=>({id:'link-'+c.id,curriculumId:'chart',courseId:c.id,classification:'MAJOR_REQUIRED',active:true,suggestedSemester:1})),
    courses,studentPassedCourses:[{id:'peer',userId:'b',courseId:'basic',grade:20}],
    academicTerms:[{id:'term',active:true,isCurrent:true,termNumber:1}],
    courseOfferings:[{id:'adv',courseId:'advanced',termId:'term',campusId:'camp',active:true},
      {id:'basic-group',courseId:'basic',termId:'term',campusId:'camp',active:true},{id:'foreign',courseId:'advanced',termId:'term',campusId:'other',active:true}],
    tracks:[],campuses:[],majors:[],
    academicRules:[{id:'rule',curriculumId:'chart',targetCourseId:'advanced',relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:'basic'}}],
    academicSettings:{normalMinUnits:12,normalMaxUnits:20,gpaBonusThreshold:17,gpaBonusMaxUnits:24,summerMinUnits:1,summerMaxUnits:8,finalSemesterMaxUnits:24,finalSemesterThresholdUnits:24,finalSemesterRuleEnabled:true},
  } as unknown as StudentEvaluationSource;
}
const ready=(source:StudentEvaluationSource,planned:string[]=[])=>{
  const result=buildStudentEvaluation('a',planned,source);
  if(result.status!=='ready')throw Error('expected ready');
  return result.data;
};
describe('shared academic evaluation and limits',()=>{
  it('uses only own history and scoped offerings; inferred final semester is not a prerequisite waiver',()=>{
    const result=ready(fixture());
    expect(result.report.results.map(row=>row.offeringId)).toEqual(['adv','basic-group']);
    expect(result.report.results[0].overallStatus).toBe('BLOCKED_PREREQUISITE');
    expect(result.academicLimits.isFinalSemester).toBe(true);
    expect(result.recommendations.map(row=>row.courseId)).toEqual(['basic']);
  });
  it('requires both explicit approval and enabled policy for prerequisite override',()=>{
    const s=fixture(),profile={...s.studentProfiles[0],isFinalSemesterOverride:true};
    expect(ready({...s,studentProfiles:[profile]}).report.results[0].overallStatus).toBe('AVAILABLE');
    expect(ready({...s,studentProfiles:[profile],academicSettings:{...s.academicSettings,finalSemesterRuleEnabled:false}}).report.results[0].overallStatus).toBe('BLOCKED_PREREQUISITE');
  });
  it('retains existing summer limit precedence and policy information',()=>{
    const s=fixture(),summer={...s,academicTerms:[{...s.academicTerms[0],termNumber:3 as const}]};
    const result=ready(summer);
    expect(result.academicLimits).toEqual(calculateAcademicLimits('a',summer));
    expect(result.academicLimits.effectiveMaxUnits).toBe(8);
    expect(result.academicLimits.passedUnits).toBe(0);
  });
  it('distinguishes no profile, ambiguous chart, missing chart and missing active term',()=>{
    const s=fixture();
    expect(buildStudentEvaluation('missing',[],s).status).toBe('missing-profile');
    expect(buildStudentEvaluation('a',[],{...s,curricula:[]}).status).toBe('missing-chart');
    expect(buildStudentEvaluation('a',[],{...s,curricula:[...s.curricula,{...s.curricula[0],id:'other'}]}).status).toBe('ambiguous-chart');
    expect(buildStudentEvaluation('a',[],{...s,academicTerms:[]}).status).toBe('missing-term');
  });
});
