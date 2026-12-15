import React,{useEffect,useRef,useState} from 'react';
import {Eye,EyeOff,Check} from 'lucide-react';
import {createAuthSubmissionLock} from '../utils/auth-entry-input';
export function useAuthSubmission(){
 const lock=useRef(createAuthSubmissionLock());
 const [busy,setBusy]=useState(false);
 const begin=()=>{if(!lock.current.begin())return false;setBusy(true);return true;};
 const finish=()=>{lock.current.finish();setBusy(false);};
 return {busy,begin,finish,lock};
}
/** Focus on deliberate step changes, not initial page load. */
export function useAuthStepFocus(step:number,id:string){
 const previous=useRef(step);
 useEffect(()=>{if(previous.current===step)return;previous.current=step;document.getElementById(id)?.focus();},[step,id]);
}
export function AuthProgress({steps,current}:{steps:readonly string[];current:number}){
 return <ol className="vh-auth-progress mb-5 flex flex-wrap gap-2" aria-label="مراحل ورود و تأیید">
  {steps.map((step,i)=><li key={step} aria-current={i===current?'step':undefined} className="flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 text-xs font-bold dark:border-slate-700" data-completed={i<current}>
   <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 dark:bg-slate-800">{i<current?<Check size={13}/>: (i+1).toLocaleString('fa-IR')}</span><span>{step}</span>
  </li>)}
 </ol>;
}
type PasswordProps=Omit<React.InputHTMLAttributes<HTMLInputElement>,'type'|'id'> & {id:string;label:string};
export function AuthPasswordInput({id,label,disabled,className='',...props}:PasswordProps){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{if(disabled)setVisible(false);},[disabled]);
 return <div className="vh-auth-password relative min-w-0">
  <input {...props} id={id} type={visible&&!disabled?'text':'password'} disabled={disabled} dir="ltr" className={className+' pr-14'} style={{paddingRight:'3.5rem'}} spellCheck={false} autoCapitalize="none"/>
  <button type="button" disabled={disabled} aria-label={(visible?'پنهان کردن ':'نمایش ')+label} aria-pressed={visible} aria-controls={id}
   className="absolute inset-y-0 right-1 my-auto inline-flex h-11 min-w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
   onClick={()=>setVisible(value=>!value)}>{visible?<EyeOff size={19} aria-hidden="true"/>:<Eye size={19} aria-hidden="true"/>}</button>
 </div>;
}
export function AuthError({message,id='auth-form-error'}:{message:string;id?:string}){
 if(!message)return null;
 return <div id={id} role="alert" className="vh-auth-error mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium leading-7 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{message}</div>;
}

/** Associate local validation with the precise field; a server error is a
 * form-level message and never attributes an authentication failure to a field. */
export function authFieldErrorProps(field:string|null,id:string):Pick<React.InputHTMLAttributes<HTMLInputElement>,'aria-invalid'|'aria-describedby'>{
 return field===id?{'aria-invalid':true as const,'aria-describedby':'auth-form-error'}:{};
}
export function useAuthFeedback(){
 const [feedback,setFeedback]=useState<{message:string;field:string|null}>({message:'',field:null});
 const setError=(message:string)=>setFeedback({message,field:null});
 const rejectField=(field:string,message:string)=>setFeedback({message,field});
 const clearField=(field:string)=>setFeedback(previous=>previous.field===field?{message:'',field:null}:previous);
 useEffect(()=>{
  if(feedback.field)document.getElementById(feedback.field)?.focus();
 },[feedback]);
 return {error:feedback.message,setError,rejectField,clearField,fieldProps:(id:string)=>authFieldErrorProps(feedback.field,id)};
}
