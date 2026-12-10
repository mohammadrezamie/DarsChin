import {syntheticSnapshot} from './snapshot-bridge-fixture.mjs';

export function academicReadFixture(){
  const s=syntheticSnapshot();
  Object.assign(s.academicTerms[0],{active:true,isCurrent:true});
  Object.assign(s.academicTerms[1],{active:false,isCurrent:false});
  Object.assign(s.curricula[0],{status:'active'});
  Object.assign(s.tracks[0],{active:true});
  Object.assign(s.studentProfiles[0],{isTrackSelected:false,desiredTrackIds:['track']});
  s.studentProfiles.push({...s.studentProfiles[0],userId:'student-b',isTrackSelected:true,selectedTrackId:'track'});
  Object.assign(s.courses[0],{name:'Synthetic course',code:'SYN1',category:'general',units:3,active:true});
  Object.assign(s.courses[1],{name:'Synthetic prerequisite',code:'SYN2',category:'general',units:2,active:true});
  Object.assign(s.curriculumCourses[0],{active:true,suggestedSemester:2});
  s.curriculumCourses.push({id:'assignment-prior',curriculumId:'chart',courseId:'prior',active:true,suggestedSemester:1});
  s.studentPassedCourses[0].grade=15;
  s.studentPassedCourses.push({id:'failed-peer',userId:'student-b',courseId:'prior',grade:8,status:'FAILED'});
  s.campuses.push({id:'other-campus',universityId:'u'});
  for(const row of s.courseOfferings)row.active=true;
  s.courseOfferings.push({id:'foreign',termId:'term',campusId:'other-campus',courseId:'course',active:true},
    {id:'old',termId:'historical',campusId:'camp',courseId:'course',active:true},
    {id:'inactive',termId:'term',campusId:'camp',courseId:'course',active:false});
  s.users.push({id:'no-profile',roles:['student']});
  return s;
}
