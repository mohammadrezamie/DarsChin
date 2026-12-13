import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';

const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set BROWSER_QA_ROOT to isolated browser tooling.');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const mode=process.env.BROWSER_VIEWPORT||'desktop';
assert(['desktop','mobile'].includes(mode),'Unsupported viewport');
const temporary=await mkdtemp(path.join(tmpdir(),'darschin-schedule-receipt-'));
const dataDir=path.join(temporary,'data'),file=path.join(dataDir,'darschyn-db.json');
const output=path.resolve('browser-schedule-receipt-artifacts');
await mkdir(output,{recursive:true});
const report={viewport:mode,checks:[],pageErrorCount:0,success:false};
const env={...process.env,NODE_ENV:'production',HOST:'127.0.0.1',
  DARSCHYN_DATA_DIR:dataDir,DARSCHYN_REQUIRE_EXISTING_DB:'false',DARSCHYN_ACCESS_MODE:'multiuser',
  DARSCHYN_REGISTRATION_OTP_REQUIRED:'false',SMS_PROVIDER:'log',TURNSTILE_ENABLED:'false',
  JWT_SECRET:randomBytes(32).toString('hex'),ROOT_OWNER_MOBILE:'09999999999',
  ROOT_OWNER_PASSWORD:randomBytes(32).toString('hex'),ROOT_OWNER_RECOVERY_KEY:randomBytes(32).toString('hex')};
delete env.NIAZPARDAZ_API_KEY;
delete env.MOCK_OTP_CODE;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let server,browser,stage='startup',port,origin;
const contexts=[];
function pass(label){report.checks.push(label);console.log('PASS: '+label);}
const fixture=async()=>JSON.parse(await readFile(file,'utf8'));
async function start(){
  server=spawn(process.execPath,['dist/server.cjs'],{env:{...env,PORT:String(port)},stdio:'ignore'});
  for(let i=0;i<80;i++){
    if(server.exitCode!==null||server.signalCode!==null)throw Error('Isolated server stopped.');
    try{if((await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
    await delay(150);
  }
  throw Error('Isolated server unavailable');
}
async function stop(){
  const child=server;server=null;
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Isolated backend stop timed out'));},5000);
    child.once('exit',()=>{clearTimeout(timer);resolve();});
    child.once('error',()=>{clearTimeout(timer);reject(Error('Isolated backend stop failed'));});
    child.kill('SIGTERM');
  });
}
async function api(token,route,status=200,method='GET',body){
  const res=await fetch(origin+route,{method,signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const payload=await res.json();
  assert.equal(res.status,status,method+' '+route+': '+(payload.error||'unexpected response'));
  if(status<300)assert.equal(payload.success,true);
  return payload.data;
}

try{
  const listener=createServer();
  await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
  port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  origin='http://127.0.0.1:'+port;
  stage='initial server readiness';
  await start();
  stage='stop initial server before fixture setup';
  await stop();
  stage='disposable academic fixture';
  const data=await fixture();
  const chart=data.curricula.find(c=>c.status==='active'&&data.entryYears.some(y=>y.id===c.entryYearId&&y.active)&&
    data.curriculumCourses.some(cc=>cc.curriculumId===c.id&&cc.active!==false&&!cc.trackId&&data.courses.some(course=>course.id===cc.courseId&&course.active)));
  assert(chart,'Missing active synthetic chart');
  const courseId=data.curriculumCourses.find(cc=>cc.curriculumId===chart.id&&cc.active!==false&&!cc.trackId&&
    data.courses.some(course=>course.id===cc.courseId&&course.active)).courseId;
  const template=data.courses.find(course=>course.id===courseId);
  const termId=data.academicTerms.find(term=>term.active)?.id;
  assert(template&&termId);
  const scope={universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,
    majorId:chart.majorId,entryYearId:chart.entryYearId};
  const groups=['receipt-first','receipt-second','receipt-retained'];
  for(const [index,id] of groups.entries()){
    data.courses.push({...template,id,code:id,name:'Synthetic receipt course '+index,units:1,active:true,isExtraUnit:false});
    data.curriculumCourses.push({id:'assignment-'+id,curriculumId:chart.id,courseId:id,classification:'MAJOR_REQUIRED',
      suggestedSemester:1,active:true});
    data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,groupCode:'01',rawCourseCode:id,
      instructor:'Synthetic instructor',dayOfWeek:['شنبه','یکشنبه','دوشنبه'][index],startTime:'08:00',endTime:'09:00',
      examDate:['2026-04-10','2026-04-11','2026-04-12'][index]+'T08:00',capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  const userId='synthetic-receipt-student';
  data.users.push({id:userId,mobile:'09999999991',name:'Synthetic receipt student',roles:['student'],createdAt:new Date().toISOString()});
  await writeFile(file,JSON.stringify(data),{mode:0o600});
  env.DARSCHYN_REQUIRE_EXISTING_DB='true';
  await start();
  browser=await chromium.launch();
  const token=jwt.sign({id:userId,sv:0},env.JWT_SECRET,{expiresIn:'15m'});
  const planPath='/api/student/plan', retained='off-'+groups[2], wishlist=groups.slice(0,2);
  await api(token,'/api/student/profile',200,'PUT',{...scope,currentTermId:termId,isTrackSelected:false,desiredTrackIds:[]});
  await api(token,'/api/student/wishlist',200,'PUT',{courseIds:wishlist});
  await api(token,planPath,200,'PUT',{selectedOfferingIds:[retained],coursePriorities:wishlist});
  await api(token,'/api/student/journey',200,'PUT',{step:5});
  const baseline=await api(token,planPath);
  const context=await browser.newContext({viewport:mode==='mobile'?{width:390,height:844}:{width:1440,height:900},
    locale:'fa-IR',serviceWorkers:'block',reducedMotion:'reduce'});
  contexts.push(context);
  const outside=[],writes=[],receiptReads=[];
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    outside.push(new URL(route.request().url()).origin);return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',()=>{report.pageErrorCount++;});
  page.on('request',req=>{
    const route=new URL(req.url()).pathname;
    if(route.startsWith('/api/student/')&&req.method()!=='GET')writes.push([req.method(),route]);
    if(route.startsWith(planPath+'/receipts/')&&req.method()==='GET')receiptReads.push(route);
  });
  await page.addInitScript(testToken=>localStorage.setItem('darschyn_auth_token',testToken),token);
  await page.goto(origin+'/dashboard?tab=registration');
  const smart=page.getByRole('region',{name:'ساخت برنامهٔ پیشنهادی',exact:true});
  await smart.getByRole('button',{name:'پیشنهاد برنامه‌ها',exact:true}).click();
  const apply=smart.getByRole('button',{name:'اعمال این ترکیب در برنامه من',exact:true});
  await apply.waitFor();
  assert.deepEqual(writes,[]);
  assert.deepEqual(await api(token,planPath),baseline);
  pass('Generate is read-only and preserves the unrelated saved group');
  stage='commit once and withhold the response';
  let release,observe;
  const withheld=new Promise(resolve=>{release=resolve;});
  const committed=new Promise(resolve=>{observe=resolve;});
  let routeDone=Promise.resolve();
  const dropReceipt=route=>{
    if(route.request().method()!=='PUT')return route.fallback();
    routeDone=(async()=>{
      const response=await route.fetch({maxRetries:0});
      observe(response.status());
      await withheld;
      await route.abort('connectionreset');
    })();
    return routeDone;
  };
  await page.route('**'+planPath,dropReceipt);
  try{
    await apply.click();
    assert.equal(await Promise.race([committed,delay(8000).then(()=>null)]),200);
    const stored=await api(token,planPath);
    assert.deepEqual([...stored.selectedOfferingIds].sort(),groups.map(id=>'off-'+id).sort());
    assert.deepEqual(stored.wishlistCourseIds,baseline.wishlistCourseIds);
    assert.notEqual(stored.writeVersion,baseline.writeVersion);
    assert.equal(await apply.isDisabled(),true);
    stage='announce a pending apply without claiming the outcome';
    await smart.getByRole('status').filter({hasText:'در انتظار تأیید سرور برای ذخیرهٔ این ترکیب'}).waitFor();
    assert.equal(await smart.getByText('ترکیب پیشنهادی با بررسی سرور در برنامه ذخیره شد.',{exact:true}).count(),0);
    pass('A pending save is announced without claiming its outcome');
    release();
    stage='show unconfirmed status and reconcile without a second write';
    const reload=page.getByRole('alert').filter({hasText:'وضعیت نهایی برنامه قابل تأیید نیست'})
      .getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true});
    await reload.waitFor();
    await smart.getByRole('status').filter({hasText:'نتیجهٔ ذخیرهٔ این ترکیب تأیید نشد'}).waitFor();
    assert.equal(await smart.getByText('ترکیب ذخیره نشد',{exact:false}).count(),0);
    assert.equal(await smart.getByText('ترکیب پیشنهادی با بررسی سرور در برنامه ذخیره شد.',{exact:true}).count(),0);
    await reload.click();
    await page.getByRole('status').filter({hasText:'رسید عملیات قبلی در داده‌های فعلی سرور مشاهده شد'}).waitFor();
    assert.equal(receiptReads.length,1);
    assert.equal(await smart.getByText('نتیجهٔ ذخیرهٔ این ترکیب تأیید نشد',{exact:false}).count(),0);
    assert.deepEqual(writes,[['PUT',planPath]]);
    assert.deepEqual(await api(token,planPath),stored);
    pass('A missing response does not imply failure; reload reads the receipt and never replays the write');
  }finally{release();await routeDone;await page.unroute('**'+planPath,dropReceipt);}
  assert.deepEqual(outside,[]);
  assert.equal(report.pageErrorCount,0);
  report.success=true;
}catch(e){
  report.failedStage=stage;report.failure={name:e.name,message:e.message};
  console.error(stage,e.stack);process.exitCode=1;
}finally{
  for(const context of contexts)await context.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  await stop().catch(()=>{process.exitCode=1;});
  await rm(temporary,{recursive:true,force:true});
  await writeFile(path.join(output,'report-'+mode+'.json'),JSON.stringify(report,null,2)+'\n');
}
