import type {Server} from 'node:http';

export const SHUTDOWN_DEADLINE_MS=15000;
type Listener=Pick<Server,'close'|'closeIdleConnections'|'closeAllConnections'>;
export type ShutdownOutcome='drained'|'failed'|'deadline';

/** Own the interval and its currently admitted task. Never overlap ticks or
 * admit another task after stop, including a queued microtask. */
export function createPeriodicTask(task:()=>Promise<unknown>,onFailure:()=>void,intervalMs=60000){
 let stopped=false,active:Promise<boolean>|undefined;
 function tick(){
  if(stopped||active)return active;
  const pending=Promise.resolve().then(()=>stopped?undefined:task())
    .then(()=>true,()=>{try{onFailure();}catch{/* reporting must not strand the task */}return false;});
  active=pending;
  void pending.then(()=>{if(active===pending)active=undefined;});
  return pending;
 }
 const timer=setInterval(()=>{void tick();},intervalMs);
 timer.unref();
 return {
  tick,
  stop():Promise<boolean>{stopped=true;clearInterval(timer);return active??Promise.resolve(true);},
 };
}

/** Close admission before draining the listener and known background task.
 * A deadline is failure, not a clean stop. The caller owns process exit. */
export function createRuntimeShutdown(server:Listener,stopBackground:()=>Promise<boolean>,deadlineMs=SHUTDOWN_DEADLINE_MS){
 let draining=false,completion:Promise<ShutdownOutcome>|undefined;
 function stop():Promise<ShutdownOutcome>{
  if(completion)return completion;
  draining=true;
  // Defer both actions to the same microtask, after the idempotent handle
  // is assigned. Middleware observes draining synchronously.
  completion=Promise.resolve().then(async()=>{
   let timer:ReturnType<typeof setTimeout>|undefined;
   const deadline=new Promise<ShutdownOutcome>(resolve=>{timer=setTimeout(()=>resolve('deadline'),deadlineMs);});
   const background=Promise.resolve().then(stopBackground);
   const listener=new Promise<boolean>(resolve=>{
    try{server.close(error=>resolve(!error));server.closeIdleConnections();}
    catch{resolve(false);}
   });
   const drained=Promise.allSettled([listener,background]).then<ShutdownOutcome>(results=>
    results.every(result=>result.status==='fulfilled'&&result.value===true)?'drained':'failed');
   try{
    const outcome=await Promise.race([drained,deadline]);
    if(outcome!=='drained'){try{server.closeAllConnections();}catch{/* best effort on failed stop */}}
    return outcome;
   }finally{if(timer!==undefined)clearTimeout(timer);}
  });
  return completion;
 }
 return {isDraining:()=>draining,stop};
}
