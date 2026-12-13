import {afterEach,describe,expect,it,vi} from 'vitest';
import type {Server} from 'node:http';
import {createPeriodicTask,createRuntimeShutdown,SHUTDOWN_DEADLINE_MS} from '../server/runtime/lifecycle';
const deferred=<T,>()=>{let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};};
function listener(){
 let finish:((error?:Error)=>void)|undefined;
 const close=vi.fn((callback?:(error?:Error)=>void)=>{finish=callback;return server;});
 const server={close,closeIdleConnections:vi.fn(),closeAllConnections:vi.fn()} as unknown as Pick<Server,'close'|'closeIdleConnections'|'closeAllConnections'>;
 return {server,close,finish:(error?:Error)=>finish?.(error)};
}
afterEach(()=>vi.useRealTimers());
describe('periodic background work lifecycle',()=>{
 it('prevents overlap, waits for admitted work, and refuses all later ticks',async()=>{
  vi.useFakeTimers();
  const work=deferred<void>(),task=vi.fn(()=>work.promise),failure=vi.fn();
  const job=createPeriodicTask(task,failure,100);
  await vi.advanceTimersByTimeAsync(100);expect(task).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(300);expect(task).toHaveBeenCalledTimes(1);
  const stopped=job.stop();let done=false;void stopped.then(()=>{done=true;});
  await Promise.resolve();expect(done).toBe(false);
  work.resolve();expect(await stopped).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);expect(job.tick()).toBeUndefined();expect(task).toHaveBeenCalledTimes(1);
  expect(failure).not.toHaveBeenCalled();
 });
 it('does not execute a queued tick after synchronous stop',async()=>{
  const task=vi.fn(async()=>{}),job=createPeriodicTask(task,vi.fn());
  void job.tick();expect(await job.stop()).toBe(true);expect(task).not.toHaveBeenCalled();
 });
 it('reports background failure without leaking the error or preventing stop',async()=>{
  const failure=vi.fn(),job=createPeriodicTask(async()=>{throw Error('private synthetic marker');},failure);
  const active=job.tick();await Promise.resolve();
  expect(await job.stop()).toBe(false);expect(await active).toBe(false);
  expect(failure).toHaveBeenCalledExactlyOnceWith();
 });
});
describe('bounded runtime shutdown',()=>{
 it('closes admission immediately, drains listener and background, and is idempotent',async()=>{
  const http=listener(),background=deferred<boolean>(),stopBackground=vi.fn(()=>background.promise);
  const lifecycle=createRuntimeShutdown(http.server,stopBackground);
  expect(lifecycle.isDraining()).toBe(false);
  const first=lifecycle.stop();expect(lifecycle.isDraining()).toBe(true);
  expect(lifecycle.stop()).toBe(first);
  await Promise.resolve();await Promise.resolve();
  expect(http.close).toHaveBeenCalledTimes(1);expect(http.server.closeIdleConnections).toHaveBeenCalledTimes(1);
  expect(stopBackground).toHaveBeenCalledTimes(1);
  let done=false;void first.then(()=>{done=true;});http.finish();
  await Promise.resolve();expect(done).toBe(false);
  background.resolve(true);expect(await first).toBe('drained');
  expect(http.server.closeAllConnections).not.toHaveBeenCalled();
 });
 it('fails closed at the deadline and does not report a successful drain',async()=>{
  vi.useFakeTimers();
  const http=listener(),background=deferred<boolean>();
  const lifecycle=createRuntimeShutdown(http.server,()=>background.promise,100);
  const result=lifecycle.stop();
  await vi.advanceTimersByTimeAsync(99);expect(http.server.closeAllConnections).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);expect(await result).toBe('deadline');
  expect(http.server.closeAllConnections).toHaveBeenCalledTimes(1);
  http.finish();background.resolve(true);expect(await lifecycle.stop()).toBe('deadline');
 });
 it('does not report success when listener or admitted work fails',async()=>{
  for(const backgroundOK of [true,false]){
   const http=listener(),lifecycle=createRuntimeShutdown(http.server,async()=>backgroundOK);
   const result=lifecycle.stop();await Promise.resolve();
   http.finish(backgroundOK?Error('synthetic close error'):undefined);
   expect(await result).toBe('failed');expect(http.server.closeAllConnections).toHaveBeenCalledTimes(1);
  }
  expect(SHUTDOWN_DEADLINE_MS).toBeLessThan(20000);
 });
});
