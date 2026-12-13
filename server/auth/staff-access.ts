import type {User} from '../../src/types';
/** Legacy accounts retain existing grants; new staff requests fail closed. */
export function staffAccessBlocked(user:Pick<User,'staffAccessRequest'>):boolean{
  return user.staffAccessRequest !== undefined && user.staffAccessRequest?.status !== 'approved';
}
export const staffAccessMessage=(user:Pick<User,'staffAccessRequest'>)=>
  user.staffAccessRequest?.status==='rejected'?'درخواست دسترسی شما تأیید نشده است. با مدیریت سامانه تماس بگیرید.':'درخواست دسترسی شما در انتظار بررسی مدیر ارشد است.';
