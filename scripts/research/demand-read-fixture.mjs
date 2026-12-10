import {academicReadFixture} from './academic-read-fixture.mjs';

export function demandReadFixture(){
 const s=academicReadFixture();
 s.campuses.push({id:'other-demand-campus',universityId:'u'});
 const scope={campusId:'camp',degreeLevelId:'level',majorId:'major'};
 s.users.push(
   {id:'manager-a',roles:['admin'],permissions:['demand.manage'],demandScopes:[scope],sessionVersion:3},
   {id:'manager-b',roles:['admin'],permissions:['demand.manage'],demandScopes:[{...scope,campusId:'other-demand-campus'}]},
   {id:'export-only',roles:['admin'],permissions:['demand.export'],demandScopes:[scope]},
   {id:'stray-student',roles:['student'],permissions:['demand.manage'],demandScopes:[scope]},
   {id:'unverified-root',roles:['super-admin','admin'],permissions:['demand.manage'],demandScopes:[scope]});
 s.curriculumCourses[0].trackId=null;
 const survey={id:'demand-a',title:'Synthetic demand',description:'Synthetic',targetTermId:'term',
   universityId:'u',...scope,curriculumId:'chart',entryYearIds:['entry'],trackIds:[],
   courseIds:['course','prior'],recommendedMinimumByCourse:{course:2},status:'OPEN',
   questions:[{id:'choice',title:'Synthetic choice',kind:'single_choice',options:['yes','no'],required:false},
    {id:'text',title:'Synthetic private text',kind:'short_text',required:false}],
   createdBy:'manager-a',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'};
 s.demandSurveys=[survey,{...survey,id:'demand-b',title:'Synthetic second demand'},
   {...survey,id:'foreign-demand',campusId:'other-demand-campus',curriculumId:undefined},
   {...survey,id:'old-demand',targetTermId:'historical'},
   {...survey,id:'draft-demand',status:'DRAFT'}].map(row=>JSON.parse(JSON.stringify(row)));
 const response=(id,surveyId,userId,courses,opts={})=>({
   id,surveyId,userId,studentNumber:'PRIVATE_SYNTHETIC_NUMBER',anticipatedGraduation:'YES',
   courseIds:courses,answers:{choice:'yes',text:'PRIVATE_SYNTHETIC_FREE_TEXT'},
   snapshot:{studentName:'PRIVATE_SYNTHETIC_NAME',campusId:'camp',majorId:'major',entryYearId:'entry',isTrackSelected:false,curriculumId:'chart'},
   submittedAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',...opts});
 s.demandResponses=[
   response('a-first','demand-a','student-a',['course']),
   response('a-latest','demand-a','student-a',['prior'],{updatedAt:'2026-01-02T00:00:00Z'}),
   response('b-first','demand-a','student-b',[],{anticipatedGraduation:'NO'}),
   response('a-other','demand-b','student-a',['course']),
   response('b-other','demand-b','student-b',['prior'],{snapshot:{studentName:'PRIVATE_SYNTHETIC_NAME',campusId:'camp',majorId:'major',entryYearId:'entry',isTrackSelected:false}}),
   response('wrong-campus','demand-a','student-b',['course'],{snapshot:{studentName:'PRIVATE_SYNTHETIC_NAME',campusId:'other-demand-campus',majorId:'major',entryYearId:'entry',isTrackSelected:false}}),
   response('foreign','foreign-demand','student-b',['course'],{snapshot:{studentName:'PRIVATE_SYNTHETIC_NAME',campusId:'other-demand-campus',majorId:'major',entryYearId:'entry',isTrackSelected:false}}),
 ];
 return s;
}
