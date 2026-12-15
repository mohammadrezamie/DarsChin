import type {DepartmentScope,DepartmentCourse,TeachingResource,DraftSection} from '../domain/department-offering-planner';
export const demoScope:DepartmentScope={universityId:'fixture-university',campusId:'fixture-campus',degreeLevelId:'fixture-bachelor',majorId:'fixture-ee',termId:'fixture-next'};
export const demoDepartmentCourses:DepartmentCourse[]=[
 {id:'circuits',name:'مدارهای الکتریکی',kind:'department',ownerMajorId:'fixture-ee',degreeLevelId:'fixture-bachelor',credits:3,demand:56,requiredSections:2},
 {id:'signals',name:'سیگنال‌ها و سیستم‌ها',kind:'department',ownerMajorId:'fixture-ee',degreeLevelId:'fixture-bachelor',credits:3,demand:35,requiredSections:1},
 {id:'lab',name:'آزمایشگاه مدار',kind:'department',ownerMajorId:'fixture-ee',degreeLevelId:'fixture-bachelor',credits:1,demand:null},
 {id:'general',name:'درس عمومی نمونه',kind:'general',ownerMajorId:'fixture-ee',degreeLevelId:'fixture-bachelor',credits:2,demand:80},
];
const availability=[{day:'شنبه',start:'08:00',end:'16:00'},{day:'دوشنبه',start:'08:00',end:'16:00'}];
export const demoTeachingResources:TeachingResource[]=[
 {id:'a',name:'استاد نمونه الف',role:'faculty',mayLead:true,eligibleCourseIds:['circuits','signals'],availability,commitments:[],maxWeeklyMinutes:360},
 {id:'b',name:'استاد نمونه ب',role:'visiting',mayLead:true,eligibleCourseIds:['signals','lab'],availability,commitments:[{day:'دوشنبه',start:'10:00',end:'11:00'}],maxWeeklyMinutes:300},
 {id:'ta',name:'دستیار نمونه',role:'assistant',mayLead:false,eligibleCourseIds:['lab'],availability,commitments:[],maxWeeklyMinutes:180},
];
export const demoSections:DraftSection[]=[
 {id:'s1',courseId:'circuits',instructorId:'a',capacity:30,sessions:[{day:'شنبه',start:'08:00',end:'10:00'}]},
 {id:'s2',courseId:'signals',instructorId:'b',capacity:35,sessions:[{day:'شنبه',start:'08:00',end:'10:00'}]},
];

// Explicit synthetic section templates; credits never determine teaching minutes.
import type {SectionTemplate} from '../domain/department-offering-suggestions';
export const demoSectionTemplates:SectionTemplate[]=[{courseId:'circuits',capacity:30,sessionDurations:[60,60],distinctDays:true},{courseId:'signals',capacity:35,sessionMinutes:120}];

// Deliberately separate synthetic rule profile. Verified means accepted within
// this fixture only; no institutional approval or inference from actual credits.
export const demoFixedSectionTemplates:SectionTemplate[]=['circuits','signals'].map(courseId=>({courseId,capacity:courseId==='circuits'?30:35,sessionMinutes:150,fixedSlotRule:{days:['شنبه','دوشنبه'],rule:{credits:3,minutesPerCredit:50,start:'08:00',end:'18:30',breakRule:{kind:'interval',start:'12:10',end:'12:40'},verified:true}}}));
