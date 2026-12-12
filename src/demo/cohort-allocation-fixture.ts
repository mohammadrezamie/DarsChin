import type {AllocationCourse} from '../domain/cohort-allocation';
export const intakeHeadcount=400;
const course=(id:string,name:string,count:number,day:string,examDay:number):AllocationCourse=>({id,name,groups:Array.from({length:count},(_,i)=>({
 id:id+'-'+(i+1),groupCode:String(i+1).padStart(2,'0'),instructor:'استاد نمونه '+(i+1),
 remainingSeats:100,sessions:[{day,start:String(8+i*2).padStart(2,'0')+':00',end:String(10+i*2).padStart(2,'0')+':00',mode:'physical'}],
 exam:{date:'1406/03/'+String(examDay).padStart(2,'0'),start:'09:00',end:'11:00'}
}))});
export const intakeCourses=[course('math','ریاضی ۱',5,'شنبه',1),course('physics','فیزیک ۱',5,'یکشنبه',2),course('programming','برنامه‌نویسی',5,'دوشنبه',3),course('economics','اقتصاد مهندسی',4,'سه‌شنبه',4),course('workshop','کارگاه برق',5,'چهارشنبه',5)];
