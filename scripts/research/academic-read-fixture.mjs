import {syntheticSnapshot} from './snapshot-bridge-fixture.mjs';

export function academicReadFixture(){
  const s=syntheticSnapshot();
  Object.assign(s.academicTerms[0],{active:true,isCurrent:true,termNumber:1});
  Object.assign(s.academicSettings,{normalMinUnits:12,normalMaxUnits:20,gpaBonusThreshold:17,gpaBonusMaxUnits:24,
    summerMinUnits:1,summerMaxUnits:8,finalSemesterMaxUnits:24,finalSemesterThresholdUnits:24,finalSemesterRuleEnabled:true});
  Object.assign(s.academicTerms[1],{active:false,isCurrent:false});
  Object.assign(s.curricula[0],{status:'active',name:'Synthetic chart'});
  Object.assign(s.tracks[0],{active:true,name:'Synthetic track'});
  Object.assign(s.studentProfiles[0],{isTrackSelected:false,desiredTrackIds:['track']});
  s.studentProfiles.push({...s.studentProfiles[0],userId:'student-b',isTrackSelected:true,selectedTrackId:'track'});
  Object.assign(s.courses[0],{name:'Synthetic course',code:'SYN1',category:'general',units:3,active:true});
  Object.assign(s.courses[1],{name:'Synthetic prerequisite',code:'SYN2',category:'general',units:2,active:true});
  Object.assign(s.curriculumCourses[0],{active:true,suggestedSemester:2,classification:'MAJOR_REQUIRED'});
  s.academicRules[0].relationshipType='PREREQUISITE';
  s.curriculumCourses.push({id:'assignment-prior',curriculumId:'chart',courseId:'prior',active:true,suggestedSemester:1,classification:'MAJOR_REQUIRED'});
  s.studentPassedCourses[0].grade=15;
  s.studentPassedCourses.push({id:'failed-peer',userId:'student-b',courseId:'prior',grade:8,status:'FAILED'});
  s.campuses.push({id:'other-campus',universityId:'u'});
  for(const row of s.courseOfferings)row.active=true;
  s.courseOfferings.push({id:'foreign',termId:'term',campusId:'other-campus',courseId:'course',active:true},
    {id:'old',termId:'historical',campusId:'camp',courseId:'course',active:true},
    {id:'inactive',termId:'term',campusId:'camp',courseId:'course',active:false});
  // A prerequisite outside the chart is still a real catalogue dependency.
  s.courses.push({id:'external-prereq',name:'External prerequisite',code:'EXT',units:1,category:'general',active:true},
    {id:'nonchart',name:'Other course',code:'OTHER',units:1,category:'general',active:true},
    {id:'unoffered-prereq',name:'Unoffered prerequisite',code:'UNOFF',units:1,category:'general',active:true});
  s.courseOfferings.push({id:'external-offering',courseId:'external-prereq',termId:'term',campusId:'camp',active:true},
    {id:'nonchart-offering',courseId:'nonchart',termId:'term',campusId:'camp',active:true});
  s.users.push({id:'no-profile',roles:['student']});
  return s;
}
