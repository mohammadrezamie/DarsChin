import { SNAPSHOT_INVENTORY } from '../../server/db/academic-reference-integrity.ts';

// Synthetic fixtures only. No path, DSN, environment secrets or live data.
export function syntheticSnapshot(){
  const data=Object.fromEntries(Object.entries(SNAPSHOT_INVENTORY).filter(([,kind])=>!kind.startsWith('optional')).map(([name,kind])=>[name,kind.endsWith('array')?[]:{}]));
  return Object.assign(data,{
    users:[{id:'student-a',name:'دانشجوی آزمایشی',password:'SYNTHETIC_VERIFIER',sessionVersion:3},{id:'student-b',roles:['student']}],
    universities:[{id:'u'}],provinces:[{id:'p'}],campuses:[{id:'camp',universityId:'u',provinceId:'p'}],
    degreeLevels:[{id:'level'}],majors:[{id:'major',degreeLevelId:'level'}],
    tracks:[{id:'track',majorId:'major'}],entryYears:[{id:'entry'}],
    academicTerms:[{id:'term'},{id:'historical'}],
    curricula:[{id:'chart',universityId:'u',campusId:'camp',degreeLevelId:'level',majorId:'major',entryYearId:'entry',version:'v1'}],
    courses:[{id:'course'},{id:'prior'}],
    curriculumCourses:[{id:'assignment',curriculumId:'chart',courseId:'course',trackId:'track'}],
    academicRules:[{id:'rule',curriculumId:'chart',targetCourseId:'course',expression:{type:'COURSE',courseId:'prior'}}],
    courseOfferings:[{id:'g1',termId:'term',campusId:'camp',courseId:'course'},{id:'g2',termId:'term',campusId:'camp',courseId:'course'}],
    studentProfiles:[{userId:'student-a',universityId:'u',campusId:'camp',degreeLevelId:'level',majorId:'major',entryYearId:'entry',curriculumId:'chart',currentTermId:'term'}],
    studentPassedCourses:[{id:'past',userId:'student-a',courseId:'prior',termId:'historical'}],
    studentPlans:[{id:'legacy-plan',userId:'student-a',termId:'term',updatedAt:'2026-01-02T03:04:05.123Z',selectedOfferingIds:['g2'],coursePriorities:{course:1},offeringPriorities:{course:['g2','g1']},writeVersion:'synthetic-nonce'},
      {id:'new-plan',userId:'student-b',termId:'term',updatedAt:'2026-01-02T03:04:05Z',selectedOfferingIds:[],coursePriorities:['course'],wishlistCourseIds:[],journeyStep:0}],
    studentPlanReceipts:[{userId:'student-a',termId:'term',operationId:'a'.repeat(32),requestHash:'b'.repeat(64),planVersion:'c'.repeat(64)}],
    demandSurveys:[{id:'survey',majorId:'major',targetTermId:'term',courseIds:['course']}],
    demandResponses:[{id:'response',surveyId:'survey',userId:'student-a',courseIds:['course'],snapshot:{campusId:'camp',majorId:'major',entryYearId:'entry'}}],
    importBatches:[{id:'batch',userId:'student-a',termId:'term'}],importRecords:[{id:'import',batchId:'batch',matchedCourseId:'course',rawData:{text:'ساعت ۱۰',optional:null}}],
    supportTickets:[{id:'ticket',userId:'student-a'}],supportMessages:[{id:'message',ticketId:'ticket',senderId:'student-b',content:'Synthetic message'}],
    auditLogs:[{id:'audit',details:{order:[2,1],optional:null}}],errorLogs:[{id:'error'}],bugReports:[{id:'bug'}],
    otpChallenges:[{id:'otp',value:'SYNTHETIC_OTP'}],captchaChallenges:[{id:'captcha'}],
    syncJobs:[{state:'legacy-without-id'}],syncSnapshots:[{snapshot:[1,2,3]}],
    academicSettings:{normalMaxUnits:20,decimal:17.125},
    demandMultiCohortDrafts:[],refreshSessions:[{digest:'d'.repeat(64),userId:'student-a',expiresAt:1800000000000,sessionVersion:3}],smsCampaigns:[{id:'synthetic-campaign',recipients:[]}],smsHistory:[{state:'synthetic'}],smsSettings:{apiKey:'SYNTHETIC_KEY'},
  });
}
