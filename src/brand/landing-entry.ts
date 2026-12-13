import type {User} from '../types';
import {adminWorkspaceAccess} from '../utils/admin-navigation';

type EducationTask='demand'|'curricula'|'offerings';
/** Presentation-only routing; real protected pages and APIs remain authoritative. */
export function landingEntry(demo:boolean,user:User|null,loading:boolean){
 const verified=loading?null:user;
 if(demo)return {start:'/demo/student',label:'شروع برنامه‌ریزی',account:'/login',accountLabel:'ورود',student:(tab:string)=>'/demo/student?tab='+tab,education:'/demo/admin',educationTask:(tab:EducationTask)=>'/demo/admin?tab='+tab};
 if(verified?.mustChangePassword)return {start:'/first-login',label:'تکمیل ورود',account:'/first-login',accountLabel:'تکمیل ورود',student:(_tab:string)=>'/first-login',education:'/first-login',educationTask:(_tab:EducationTask)=>null};
 const access=adminWorkspaceAccess(verified),admin=access.isAdmin;
 const student=!!verified?.roles.includes('student');
 const workspace=admin?'/admin':student?'/dashboard':null;
 const account=workspace||'/login';
 return {start:workspace||'/register',label:workspace?'ورود به میز کار':'شروع برنامه‌ریزی',account,accountLabel:workspace?'میز کار':'ورود',
  student:(tab:string)=>student?'/dashboard?tab='+tab:admin?'/admin':'/register',education:admin?(access.demandOnly?'/admin?tab=demand':'/admin'):'/login',
  educationTask:(tab:EducationTask)=>access.hasFullPanel||(access.demandOnly&&tab==='demand')?'/admin?tab='+tab:null};
}
