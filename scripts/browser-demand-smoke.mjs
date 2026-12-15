import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set BROWSER_QA_ROOT to isolated browser tooling.');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const mode=process.env.BROWSER_VIEWPORT||'desktop';
assert(['desktop','mobile'].includes(mode),'Unsupported viewport');
const temporary=await mkdtemp(path.join(tmpdir(),'darschin-demand-browser-'));
const dataDir=path.join(temporary,'data'),file=path.join(dataDir,'darschyn-db.json');
const output=path.resolve('browser-demand-artifacts');
await mkdir(output,{recursive:true});
const report={viewport:mode,checks:[],pageErrorCount:0,success:false};
const password=randomBytes(32).toString('hex');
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
  if(route.startsWith('/api/demand/'))assert.match(res.headers.get('cache-control')||'',/no-store/);
  const payload=await res.json();
  assert.equal(res.status,status,method+' '+route+': '+(payload.error||'unexpected response'));
  if(status<300)assert.equal(payload.success,true);
  return payload.data;
}
async function login(account, entryPath='/login'){
  const context=await browser.newContext({viewport:mode==='mobile'?{width:390,height:844}:{width:1440,height:900},
    deviceScaleFactor:1,hasTouch:mode==='mobile',locale:'fa-IR',timezoneId:'UTC',serviceWorkers:'block',reducedMotion:'reduce'});
  contexts.push(context);
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror',()=>{report.pageErrorCount++;});
  await page.goto(origin+entryPath);
  await page.waitForURL(origin+'/login');
  await page.getByPlaceholder('09123456789',{exact:true}).fill(account.mobile);
  const upcoming=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/otp/captcha/generate'&&
    new URL(r.url()).searchParams.get('action')==='login');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  const response=await upcoming;
  assert.equal(response.status(),200);
  const id=(await response.json()).data.id;
  const captcha=(await fixture()).captchaChallenges.find(row=>row.id===id&&row.action==='login');
  assert(captcha&&typeof captcha.value==='string');
  await page.locator('input[type="password"]').fill(password);
  await page.getByPlaceholder('کد امنیتی',{exact:true}).fill(captcha.value);
  const posted=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');
  await page.locator('form').getByRole('button',{name:'ورود',exact:true}).click();
  assert.equal((await posted).status(),200);
  await page.waitForURL(account.roles.includes('admin')?/\/admin(?:\?|$)/:/\/dashboard(?:\?|$)/);
  await page.waitForFunction(()=>!!localStorage.getItem('darschyn_auth_token'));
  const token=await page.evaluate(()=>localStorage.getItem('darschyn_auth_token'));
  return {page,token};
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
  const electiveId='browser-demand-track-elective',requiredId='browser-demand-track-required';
  const electiveName='Synthetic track elective کامپیوتر';
  const trackId='browser-demand-track';
  const template=data.courses.find(c=>c.id===courseId);
  data.tracks.push({id:trackId,majorId:chart.majorId,name:'Synthetic survey track',code:'QA-TRACK',active:true});
  for(const [id,name,classification] of [
    [electiveId,electiveName,'TRACK_ELECTIVE'],
    [requiredId,'Synthetic track requirement','TRACK_REQUIRED'],
  ]){
    data.courses.push({...template,id,name,code:id===electiveId?'QA-42':id});
    data.curriculumCourses.push({id:'assignment-'+id,curriculumId:chart.id,courseId:id,
      classification,trackId,suggestedSemester:4,active:true});
  }
  const termId=data.academicTerms.find(t=>t.active)?.id;
  assert(termId);
  const preflightYear={id:'browser-demand-preflight-year',year:Math.max(...data.entryYears.map(y=>y.year))+1,active:true};
  const preflightChart={...chart,id:'browser-demand-preflight-chart',entryYearId:preflightYear.id};
  data.entryYears.push(preflightYear);data.curricula.push(preflightChart);
  data.curriculumCourses.push({id:'browser-demand-preflight-assignment',curriculumId:preflightChart.id,courseId,
    classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
  const importAlternateTermId='browser-import-alternate-term';
  const ambiguousTermId='browser-demand-ambiguous-term';
  const unavailableDraftId='browser-demand-unavailable-term';
  const unavailableTitle='Synthetic demand term repair';
  const termTemplate=data.academicTerms.find(row=>row.id===termId);
  data.academicTerms.push({...termTemplate,id:importAlternateTermId,name:'Synthetic later import term',isCurrent:false});
  data.academicTerms.unshift(
    {...termTemplate,id:ambiguousTermId,name:'Synthetic duplicate active term',isCurrent:false},
    {...termTemplate,id:ambiguousTermId,name:'Synthetic duplicate inactive term',isCurrent:false,active:false},
  );
  const scope={universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,
    majorId:chart.majorId,entryYearId:chart.entryYearId};
  const plannerCourseId='browser-plan-recovery-course', plannerOfferingId='browser-plan-recovery-offering';
  const plannerCourseName='Synthetic planner recovery course کیفیت‌سنجی';
  data.courses.push({...template,id:plannerCourseId,name:plannerCourseName,code:'QA-PLAN-01',units:1});
  data.curriculumCourses.push({id:'planner-qa-assignment',curriculumId:chart.id,courseId:plannerCourseId,
    classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
  data.courseOfferings.push({id:plannerOfferingId,termId,campusId:chart.campusId,courseId:plannerCourseId,
    groupCode:'QA-PLAN',instructor:'Synthetic planner teacher',dayOfWeek:'سه‌شنبه',startTime:'08:00',endTime:'09:00',
    examDate:'۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰',
    capacity:30,enrolledCount:0,source:'manual',active:true});
  const attendanceCourses = [
    {id:'browser-attendance-same',day:'سه‌شنبه',name:'Synthetic same-day section',examDate:'2026-04-10T09:00'},
    {id:'browser-attendance-other',day:'چهارشنبه',name:'Synthetic second-day section',examDate:'2026-04-11T09:00'},
  ];
  for (const {id,day,name,examDate} of attendanceCourses) {
    data.courses.push({...template,id,name,code:id,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,
      groupCode:id,instructor:'Synthetic attendance teacher',dayOfWeek:day,startTime:'10:00',endTime:'11:00',examDate,
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  const coReqCourses=[
    {id:'browser-coreq-lab', name:'Synthetic linked lab', start:'08:00', end:'09:00'},
    {id:'browser-coreq-theory', name:'Synthetic companion theory', start:'09:00', end:'10:00'},
  ];
  for (const {id,name,start,end} of coReqCourses) {
    data.courses.push({...template,id,name,code:id,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,
      groupCode:id,instructor:'Synthetic co-requisite teacher',dayOfWeek:'سه‌شنبه',startTime:start,endTime:end,
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  data.academicRules.push({id:'browser-coreq-link',curriculumId:chart.id,targetCourseId:coReqCourses[0].id,
    relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:coReqCourses[1].id}});
  const retakeCourses=[
    {id:'browser-retake-dependent', name:'Synthetic retake dependent', start:'11:00', end:'12:00'},
    {id:'browser-retake-prerequisite', name:'Synthetic retake prerequisite', start:'12:00', end:'13:00'},
  ];
  for (const {id,name,start,end} of retakeCourses) {
    data.courses.push({...template,id,name,code:id,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,
      groupCode:id,instructor:'Synthetic retake teacher',dayOfWeek:'سه‌شنبه',startTime:start,endTime:end,
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  data.academicRules.push({id:'browser-retake-link',curriculumId:chart.id,targetCourseId:retakeCourses[0].id,
    relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:retakeCourses[1].id}});
  const offGridCourses=[
    {id:'browser-offgrid-early',name:'Synthetic early class',day:'شنبه',start:'06:45',end:'09:00'},
    {id:'browser-offgrid-invalid',name:'Synthetic invalid class interval',day:'جمعه',start:'12:00',end:'10:00'},
    {id:'browser-offgrid-missing',name:'Synthetic incomplete class interval',day:'دوشنبه',start:'15:45',end:''},
  ];
  for (const {id,name,day,start,end} of offGridCourses) {
    data.courses.push({...template,id,name,code:id,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,
      groupCode:id,instructor:'Synthetic timetable teacher',dayOfWeek:day,startTime:start,endTime:end,
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  const examCases=[
    ['verified','Verified start QA','شنبه','۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰'],
    ['reversed','Reversed range QA','یکشنبه','2026-04-10 09:00 - 08:59'],
    ['equal','Equal range QA','دوشنبه','۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۰۹:۰۰'],
    ['confirmed','Confirmed overlap QA','چهارشنبه','2026-04-10 10:00 - 11:00'],
    ['adjacent','Verified adjacent exam QA','جمعه','2026-04-10 10:30 - 11:00'],
  ];
  const examOfferingId=suffix=>'off-browser-exam-'+suffix;
  for(const [suffix,name,dayOfWeek,examDate] of examCases){
    const id='browser-exam-'+suffix;
    data.courses.push({...template,id,name,code:id,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    data.courseOfferings.push({id:examOfferingId(suffix),termId,campusId:chart.campusId,courseId:id,
      groupCode:suffix,instructor:'Synthetic QA',dayOfWeek,startTime:'08:00',endTime:'09:00',examDate,
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  const queueCourses=[
    {id:'browser-queue-target',name:'Synthetic queue dependent course',dayOfWeek:'شنبه'},
    {id:'browser-queue-pending',name:'Synthetic queue course without a group',dayOfWeek:null},
    {id:'browser-queue-independent',name:'Synthetic queue independent course',dayOfWeek:'یکشنبه'},
    {id:'browser-queue-corequisite',name:'Synthetic queue corequisite',dayOfWeek:'دوشنبه'},
  ];
  for(const [index,{id,name,dayOfWeek}] of queueCourses.entries()){
    const code='QAQUEUE'+(index+1);
    data.courses.push({...template,id,name,code,units:1});
    data.curriculumCourses.push({id:'assigned-'+id,curriculumId:chart.id,courseId:id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    if(dayOfWeek)data.courseOfferings.push({id:'off-'+id,termId,campusId:chart.campusId,courseId:id,
      groupCode:'0'+(index+1),rawCourseCode:code,instructor:'Synthetic queue teacher',
      dayOfWeek,startTime:'11:00',endTime:'12:00',
      ...(id==='browser-queue-independent'?{examDate:'2026-04-10 09:00 - 10:00'}:{}),
      ...(id==='browser-queue-target'?{examDate:'2026-04-10T08:00'}:{}),
      capacity:30,enrolledCount:0,source:'manual',active:true});
  }
  data.academicRules.push({id:'browser-queue-corequisite-rule',curriculumId:chart.id,
    targetCourseId:queueCourses[0].id,relationshipType:'COREQUISITE',
    expression:{type:'COURSE',courseId:queueCourses[3].id}});

  const accounts=[
    {id:'browser-demand-first',mobile:'09999999991',name:'Synthetic student one',roles:['student']},
    {id:'browser-demand-second',mobile:'09999999992',name:'Synthetic student two',roles:['student']},
    {id:'browser-demand-other',mobile:'09999999993',name:'Synthetic other cohort',roles:['student']},
    {id:'browser-demand-manager',mobile:'09999999994',name:'Synthetic scoped manager',roles:['admin'],
      permissions:['demand.manage'],demandScopes:[{campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId}]},
    {id:'browser-demand-exporter',mobile:'09999999995',name:'Synthetic personal report manager',roles:['admin'],
      permissions:['demand.manage','demand.export'],
      demandScopes:[{campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId}]},
  ];
  const chartAdminFixture={id:'browser-chart-admin',mobile:'09999999996',name:'Synthetic chart manager',roles:['admin'],permissions:['admin.panel.access','curriculum.manage','system.settings.manage','prerequisite.manage']};
  const chartOnlyFixture={id:'browser-chart-only',mobile:'09999999997',name:'Synthetic chart-only manager',roles:['admin'],permissions:['admin.panel.access','curriculum.manage']};
  const chartReaderFixture={id:'browser-chart-reader',mobile:'09999999998',name:'Synthetic chart reader',roles:['admin'],permissions:['admin.panel.access']};
  for(const account of [...accounts,chartAdminFixture,chartOnlyFixture,chartReaderFixture]){
    assert(!data.users.some(u=>u.id===account.id||u.mobile===account.mobile));
    data.users.push({...account,password:bcrypt.hashSync(password,10),createdAt:new Date().toISOString()});
  }
  const fixtureTime=new Date().toISOString();
  data.demandSurveys.push({...scope,id:unavailableDraftId,title:unavailableTitle,status:'DRAFT',
    description:'Synthetic repair fixture',targetTermId:ambiguousTermId,curriculumId:chart.id,
    entryYearIds:[chart.entryYearId],trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{},
    questions:[],createdBy:'browser-demand-manager',createdAt:fixtureTime,updatedAt:fixtureTime});
  await writeFile(file,JSON.stringify(data),{mode:0o600});
  env.DARSCHYN_REQUIRE_EXISTING_DB='true';
  await start();
  browser=await chromium.launch({headless:true});
  stage='independent authenticated contexts';
  const [first,second,other,manager,exporter]=await (async()=>{
    const result=[];
    // Sequential login avoids global/IP CAPTCHA limits and fixture-write races.
    for(const account of accounts)result.push(await login(account));
    return result;
  })();
  pass('Five independent real browser identities authenticate');
  stage='production demo routes are disabled by default for every identity';
  const demoAdminRoute='/demo/admin?tab=demand';
  const anonymous=await browser.newContext({serviceWorkers:'block'});
  contexts.push(anonymous);
  await anonymous.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const anonymousPage=await anonymous.newPage();
  for(const page of [anonymousPage,first.page,manager.page]){
    await page.goto(origin+demoAdminRoute);
    await page.waitForURL(origin+'/');
    assert.equal(await page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}).count(),0);
    assert.equal(await page.locator('a[href^="/demo"]').count(),0);
  }
  pass('Production rejects direct demo routes for anonymous, student and authorized manager sessions');
  stage='student profiles and manager draft';
  const profile={...scope,currentTermId:termId,isTrackSelected:false,desiredTrackIds:[]};
  await api(first.token,'/api/student/profile',200,'PUT',profile);
  await api(second.token,'/api/student/profile',200,'PUT',{...profile,isTrackSelected:true,selectedTrackId:trackId});
  stage='new student saves explicitly selected academic scope';
  const studentProfile='/api/student/profile';
  const editProfile=(page)=>page.getByRole('button',{name:'پروندهٔ تحصیلی',exact:true});
  const profileDialog=(page)=>page.getByRole('dialog',{name:'تنظیمات پروندهٔ تحصیلی',exact:true});
  const closeProfile=(dialog)=>dialog.getByRole('button',{name:'بستن تنظیمات پروندهٔ تحصیلی',exact:true});
  assert.equal((await api(other.token,studentProfile)).profile,null);
  await other.page.goto(origin+'/dashboard?tab=demand');
  const firstProfileDialog=profileDialog(other.page);
  await editProfile(other.page).click();
  await firstProfileDialog.waitFor();
  await firstProfileDialog.locator('#selectProfileCampus').selectOption(scope.campusId);
  await firstProfileDialog.locator('#selectProfileDegree').selectOption(scope.degreeLevelId);
  await firstProfileDialog.locator('#selectProfileMajor').selectOption(scope.majorId);
  await firstProfileDialog.locator('#selectProfileEntryYear').selectOption(preflightYear.id);
  await firstProfileDialog.locator('#selectProfileCurrentTerm').selectOption(termId);
  const createdProfile=other.page.waitForResponse(r=>new URL(r.url()).pathname===studentProfile&&r.request().method()==='PUT',{timeout:6000});
  await firstProfileDialog.locator('#btnSaveAcademicProfile').click();
  assert.equal((await createdProfile).status(),200);
  await firstProfileDialog.waitFor({state:'hidden'});
  const persistedProfile=(await api(other.token,studentProfile)).profile;
  assert.equal(persistedProfile.universityId,scope.universityId);
  assert.equal(persistedProfile.campusId,scope.campusId);
  assert.equal(persistedProfile.majorId,scope.majorId);
  assert.equal(persistedProfile.entryYearId,preflightYear.id);
  assert.equal(persistedProfile.currentTermId,termId);
  pass('A new student can complete onboarding using the university of the selected campus');
  stage='authenticated student upload preserves leading tab through the real review API';
  const importPage=other.page;
  const importTitle='Synthetic first row without a course code';
  const importPayload='\uFEFF\t'+importTitle+'\t71\tSynthetic teacher\tشنبه\t۰۸:۰۰ - ۱۰:۰۰\t30\t\r\n'+
    'QA-UNKNOWN\tSynthetic second row\t72\tSynthetic teacher\tیکشنبه\t۰۹:۰۰ - ۱۱:۰۰\t24';
  const importBefore=await fixture();
  await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
  const importDialog=importPage.getByRole('dialog',{name:'ورود دروس ارائه‌شده',exact:true});
  await importDialog.locator('input[type=file]').setInputFiles({
    name:'headerless-real-api.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(importPayload),
  });
  const uploaded=importPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/imports/process'&&r.request().method()==='POST');
  await importDialog.getByRole('button',{name:'شروع اعتبارسنجی و تطبیق دروس',exact:true}).click();
  const uploadResponse=await uploaded;
  assert.equal(uploadResponse.status(),200);
  const reviewResult=(await uploadResponse.json()).data;
  assert.equal(reviewResult.createdOfferingsCount,0);
  assert.equal(reviewResult.requiresReview,true);
  await importDialog.getByText('کل رکوردهای شناسایی‌شده',{exact:true}).waitFor();
  const importRows=importDialog.locator('tbody tr');
  assert.equal(await importRows.count(),2);
  assert.deepEqual((await importRows.first().getByRole('cell').allTextContents()).slice(0,3),['---',importTitle,'71']);
  assert.deepEqual((await importRows.last().getByRole('cell').allTextContents()).slice(0,3),['QA-UNKNOWN','Synthetic second row','72']);
  const reopened=await api(other.token,'/api/imports/batches/'+reviewResult.batch.id);
  assert.deepEqual(reopened.records.map(({rawData,status})=>[rawData.courseCode,rawData.group,status]),[
    ['', '71', 'NEEDS_REVIEW'], ['QA-UNKNOWN','72','NEEDS_REVIEW'],
  ]);
  assert.equal(reopened.records[0].rawData.startTime,'۰۸:۰۰');
  const importAfter=await fixture();
  assert.equal(importAfter.importBatches.length,importBefore.importBatches.length+1);
  assert.deepEqual(importAfter.courseOfferings,importBefore.courseOfferings);
  assert.deepEqual(importAfter.studentPlans,importBefore.studentPlans);
  await importDialog.getByRole('button',{name:'بستن پنجره واردکردن فایل',exact:true}).click();
  await importDialog.waitFor({state:'hidden'});
  pass('Authenticated upload stages both TSV rows with their exact identity columns and changes no official offering or plan');
  {
    stage='student recovers one staged upload by reading the queue after its response is lost';
    await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
    await importDialog.getByRole('button',{name:'بارگذاری فایل دیگر',exact:true}).click();
    const raw='RECOVERY-SYNTH,Recovery sample,73';
    await importDialog.locator('textarea').fill(raw);
    const reviewWrites='/api/imports/process',reviewReads='/api/imports/operations/';
    let operationId='',writes=0,reads=0,mode='unavailable';
    const writeMatcher=url=>url.origin===origin&&url.pathname===reviewWrites;
    const readMatcher=url=>url.origin===origin&&url.pathname.startsWith(reviewReads);
    const lostReview=async route=>{
      operationId=route.request().postDataJSON().requestId;
      assert.equal(route.request().postDataJSON().payload,raw);
      const committed=await route.fetch();
      assert.equal(committed.status(),200);
      await route.abort('failed');
    };
    const lookup=async route=>{
      reads++;
      assert.equal(new URL(route.request().url()).pathname,reviewReads+operationId);
      if(mode==='unavailable')await route.fulfill({status:503,json:{success:false}});
      else if(mode==='wrong')await route.fulfill({status:200,json:{success:true,data:{outcome:'NOT_OBSERVED',requestId:'another'}}});
      else await route.continue();
    };
    const countUpload=request=>{if(request.method()==='POST'&&writeMatcher(new URL(request.url())))writes++;};
    importPage.on('request',countUpload);
    const reviewBaseline=await fixture();
    await importPage.route(writeMatcher,lostReview,{times:1});
    await importPage.route(readMatcher,lookup);
    try{
      await importDialog.getByRole('button',{name:'شروع اعتبارسنجی و تطبیق دروس',exact:true}).click();
      const verify=importDialog.getByRole('button',{name:'بررسی صف تطبیق',exact:true});
      const retry=importDialog.getByRole('button',{name:'ارسال دوبارهٔ همین فایل',exact:true});
      await verify.waitFor();assert.equal(await retry.count(),0);
      for(const result of ['unavailable','wrong']){
        mode=result;
        const read=importPage.waitForResponse(r=>readMatcher(new URL(r.url())));
        await verify.click();await read;await importDialog.getByText('وضعیت صف هنوز قابل بررسی نیست.',{exact:false}).waitFor();
        assert.equal(await retry.count(),0);
        assert.equal(writes,1);
      }
      await importDialog.getByRole('button',{name:'بستن پنجره واردکردن فایل',exact:true}).click();
      await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
      await verify.waitFor();
      mode='real';
      await verify.click();
      await importDialog.getByText('کل رکوردهای شناسایی‌شده',{exact:true}).waitFor();
      assert.equal(reads,3);
      assert.equal(writes,1);
      assert.match(await importDialog.locator('tbody').innerText(),/RECOVERY-SYNTH/);
      const recovered=await fixture();
      assert.equal(recovered.importBatches.length,reviewBaseline.importBatches.length+1);
      assert.deepEqual(recovered.courseOfferings,reviewBaseline.courseOfferings);
      assert.deepEqual(recovered.studentPlans,reviewBaseline.studentPlans);
    }finally{await importPage.unroute(readMatcher,lookup);importPage.off('request',countUpload);}
    await importDialog.getByRole('button',{name:'بستن پنجره واردکردن فایل',exact:true}).click();
    pass('Lost import acknowledgment recovers the single saved batch through an exact owner read without resending');

    stage='absent review can be resubmitted only by explicit action with its same operation';
    await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
    await importDialog.getByRole('button',{name:'بارگذاری فایل دیگر',exact:true}).click();
    await importDialog.locator('textarea').fill(raw);
    const freshBefore=await fixture();
    let firstBody,retryBody,submitCount=0;
    const countRepeat=request=>{if(request.method()==='POST'&&writeMatcher(new URL(request.url())))submitCount++;};
    importPage.on('request',countRepeat);
    await importPage.route(writeMatcher,async route=>{
      firstBody=route.request().postDataJSON();
      await route.abort('failed');
    },{times:1});
    await importDialog.getByRole('button',{name:'شروع اعتبارسنجی و تطبیق دروس',exact:true}).click();
    await importDialog.getByRole('button',{name:'بررسی صف تطبیق',exact:true}).click();
    const resend=importDialog.getByRole('button',{name:'ارسال دوبارهٔ همین فایل',exact:true});
    await resend.waitFor();
    assert.equal(submitCount,1);
    assert.equal((await fixture()).importBatches.length,freshBefore.importBatches.length);
    await importPage.route(writeMatcher,async route=>{
      retryBody=route.request().postDataJSON();
      await route.continue();
    },{times:1});
    await resend.click();
    await importDialog.getByText('کل رکوردهای شناسایی‌شده',{exact:true}).waitFor();
    assert.deepEqual(retryBody,firstBody);
    assert.equal(submitCount,2);
    assert.equal((await fixture()).importBatches.length,freshBefore.importBatches.length+1);
    importPage.off('request',countRepeat);
    await importDialog.getByRole('button',{name:'بستن پنجره واردکردن فایل',exact:true}).click();
    pass('An unobserved upload can be submitted only explicitly with the captured payload and same operation identifier');

    stage='a pending upload cannot move to another academic term';
    await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
    await importDialog.getByRole('button',{name:'بارگذاری فایل دیگر',exact:true}).click();
    const scopedRaw='SCOPED-SYNTH,Scoped upload sample,74';
    await importDialog.locator('textarea').fill(scopedRaw);
    const scopeBefore=await fixture();
    let captured;
    await importPage.route(writeMatcher,async route=>{
      captured=route.request().postDataJSON();
      await route.abort('failed');
    },{times:1});
    await importDialog.getByRole('button',{name:'شروع اعتبارسنجی و تطبیق دروس',exact:true}).click();
    const scopeVerify=importDialog.getByRole('button',{name:'بررسی صف تطبیق',exact:true});
    await scopeVerify.click();await resend.waitFor();
    assert.equal(captured.payload,scopedRaw);
    assert.equal(captured.termId,termId);
    assert.equal(captured.campusId,scope.campusId);
    await api(other.token,studentProfile,200,'PUT',{currentTermId:importAlternateTermId});
    try{
      assert.equal((await api(other.token,studentProfile)).profile.currentTermId,importAlternateTermId);
      assert.equal((await api(other.token,reviewReads+firstBody.requestId)).outcome,'STAGED',
        'The owner can still inspect an earlier committed upload after changing terms');
      const scopeResponse=importPage.waitForResponse(r=>r.request().method()==='POST'&&writeMatcher(new URL(r.url())));
      await resend.click();
      const refused=await scopeResponse;
      assert.deepEqual(refused.request().postDataJSON(),captured);
      assert.equal(refused.status(),403);
      await importDialog.getByRole('alert').getByText(/واحد و نیمسال پرونده/).waitFor();
      assert.equal(await resend.count(),0);
      assert.equal((await api(other.token,reviewReads+captured.requestId)).outcome,'NOT_OBSERVED');
      const scopeAfter=await fixture();
      assert.deepEqual(scopeAfter.importBatches,scopeBefore.importBatches);
      assert.deepEqual(scopeAfter.importRecords,scopeBefore.importRecords);
      assert.deepEqual(scopeAfter.courseOfferings,scopeBefore.courseOfferings);
      assert.deepEqual(scopeAfter.studentPlans,scopeBefore.studentPlans);
    }finally{
      await api(other.token,studentProfile,200,'PUT',{currentTermId:termId});
    }
    await importDialog.getByRole('button',{name:'انصراف از پیگیری و بازگشت به ورودی',exact:true}).click();
    assert.equal(await importDialog.locator('textarea').inputValue(),scopedRaw);
    await importDialog.getByRole('button',{name:'بستن پنجره واردکردن فایل',exact:true}).click();
    pass('An old upload cannot enter a newly selected term; prior stored receipts and the unsubmitted text remain available');
  }
  stage='a failed profile read cannot appear to be first-time setup';
  const profileRead=first.page.waitForResponse(r=>new URL(r.url()).pathname===studentProfile&&r.request().method()==='GET');
  await first.page.goto(origin+'/dashboard?tab=demand');
  assert.equal((await profileRead).status(),200);
  let profileFailed=true,profileWrites=0;
  const pathMatcher=url=>url.origin===origin&&url.pathname===studentProfile;
  const profileRoute=route=>{
    if(route.request().method()==='PUT')profileWrites++;
    if(profileFailed&&route.request().method()==='GET')
      return route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable profile'}});
    return route.fallback();
  };
  await first.page.route(pathMatcher,profileRoute);
  await editProfile(first.page).click();
  const existingProfileDialog=profileDialog(first.page);
  const retryProfile=existingProfileDialog.getByRole('button',{name:'تلاش دوباره برای دریافت پرونده',exact:true});
  await retryProfile.waitFor({timeout:5000});
  assert.equal(await existingProfileDialog.locator('#btnSaveAcademicProfile').count(),0);
  assert.equal(await existingProfileDialog.locator('#selectProfileCampus').count(),0);
  profileFailed=false;
  await retryProfile.click();
  const loadedCampus=existingProfileDialog.locator('#selectProfileCampus');
  await loadedCampus.waitFor();
  assert.equal(await loadedCampus.inputValue(),scope.campusId);
  assert.equal(await existingProfileDialog.locator('#selectProfileMajor').inputValue(),scope.majorId);
  assert.equal(await existingProfileDialog.locator('#selectProfileEntryYear').inputValue(),scope.entryYearId);
  assert.equal(profileWrites,0);
  await closeProfile(existingProfileDialog).click();
  const metaMatcher=url=>url.origin===origin&&url.pathname==='/api/academic/all-meta';
  const unavailableMeta=route=>route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable catalogue'}});
  await first.page.route(metaMatcher,unavailableMeta);
  await editProfile(first.page).click();
  await retryProfile.waitFor({timeout:5000});
  assert.equal(await existingProfileDialog.locator('#btnSaveAcademicProfile').count(),0);
  await first.page.unroute(metaMatcher,unavailableMeta);
  await retryProfile.click();
  await loadedCampus.waitFor();
  assert.equal(await loadedCampus.inputValue(),scope.campusId);
  assert.equal(profileWrites,0);
  await closeProfile(existingProfileDialog).click();
  await first.page.unroute(pathMatcher,profileRoute);
  pass('Either prerequisite read failure blocks editing until the existing profile and catalogue are verified');
  const title='Synthetic demand acceptance';
  const startsAt='2020-03-08T06:59:12.345Z',endsAt='2099-12-10T12:00:23.456Z';
  const draft=await api(manager.token,'/api/demand/surveys',201,'POST',{...scope,entryYearId:undefined,
    curriculumId:chart.id,entryYearIds:[chart.entryYearId],targetTermId:termId,title,description:'Synthetic only',startsAt,endsAt,
    trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2},
    questions:[{id:'choice',kind:'single_choice',title:'Synthetic preference',required:true,options:['Morning','Evening']}]});
  const endpoint='/api/demand/surveys/'+encodeURIComponent(draft.id);
  for(const student of [first,second,other])assert(!(await api(student.token,'/api/demand/surveys')).some(s=>s.id===draft.id));
  pass('Draft hidden from every student');
  stage='student analysis waits for the exact student, term and curriculum';
  const contextPlanPath='/api/student/plan';
  await api(first.token,'/api/student/journey',200,'PUT',{step:6});
  const contextSelected=(await api(first.token,contextPlanPath)).selectedOfferingIds;
  const otherSelected=(await api(second.token,contextPlanPath)).selectedOfferingIds;
  const contextPage=first.page;
  const contextPattern='**/api/eligibility/evaluate';
  const contextAlert=contextPage.getByRole('alert').filter({hasText:'گزارش با پرونده، چارت یا نیمسال فعلی مطابقت ندارد'});
  const contextWrites=[];
  const contextWriteObserver=request=>{
    const route=new URL(request.url()).pathname;
    if(route.startsWith('/api/student/')&&request.method()!=='GET')contextWrites.push(route);
  };
  contextPage.on('request',contextWriteObserver);
  const marker='Synthetic unrelated evaluation must stay hidden';
  let scopeMutation='studentId';
  const changedScopes=[];
  const mismatchedContext=async route=>{
    const r=await route.fetch();
    assert.equal(r.status(),200);
    const payload=await r.json();
    assert(payload.data.report.results.length>0);
    changedScopes.push(scopeMutation);
    payload.data.report[scopeMutation]='synthetic-unrelated-'+scopeMutation;
    for(const row of payload.data.report.results)row.courseName=marker;
    await route.fulfill({response:r,json:payload});
  };
  await contextPage.route(contextPattern,mismatchedContext);
  try{
    await contextPage.goto(origin+'/dashboard?tab=offerings');
    for(const field of ['studentId','termId','curriculumId']){
      await contextAlert.waitFor({timeout:5000});
      assert.equal(await contextPage.getByText(marker,{exact:true}).count(),0);
      assert.deepEqual((await api(first.token,contextPlanPath)).selectedOfferingIds,contextSelected);
      assert.deepEqual((await api(second.token,contextPlanPath)).selectedOfferingIds,otherSelected);
      scopeMutation=field==='studentId'?'termId':'curriculumId';
      if(field==='curriculumId')await contextPage.unroute(contextPattern,mismatchedContext);
      await contextAlert.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
      await contextAlert.waitFor({state:'hidden',timeout:5000});
    }
    await contextPage.getByRole('heading',{name:plannerCourseName,exact:true}).waitFor();
    assert.equal(await contextPage.getByText(marker,{exact:true}).count(),0);
    assert.deepEqual(changedScopes,['studentId','termId','curriculumId']);
    assert.deepEqual(contextWrites,[]);
  }finally{
    await contextPage.unroute(contextPattern,mismatchedContext);
    contextPage.off('request',contextWriteObserver);
  }
  pass('Student dashboard rejects a different student, term or curriculum and retries without writing the plan');
  stage='saved schedule survives an unavailable post-write analysis';
  await api(first.token,'/api/student/journey',200,'PUT',{step:6});
  await api(first.token,'/api/student/plan',200,'PUT',{selectedOfferingIds:[plannerOfferingId]});
  stage='bulk code copy is a manual handoff and never writes the plan';
  const bulkEvalPattern='**/api/eligibility/evaluate';
  const bulkEvalRoute=async route=>{
    const response=await route.fetch();
    assert.equal(response.status(),200);
    const payload=await response.json();
    const row=payload.data.report.results.find(item=>item.offeringId===plannerOfferingId);
    assert(row);
    row.rawCourseCode='410100';
    payload.data.report.results.push({...row,offeringId:'qa-copy-only-alternate',groupCode:'QA-ALT',rawCourseCode:'410101'});
    await route.fulfill({response,json:payload});
  };
  await first.page.route(bulkEvalPattern,bulkEvalRoute);
  const countBulkWrites=[];
  const bulkWriteObserver=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/student/plan')&&request.method()!=='GET')countBulkWrites.push(request.method());
  };
  first.page.on('request',bulkWriteObserver);
  try{
    await first.page.goto(origin+'/dashboard?tab=offerings');
    await first.page.evaluate(()=>{
      Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text=>{window.qaBulkCopy=text;}});
    });
    const copyGroups=first.page.getByRole('button',{name:'کپی کد گروه‌های انتخاب‌شده',exact:true});
    await copyGroups.getByText('کپی کد گروه‌ها (1)',{exact:true}).waitFor();
    await copyGroups.click();
    await first.page.getByText('کد گروه‌ها کپی شد؛ ثبت نهایی را در سامانهٔ رسمی دانشگاه بررسی کن.',{exact:true}).waitFor();
    assert.equal(await first.page.evaluate(()=>window.qaBulkCopy),'410100_QA-PLAN');
    stage='a late clipboard denial cannot overwrite a newer group code';
    await first.page.evaluate(()=>{
      window.qaClipboardWrites=[];
      window.qaFallbackWrites=[];
      Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:text=>{
        window.qaClipboardWrites.push(text);
        if(window.qaClipboardWrites.length===1)return new Promise((_,reject)=>{
          window.qaDenyOlderCopy=()=>reject(new DOMException('Synthetic late denial','NotAllowedError'));
        });
        window.qaBulkCopy=text;
        return Promise.resolve();
      }});
      document.execCommand=command=>{
        if(command!=='copy')return false;
        window.qaFallbackWrites.push(document.activeElement?.value);
        window.qaBulkCopy=document.activeElement?.value;
        return true;
      };
    });
    try {
      await copyGroups.click();
      await first.page.waitForFunction(()=>typeof window.qaDenyOlderCopy==='function');
      await first.page.getByRole('button',{name:'کپی کد '+plannerCourseName+'، گروه QA-ALT',exact:true}).click();
      await first.page.waitForFunction(()=>window.qaBulkCopy==='410101_QA-ALT');
      await first.page.evaluate(async()=>{
        window.qaDenyOlderCopy();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      assert.deepEqual(await first.page.evaluate(()=>window.qaClipboardWrites),['410100_QA-PLAN','410101_QA-ALT']);
      assert.deepEqual(await first.page.evaluate(()=>window.qaFallbackWrites),[],'Do not start a clipboard fallback for a superseded request');
      assert.equal(await first.page.evaluate(()=>window.qaBulkCopy),'410101_QA-ALT');
      pass('Late denial skips the older clipboard fallback and preserves the newer group code');
    } finally { await first.page.evaluate(()=>{delete document.execCommand;}); }
    assert.deepEqual((await api(first.token,'/api/student/plan')).selectedOfferingIds,[plannerOfferingId]);
    assert.deepEqual(countBulkWrites,[]);
  }finally{
    await first.page.unroute(bulkEvalPattern,bulkEvalRoute);
    first.page.off('request',bulkWriteObserver);
  }
  pass('Bulk copy uses the selected source codes and leaves the saved plan unchanged');
  stage='saved schedule survives an unavailable post-write analysis';
  await first.page.goto(origin+'/dashboard?tab=offerings');
  await first.page.getByRole('heading',{name:plannerCourseName,exact:true}).waitFor();
  const removeOffering=first.page.getByRole('button',{name:'حذف از برنامه',exact:true});
  await removeOffering.waitFor();
  let evaluationReads=0,writes=0;
  const countPlannerWrite=request=>{
    if(new URL(request.url()).pathname==='/api/student/plan/select'&&request.method()==='POST')writes++;
  };
  first.page.on('request',countPlannerWrite);
  await first.page.route('**/api/eligibility/evaluate',async route=>{
    evaluationReads++;
    if(evaluationReads===1)await route.fulfill({status:503,json:{success:false,error:'Synthetic analysis unavailable'}});
    else await route.continue();
  });
  const successfulRemoval=first.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/student/plan/select');
  await removeOffering.click();
  assert.equal((await successfulRemoval).status(),200);
  await first.page.getByRole('alert').filter({hasText:'Synthetic analysis unavailable'}).waitFor();
  assert.deepEqual((await api(first.token,'/api/student/plan')).selectedOfferingIds,[]);
  assert.equal(await first.page.getByText(plannerCourseName,{exact:true}).count(),0,'Older actionable eligibility must not appear after analysis fails');
  await first.page.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await first.page.getByText(plannerCourseName,{exact:true}).waitFor();
  assert.equal(await first.page.getByRole('alert').filter({hasText:'Synthetic analysis unavailable'}).count(),0);
  assert.equal(writes,1,'Retry must not repeat the committed plan write');
  assert.equal(evaluationReads,2);
  assert.deepEqual((await api(first.token,'/api/student/plan')).selectedOfferingIds,[]);
  first.page.off('request',countPlannerWrite);
  await first.page.unroute('**/api/eligibility/evaluate');
  pass('A failed post-save analysis cannot expose stale course actions or replay the saved change');
  stage='wishlist save stays exclusive across two student workspaces';
  await first.page.goto(origin+'/dashboard?tab=wishlist');
  const firstCourseButton=first.page.getByRole('button',{name:'افزودن '+plannerCourseName+' به سبد',exact:true});
  await firstCourseButton.waitFor();
  stage='wishlist lookup handles course names and codes from different keyboards';
  const verifyWishlistSearch=async()=>{
    const search=first.page.getByRole('searchbox',{name:'جست‌وجوی درس برای سبد',exact:true});
    const addButtons=first.page.getByRole('button',{name:/^افزودن .+ به سبد$/});
    for(const query of ['كيفيت سنجي','کیفیت‌سنجی','qa-plan-۰۱','QA-PLAN-٠١','QA-PLAN-01']){
      await search.fill(query);
      await firstCourseButton.waitFor({timeout:3500});
      assert.equal(await addButtons.count(),1,'Only the matching course is shown');
    }
    await search.fill('QA-PLAN-99');
    assert.equal(await addButtons.count(),0,'An unmatched code must not pick a different course');
    await first.page.locator('[data-discovery-empty="filtered"]').waitFor();
    await search.clear();
    await firstCourseButton.waitFor();
  };
  await verifyWishlistSearch();
  let openWishlistWrite=()=>{};
  const gate=new Promise(resolve=>{openWishlistWrite=resolve});
  const wishlistBodies=[];
  await first.page.route('**/api/student/wishlist',async route=>{
    if(route.request().method()==='PUT'){
      wishlistBodies.push(route.request().postDataJSON().courseIds);
      if(wishlistBodies.length===1)await gate;
    }
    await route.continue();
  });
  const firstWrite=first.page.waitForRequest(r=>new URL(r.url()).pathname==='/api/student/wishlist'&&r.method()==='PUT');
  const wishlistUrl='/api/student/wishlist';
  const firstSaved=first.page.waitForResponse(r=>new URL(r.url()).pathname===wishlistUrl&&r.request().method()==='PUT');
  await firstCourseButton.click();
  await firstWrite;
  const registrationNav=mode==='mobile'
    ? first.page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}).getByRole('button',{name:'صف ثبت',exact:true})
    : first.page.getByRole('button',{name:'انتخاب درس و صف ثبت',exact:true});
  try {
    await registrationNav.click();
    await first.page.waitForURL(/tab=registration/);
    await verifyWishlistSearch();
    pass('Both wishlist searches match Persian names and code digits without changing the saved plan');
    const secondCourseButton=first.page.getByRole('button',{name:'افزودن '+template.name+' به سبد',exact:true});
    await secondCourseButton.waitFor();
    assert.equal(await secondCourseButton.isDisabled(),true,'A second workspace must not write a stale wishlist snapshot');
    assert.deepEqual((await api(first.token,'/api/student/plan')).wishlistCourseIds??[],[]);
    openWishlistWrite();
    assert.equal((await firstSaved).status(),200);
    await first.page.getByRole('button',{name:/حذف Synthetic planner recovery course/}).waitFor();
    const secondSaved=first.page.waitForResponse(r=>new URL(r.url()).pathname===wishlistUrl&&r.request().method()==='PUT');
    await secondCourseButton.click();
    assert.equal((await secondSaved).status(),200);
    assert.deepEqual(wishlistBodies,[[plannerCourseId],[plannerCourseId,courseId]]);
    assert.deepEqual((await api(first.token,'/api/student/plan')).wishlistCourseIds,[plannerCourseId,courseId]);
  } finally {
    openWishlistWrite();
    await firstSaved.catch(()=>undefined);
    await first.page.unroute('**/api/student/wishlist');
  }
  stage='wishlist catalog retry is read-only and keeps saved choices';
  const catalogMatcher='**/api/student/wishlist/catalog';
  let catalogReads=0,wishlistWrites=0,catalogMode='unavailable';
  const countWishlistWrites=request=>{
    if(new URL(request.url()).pathname===wishlistUrl&&request.method()==='PUT')wishlistWrites++;
  };
  first.page.on('request',countWishlistWrites);
  await first.page.route(catalogMatcher,async route=>{
    catalogReads++;
    if(catalogMode==='unavailable')await route.fulfill({status:503,json:{success:false,error:'Synthetic chart unavailable'}});
    else if(catalogMode==='incomplete')await route.fulfill({status:200,json:{success:true,data:[null]}});
    else if(catalogMode==='duplicate'){
      const duplicate={id:courseId,name:template.name,code:'QA-42',units:3,category:'MAJOR'};
      await route.fulfill({status:200,json:{success:true,data:[duplicate,{...duplicate,units:1}]}});
    }else await route.continue();
  });
  await first.page.goto(origin+'/dashboard?tab=wishlist');
  await first.page.getByRole('alert').filter({hasText:'Synthetic chart unavailable'}).waitFor();
  const failedReads=catalogReads;
  assert(failedReads>0);
  const catalogRecovery=first.page.getByRole('button',{name:'دریافت دوباره درس‌های چارت',exact:true});
  const invalidCatalog=first.page.getByRole('alert').filter({hasText:'فهرست درس‌های چارت ناقص یا ناسازگار است.'});
  const partialDashboard=first.page.getByRole('heading',{name:'درس‌های قابل افزودن به سبد',exact:true});
  for(const mode of ['incomplete','duplicate']){
    const readsBefore=catalogReads;
    catalogMode=mode;
    const catalogResponse=first.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/student/wishlist/catalog');
    await catalogRecovery.click();
    assert.equal((await catalogResponse).status(),200);
    await invalidCatalog.waitFor({timeout:5000});
    assert.equal(catalogReads,readsBefore+1);
    assert.equal(await partialDashboard.isVisible(),true);
    assert.equal(await first.page.getByText('۲ درس ذخیره‌شده',{exact:true}).isVisible(),true);
    assert.equal(await first.page.getByRole('button',{name:'پاک‌کردن موارد نامعتبر',exact:true}).count(),0);
    assert.equal(await first.page.getByRole('button',{name:/حذف Synthetic planner recovery course/}).count(),0);
    assert.equal(await first.page.locator('[data-discovery-empty]').count(),0,'An invalid catalog must not masquerade as an empty search result');
    assert.deepEqual((await api(first.token,'/api/student/plan')).wishlistCourseIds,[plannerCourseId,courseId]);
  }
  catalogMode='valid';
  assert.equal(await first.page.getByRole('button',{name:/حذف Synthetic planner recovery course/}).count(),0);
  await first.page.getByRole('button',{name:'دریافت دوباره درس‌های چارت',exact:true}).click();
  await first.page.getByRole('button',{name:/حذف Synthetic planner recovery course/}).waitFor();
  await first.page.getByRole('button',{name:'حذف '+template.name+' از سبد',exact:true}).waitFor();
  assert.equal(await first.page.getByRole('alert').filter({hasText:'Synthetic chart unavailable'}).count(),0);
  assert.equal(catalogReads,failedReads+3);
  assert.equal(wishlistWrites,0);
  assert.deepEqual((await api(first.token,'/api/student/plan')).wishlistCourseIds,[plannerCourseId,courseId]);
  first.page.off('request',countWishlistWrites);
  await first.page.unroute(catalogMatcher);
  pass('A wishlist reload rejects incomplete and duplicate catalog rows without losing choices or writing a plan');
  await api(first.token,wishlistUrl,200,'PUT',{courseIds:[]});
  pass('Switching student workspaces during a wish-list save cannot overwrite a pending choice');
  stage='scoped manager opens real form';
  const admin=manager.page;
  await admin.goto(origin+'/admin?tab=demand');
  stage='manager refreshed session and scope';
  const self=await api(manager.token,'/api/auth/me');
  assert(self.permissions.includes('demand.manage'));
  assert(self.demandScopes.some(row=>row.campusId===scope.campusId&&row.degreeLevelId===scope.degreeLevelId&&row.majorId===scope.majorId));
  await admin.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}).waitFor();
  stage='manager read-only cohort preview';
  const createSection=admin.getByRole('region',{name:'تعریف نیازسنجی برای رشته و ورودی مستقل',exact:true});
  const scopeInputs=createSection.getByRole('group',{name:/حوزهٔ تحصیلی/}).getByRole('combobox');
  for(const [index,value] of [scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId].entries())
    await scopeInputs.nth(index).selectOption(value);
  const preview=createSection.getByRole('region',{name:'پیش‌نمایش چارت ورودی‌ها',exact:true});
  let failDraftList=true;
  const draftListPattern='**/api/demand/multi-cohort-drafts?*';
  const listRequests=[];
  await admin.route(draftListPattern,async route=>{
    const method=route.request().method();
    listRequests.push(method);
    if(failDraftList&&method==='GET')await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,error:'Synthetic saved draft list unavailable'})});
    else await route.continue();
  });
  const audienceEndpoint='**/api/demand/audience-preview?*';
  const audienceCalls=[],audienceWrites=[];
  const onAudienceRequest=request=>{
    const route=new URL(request.url()).pathname;
    if(route==='/api/demand/audience-preview')audienceCalls.push(request.method());
    if(route.startsWith('/api/demand/')&&request.method()!=='GET')audienceWrites.push(request.method());
  };
  admin.on('request',onAudienceRequest);
  await admin.route(audienceEndpoint,route=>route.fulfill({status:200,json:{success:true,data:{cohorts:null}}}),{times:1});
  await preview.getByRole('button',{name:'مقایسهٔ چارت ورودی‌های این رشته',exact:true}).click();
  const invalidAudience=preview.getByRole('alert').filter({hasText:'پاسخ پیش‌نمایش چارت ورودی‌ها کامل یا معتبر نیست.'});
  await invalidAudience.waitFor({timeout:5000});
  assert.equal(await preview.getByRole('region',{name:'اعتبارسنجی طرح چندورودی',exact:true}).count(),0);
  assert.equal(await preview.getByText('چارتی برای این رشته پیدا نشد.',{exact:true}).count(),0);
  const retryAudience=preview.getByRole('button',{name:'تلاش دوباره',exact:true});
  const previewRequest=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/demand/audience-preview');
  await retryAudience.click();
  assert.equal((await previewRequest).status(),200);
  await invalidAudience.waitFor({state:'hidden'});
  assert.deepEqual(audienceCalls,['GET','GET']);
  assert.deepEqual(audienceWrites,[]);
  admin.off('request',onAudienceRequest);
  pass('An invalid successful audience response offers read-only retry without inventing empty charts or enabling form creation');
  const chartCard=preview.getByTestId('demand-audience-cohort-'+scope.entryYearId);
  await chartCard.getByText('چارت فعال',{exact:true}).waitFor();
  await chartCard.getByText('نمایش درس‌های این چارت',{exact:true}).click();
  const choices=chartCard.getByRole('list',{name:'درس‌های قابل انتخاب این چارت',exact:true});
  await choices.getByText(electiveName,{exact:true}).waitFor();
  assert.equal(await choices.getByText('Synthetic track requirement',{exact:true}).count(),0);

  const preflight=preview.getByRole('region',{name:'اعتبارسنجی طرح چندورودی',exact:true});
  const firstBinding=preflight.getByTestId('multi-cohort-choice-'+scope.entryYearId);
  const secondBinding=preflight.getByTestId('multi-cohort-choice-'+preflightYear.id);
  const validate=preflight.getByRole('button',{name:'اعتبارسنجی طرح چندورودی',exact:true});
  const beforePreflight=(await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort();
  await firstBinding.getByRole('checkbox').first().check();
  await secondBinding.getByRole('checkbox').first().check();
  await firstBinding.getByTestId('multi-cohort-track-'+scope.entryYearId).selectOption(trackId);
  assert.equal(await validate.isEnabled(),false);
  await firstBinding.getByTestId('multi-cohort-course-'+courseId).check();
  await firstBinding.getByTestId('multi-cohort-course-'+electiveId).check();
  await secondBinding.getByTestId('multi-cohort-course-'+courseId).check();
  await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).fill('2');
  await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).fill('5');
  assert.equal(await secondBinding.getByTestId('multi-cohort-course-'+electiveId).count(),0);
  stage='find a course without losing either cohort selection or writing a plan';
  const firstSearch=firstBinding.getByRole('searchbox',{name:'جستجوی درس‌های این ورودی',exact:true});
  const secondSearch=secondBinding.getByRole('searchbox',{name:'جستجوی درس‌های این ورودی',exact:true});
  const firstElective=firstBinding.getByTestId('multi-cohort-course-'+electiveId);
  const cohortSearchRequests=[];
  const onCohortSearchRequest=r=>{if(new URL(r.url()).pathname.startsWith('/api/demand/'))cohortSearchRequests.push(r.method());};
  admin.on('request',onCohortSearchRequest);
  try{
    await firstSearch.waitFor({timeout:4000});
    for(const query of ['كامپيوتر','qa-۴۲','QA-٤٢']){
      await firstSearch.fill(query);
      assert.equal(await firstElective.isChecked(),true);
      assert.equal(await firstBinding.getByTestId('multi-cohort-course-'+courseId).count(),0);
      assert.equal(await secondSearch.inputValue(),'');
      assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'5');
    }
    await secondSearch.fill('qa-۴۲');
    await secondBinding.getByText('در درس‌های این ورودی نتیجه‌ای پیدا نشد.',{exact:true}).waitFor();
    assert.equal(await secondBinding.getByTestId('multi-cohort-course-'+electiveId).count(),0);
    assert.equal(await firstElective.isChecked(),true);
    await firstSearch.fill('');
    await secondSearch.fill('');
    assert.equal(await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'2');
    assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'5');
    assert.deepEqual(cohortSearchRequests,[]);
  }finally{admin.off('request',onCohortSearchRequest);}
  pass('Cohort course search normalizes keyboards and preserves independent choices and thresholds');
  stage='review only selected plan courses and thresholds across cohorts before validation';
  const reviewRegion=preflight.getByRole('region',{name:'مرور انتخاب‌های طرح',exact:true});
  const summary=reviewRegion.locator('summary');
  const reviewFirst=reviewRegion.getByTestId('multi-cohort-review-'+scope.entryYearId);
  const reviewSecond=reviewRegion.getByTestId('multi-cohort-review-'+preflightYear.id);
  const reviewMethods=[];
  const onCourseReview=r=>{if(new URL(r.url()).pathname.startsWith('/api/demand/'))reviewMethods.push(r.method());};
  admin.on('request',onCourseReview);
  try{
    await summary.waitFor({timeout:4000});
    await summary.focus();
    await admin.keyboard.press('Enter');
    await reviewFirst.waitFor({timeout:4000});
    const firstItem=reviewFirst.getByTestId('review-course-'+courseId);
    const secondItem=reviewSecond.getByTestId('review-course-'+courseId);
    assert.match(await firstItem.innerText(),/حدنصاب: ۲/u);
    assert.match(await secondItem.innerText(),/حدنصاب: ۵/u);
    assert.equal(await reviewFirst.getByTestId('review-course-'+electiveId).count(),1);
    assert.equal(await reviewSecond.getByTestId('review-course-'+electiveId).count(),0);
    await firstSearch.fill('qa-۴۲');
    assert.equal(await firstBinding.getByTestId('multi-cohort-course-'+courseId).count(),0);
    assert.equal(await firstItem.isVisible(),true,'Search cannot hide a selected course from plan review');
    await firstElective.uncheck();
    assert.equal(await reviewFirst.getByTestId('review-course-'+electiveId).count(),0);
    await firstElective.check();
    await firstSearch.fill('');
    await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).fill('');
    assert.match(await firstItem.innerText(),/حدنصاب: وارد نشده/u);
    assert.match(await secondItem.innerText(),/حدنصاب: ۵/u);
    assert.equal(await validate.isEnabled(),false);
    await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).fill('2');
    assert.match(await firstItem.innerText(),/حدنصاب: ۲/u);
    assert.equal(await validate.isEnabled(),true);
    await summary.click();
    assert.equal(await reviewFirst.isVisible(),false);
    assert.deepEqual(reviewMethods,[]);
  }finally{admin.off('request',onCourseReview);}
  pass('The plan review lists only selected courses and their independent cohort thresholds without sending requests');
  const pendingPreflight=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/demand/multi-cohort-preflight');
  await validate.click();
  const preflightResponse=await pendingPreflight;
  assert.equal(preflightResponse.status(),200);
  const submittedPlan=preflightResponse.request().postDataJSON();
  assert.equal(submittedPlan.cohorts.length,2);
  assert.deepEqual(submittedPlan.cohorts.map(c=>c.recommendedMinimumByCourse[courseId]),[2,5]);
  assert.deepEqual(submittedPlan.cohorts.map(c=>c.trackIds),[[trackId],[]]);
  assert.deepEqual(submittedPlan.cohorts.map(c=>c.courseIds.includes(electiveId)),[true,false]);
  await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).waitFor();
  await api(first.token,'/api/demand/multi-cohort-preflight',403,'POST',submittedPlan);
  assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort(),beforePreflight);
  await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).fill('6');
  await preflight.getByRole('status').waitFor({state:'detached'});
  await validate.click();
  await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).waitFor();
  await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).fill('Synthetic saved cohort plan');
  stage='collapsing the cohort workspace keeps its unsaved plan and verification in place';
  const closeAudience=preview.getByRole('button',{name:'بستن مقایسهٔ ورودی‌ها',exact:true});
  const openAudience=preview.getByRole('button',{name:'مقایسهٔ چارت ورودی‌های این رشته',exact:true});
  const collapseTraffic=[];
  const onCollapseRequest=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/demand/'))collapseTraffic.push(request.method());
  };
  admin.on('request',onCollapseRequest);
  try{
    await firstSearch.fill('qa-۴۲');
    await closeAudience.focus();
    await admin.keyboard.press('Enter');
    assert.equal(await preflight.count(),0,'A collapsed workspace is absent from keyboard and accessibility navigation.');
    await openAudience.click();
    await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).waitFor({timeout:5000});
    assert.equal(await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).inputValue(),'Synthetic saved cohort plan');
    assert.equal(await firstSearch.inputValue(),'qa-۴۲');
    assert.equal(await firstElective.isChecked(),true);
    assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'6');
    assert.equal(await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).count(),1);
    assert.deepEqual(collapseTraffic,[],'Closing and reopening never reads, validates again, or writes.');
    await firstSearch.fill('');
  }finally{admin.off('request',onCollapseRequest);}
  pass('Collapse and reopen preserves the current multi-cohort plan without making a request');
  stage='saved multi-cohort list retries without losing the current unsaved plan';
  const savedListRetry=preflight.getByRole('button',{name:'تلاش دوباره برای فهرست طرح‌ها',exact:true});
  await savedListRetry.waitFor({timeout:5000});
  assert.equal(await preflight.getByRole('button',{name:'بازکردن طرح',exact:true}).count(),0);
  assert.equal(await preflight.getByText('طرح ذخیره‌شده‌ای در این حوزه و نیمسال نیست.',{exact:true}).count(),0);
  const retryResponse=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/demand/multi-cohort-drafts'&&r.request().method()==='GET');
  const readsBeforeRetry=listRequests.length;
  assert(readsBeforeRetry>=1&&listRequests.every(method=>method==='GET'));
  failDraftList=false;
  await savedListRetry.click();
  assert.equal((await retryResponse).status(),200);
  await preflight.getByText('طرح ذخیره‌شده‌ای در این حوزه و نیمسال نیست.',{exact:true}).waitFor();
  assert.deepEqual(listRequests.slice(readsBeforeRetry),['GET']);
  assert.equal(await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).inputValue(),'Synthetic saved cohort plan');
  assert.equal(await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'2');
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'6');
  assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort(),beforePreflight);
  await admin.unroute(draftListPattern);
  pass('A failed saved-plan list reloads without replaying writes, losing inputs or inventing empty results');
  stage='an unlisted first-save receipt cannot switch the editor into saved state';
  const createPlanRoute=origin+'/api/demand/multi-cohort-drafts';
  const createPlanButton=preflight.getByRole('button',{name:'ذخیره طرح چندورودی',exact:true});
  const retryFirstSave=preflight.getByRole('button',{name:'بررسی دوباره ذخیره طرح جدید',exact:true});
  const editSaveButton=preflight.getByRole('button',{name:'ذخیره تغییرات طرح',exact:true});
  let initialPlanWrites=0;
  const detectInitialPlanWrite=r=>{if(r.url()===createPlanRoute&&r.method()==='POST')initialPlanWrites++;};
  admin.on('request',detectInitialPlanWrite);
  await admin.route(createPlanRoute,route=>route.fulfill({status:201,json:{success:true,data:{
    ...route.request().postDataJSON(),id:'unlisted-plan',revision:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),
  }}}),{times:1});
  await createPlanButton.click();
  await preflight.getByText('فهرست تازه ثبت طرح جدید را تأیید نکرد.',{exact:true}).waitFor({timeout:4000});
  assert.equal(await editSaveButton.count(),0);
  assert.equal(await createPlanButton.isEnabled(),true);
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'6');
  assert.equal(initialPlanWrites,1);
  pass('An unlisted first-save receipt cannot claim a plan or enable group creation');

  stage='a lost first-save response offers read-only recovery and explicit selection';
  let savedPlan;
  await admin.route(createPlanRoute,async route=>{
    const realWrite=await route.fetch();
    assert.equal(realWrite.status(),201);
    savedPlan=(await realWrite.json()).data;
    await route.fulfill({status:503,json:{success:false,error:'Synthetic lost initial plan save response'}});
  },{times:1});
  await admin.route(draftListPattern,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic new plan verification unavailable'}}),{times:1});
  await createPlanButton.click();
  await retryFirstSave.waitFor({timeout:4000});
  assert.equal(await createPlanButton.isDisabled(),true);
  assert.equal(await editSaveButton.count(),0);
  await retryFirstSave.click();
  await preflight.getByText('طرح تازه‌ای در فهرست هست. آن را خودتان باز و بررسی کنید؛ ذخیره دوباره انجام نشد.',{exact:true}).waitFor({timeout:4000});
  assert.equal(await createPlanButton.isDisabled(),true);
  assert.equal(await editSaveButton.count(),0);
  assert.equal(savedPlan.revision,1);
  assert.equal(initialPlanWrites,2);
  admin.off('request',detectInitialPlanWrite);
  const savedPlanListing=preflight.getByText('Synthetic saved cohort plan',{exact:false}).first();
  await savedPlanListing.waitFor();
  pass('A lost first save lists the possible plan without selecting it or replaying the POST');
  await closeAudience.click();
  await openAudience.click();
  assert.equal(await retryFirstSave.isEnabled(),true,'Collapse must not forget a previously uncertain write.');
  assert.equal(await createPlanButton.isDisabled(),true,'Reopening must not allow the same create request again.');
  await preflight.getByRole('button',{name:'بازکردن طرح',exact:true}).click();
  await preflight.getByRole('alertdialog',{name:'تغییرات ذخیره‌نشدهٔ طرح',exact:true})
    .getByRole('button',{name:'کنارگذاشتن تغییرات',exact:true}).click();
  assert.equal(await firstBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'2');
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'6');
  stage='keep unsaved plan changes when reopening or starting over';
  const openSavedPlan=preflight.getByRole('button',{name:'بازکردن طرح',exact:true});
  const newCohortPlan=preflight.getByRole('button',{name:'شروع طرح جدید',exact:true});
  const discardPrompt=preflight.getByRole('alertdialog',{name:'تغییرات ذخیره‌نشدهٔ طرح',exact:true});
  const keepPlan=discardPrompt.getByRole('button',{name:'ادامهٔ ویرایش',exact:true});
  const discardPlan=discardPrompt.getByRole('button',{name:'کنارگذاشتن تغییرات',exact:true});
  const secondMinimum=secondBinding.getByTestId('multi-cohort-minimum-'+courseId);
  const draftSwitchTraffic=[];
  const onDraftSwitch=r=>{if(new URL(r.url()).pathname.startsWith('/api/demand/multi-cohort-'))draftSwitchTraffic.push(r.method());};
  admin.on('request',onDraftSwitch);
  try{
    await secondMinimum.fill('7');
    await openSavedPlan.click();
    await discardPrompt.waitFor({timeout:4000});
    assert.equal(await keepPlan.evaluate(el=>document.activeElement===el),true);
    await admin.keyboard.press('Escape');
    await discardPrompt.waitFor({state:'hidden'});
    assert.equal(await openSavedPlan.evaluate(el=>document.activeElement===el),true);
    assert.equal(await secondMinimum.inputValue(),'7');

    await newCohortPlan.click();
    await discardPrompt.waitFor({timeout:4000});
    await keepPlan.click();
    assert.equal(await newCohortPlan.evaluate(el=>document.activeElement===el),true);
    assert.equal(await secondMinimum.inputValue(),'7');
    await newCohortPlan.click();
    await discardPlan.click();
    assert.equal(await secondMinimum.count(),0);

    await firstBinding.getByRole('checkbox').first().check();
    await openSavedPlan.click();
    await discardPrompt.waitFor({timeout:4000});
    await keepPlan.click();
    assert.equal(await firstBinding.getByRole('checkbox').first().isChecked(),true);
    await openSavedPlan.click();
    await discardPlan.click();
    assert.equal(await secondMinimum.inputValue(),'6');
    assert.deepEqual(draftSwitchTraffic,[]);
  }finally{admin.off('request',onDraftSwitch);}
  pass('Opening a saved multi-cohort plan or starting over requires explicit discard and sends no mutation');
  await secondMinimum.fill('7');
  await validate.click();
  await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).waitFor();
  stage='an optimistic cohort plan revision cannot enable group creation';
  const savePlanPath='/api/demand/multi-cohort-drafts/'+savedPlan.id;
  const savePlanRoute=origin+savePlanPath;
  const editPlanButton=preflight.getByRole('button',{name:'ذخیره تغییرات طرح',exact:true});
  const createGroupButton=preflight.getByRole('button',{name:'ساخت پیش‌نویس فرم‌ها برای همهٔ ورودی‌ها',exact:true});
  const retrySave=preflight.getByRole('button',{name:'بررسی دوباره ذخیره طرح',exact:true});
  let planWrites=0;
  const detectPlanWrite=r=>{if(r.url()===savePlanRoute&&r.method()==='PUT')planWrites++;};
  admin.on('request',detectPlanWrite);
  await admin.route(savePlanRoute,route=>route.fulfill({status:200,json:{success:true,data:{...savedPlan,revision:2}}}),{times:1});
  await editPlanButton.click();
  await preflight.getByText('فهرست تازه نشان می‌دهد این تغییرات هنوز ذخیره نشده‌اند.',{exact:true}).waitFor({timeout:4000});
  assert.equal(await createGroupButton.isDisabled(),true);
  assert.equal(await editPlanButton.isEnabled(),true);
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'7');
  assert.equal(planWrites,1);
  pass('A stale plan save acknowledgement preserves cohort edits and cannot enable group creation');

  stage='recover a persisted plan revision without a second write';
  let revisedPlan;
  await admin.route(savePlanRoute,async route=>{
    const realWrite=await route.fetch();
    assert.equal(realWrite.status(),200);
    revisedPlan=(await realWrite.json()).data;
    await route.fulfill({status:503,json:{success:false,error:'Synthetic lost plan save response'}});
  },{times:1});
  await admin.route(draftListPattern,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic plan revision verification unavailable'}}),{times:1});
  await editPlanButton.click();
  await retrySave.waitFor({timeout:4000});
  assert.equal(await createGroupButton.isDisabled(),true);
  assert.equal(await editPlanButton.isDisabled(),true);
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'7');
  assert.equal(revisedPlan.id,savedPlan.id);
  assert.equal(revisedPlan.revision,2);
  assert.equal(revisedPlan.cohorts[1].recommendedMinimumByCourse[courseId],7);
  await retrySave.click();
  await preflight.getByText('طرح ذخیره شد؛ هنوز منتشر نشده است.',{exact:true}).waitFor();
  assert.equal(planWrites,2);
  admin.off('request',detectPlanWrite);
  assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort(),beforePreflight);
  pass('A persisted cohort plan revision is recovered by read without repeating its write');
  stage='a second authorized manager saves a newer cohort plan';
  const {id:competingId,revision:competingRevision,createdAt:_created,updatedAt:_updated,...sharedFields}=revisedPlan;
  const competing=await api(exporter.token,savePlanPath,200,'PUT',{
    ...sharedFields,expectedRevision:competingRevision,
    cohorts:sharedFields.cohorts.map((c,index)=>index!==1?c:{...c,recommendedMinimumByCourse:{...c.recommendedMinimumByCourse,[courseId]:8}}),
  });
  assert.equal(competing.id,competingId);
  assert.equal(competing.revision,3);
  await secondMinimum.fill('9');
  await validate.click();
  await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).waitFor();
  admin.on('request',detectPlanWrite);
  try{
    await admin.route(draftListPattern,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable conflict read'}}),{times:1});
    const rejected=admin.waitForResponse(r=>r.url()===savePlanRoute&&r.request().method()==='PUT');
    await editPlanButton.click();
    assert.equal((await rejected).status(),409);
    await retrySave.waitFor({timeout:4000});
    assert.equal(await preflight.getByText('نسخهٔ جدیدتری از این طرح ذخیره شده است.',{exact:false}).count(),0);
    await retrySave.click();
    stage='a fresh list distinguishes a conflict from an unavailable read';
    const conflict=preflight.getByText('نسخهٔ جدیدتری از این طرح ذخیره شده است.',{exact:false});
    await conflict.waitFor({timeout:4000});
    assert.equal(await secondMinimum.inputValue(),'9');
    assert.equal(await createGroupButton.isDisabled(),true);
    assert.equal(await editPlanButton.isDisabled(),true);
    assert.equal(await retrySave.count(),0);
    const openLatest=preflight.getByRole('button',{name:'بازکردن نسخهٔ جدیدتر طرح',exact:true});
    await openLatest.click();
    await discardPrompt.waitFor({timeout:4000});
    await admin.keyboard.press('Escape');
    await discardPrompt.waitFor({state:'hidden'});
    assert.equal(await openLatest.evaluate(el=>document.activeElement===el),true);
    assert.equal(await secondMinimum.inputValue(),'9');
    await openLatest.click();
    await discardPrompt.waitFor({timeout:4000});
    await discardPlan.click();
    assert.equal(await secondMinimum.inputValue(),'8');
    assert.equal(planWrites,3,'Verification and opening must not repeat the rejected write');
    assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort(),beforePreflight);
  }finally{admin.off('request',detectPlanWrite);}
  revisedPlan=competing;
  await validate.click();
  await preflight.getByRole('status').filter({hasText:'هنوز هیچ فرمی ایجاد نشده است'}).waitFor();
  pass('A verified concurrent plan revision preserves local inputs until explicit discard and sends no extra write');
  await createGroupButton.waitFor();
  await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).fill('Unsaved synthetic title');
  assert.equal(await createGroupButton.isEnabled(),false,'Unsaved title must block group creation');
  await preflight.getByRole('textbox',{name:'عنوان طرح',exact:true}).fill('Synthetic saved cohort plan');
  assert.equal(await createGroupButton.isEnabled(),true);
  stage='a group create acknowledgement alone cannot replace the saved plan';
  const createGroupPath='/api/demand/multi-cohort-drafts/'+savedPlan.id+'/create-group';
  const createGroupRoute=origin+createGroupPath;
  const draftListMatch=url=>url.origin===origin&&url.pathname==='/api/demand/multi-cohort-drafts';
  const openGroup=preflight.getByRole('button',{name:'بازکردن همهٔ ورودی‌ها برای دانشجویان',exact:true});
  const retryCreatedGroup=preflight.getByRole('button',{name:'بررسی دوباره ساخت گروه فرم‌ها',exact:true});
  let groupCreates=0;
  const detectGroupCreate=r=>{if(r.url()===createGroupRoute&&r.method()==='POST')groupCreates++;};
  admin.on('request',detectGroupCreate);
  await admin.route(createGroupRoute,route=>route.fulfill({status:201,json:{success:true,data:{
    id:'synthetic-unpersisted-group',revision:revisedPlan.revision+1,title:revisedPlan.title,status:'DRAFT',
    surveys:revisedPlan.cohorts.map((c,index)=>({id:'synthetic-unpersisted-survey-'+index,entryYearId:c.entryYearId,title:'Synthetic cohort',status:'DRAFT',courseCount:c.courseIds.length})),
  }}}),{times:1});
  await createGroupButton.click();
  await preflight.getByText('فهرست تازه نشان می‌دهد برای این نسخه از طرح هنوز گروهی ساخته نشده است.',{exact:true}).waitFor({timeout:4000});
  assert.equal(await openGroup.count(),0);
  assert.equal(await createGroupButton.isEnabled(),true);
  assert.equal(await secondBinding.getByTestId('multi-cohort-minimum-'+courseId).inputValue(),'8');
  assert.equal(groupCreates,1);
  assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(s=>s.id).sort(),beforePreflight);
  pass('A group creation acknowledgement cannot expose lifecycle actions for an unlinked group');

  stage='recover materialization without repeating a group creation write';
  let groupCreateResponse;
  await admin.route(createGroupRoute,async route=>{
    const realWrite=await route.fetch();
    assert.equal(realWrite.status(),201);
    groupCreateResponse=(await realWrite.json()).data;
    await route.fulfill({status:503,json:{success:false,error:'Synthetic lost group creation response'}});
  },{times:1});
  await admin.route(draftListMatch,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic saved draft verification unavailable'}}),{times:1});
  await createGroupButton.click();
  await retryCreatedGroup.waitFor({timeout:4000});
  assert.equal(await createGroupButton.isDisabled(),true);
  assert.equal(await openGroup.count(),0);
  assert.equal(groupCreates,2);
  assert.equal(groupCreateResponse.status,'DRAFT');
  assert.equal(groupCreateResponse.surveys.length,2);
  const groupId=groupCreateResponse.id;
  await retryCreatedGroup.click();
  await openGroup.waitFor({timeout:4000});
  assert.equal(groupCreates,2);
  assert.equal(await retryCreatedGroup.count(),0);
  admin.off('request',detectGroupCreate);
  pass('A lost group creation response restores its linked drafts without repeating the write');
  stage='group member cannot independently open';
  await api(manager.token,'/api/demand/surveys/'+groupCreateResponse.surveys[0].id+'/status',409,'PUT',{status:'OPEN'});
  const groupPath='/api/demand/multi-cohort-groups/'+groupId;
  const groupRoute=origin+groupPath;
  const groupStatusRoute=groupRoute+'/status';
  const closeGroup=preflight.getByRole('button',{name:'بستن پاسخ‌دهی همهٔ ورودی‌ها',exact:true});
  const retryGroupRead=preflight.getByRole('button',{name:'تلاش دوباره برای وضعیت گروه فرم‌ها',exact:true});
  stage='a group success acknowledgement is not proof students can see the forms';
  const attemptedGroupChanges=[];
  const logGroupChange=r=>{if(r.url()===groupStatusRoute)attemptedGroupChanges.push(r.method());};
  admin.on('request',logGroupChange);
  await admin.route(groupStatusRoute,route=>route.fulfill({status:200,json:{success:true,data:{
    ...groupCreateResponse,status:'OPEN',surveys:groupCreateResponse.surveys.map(s=>({...s,status:'OPEN'})),
  }}}),{times:1});
  await openGroup.click();
  await preflight.getByText('فهرست تازه نشان می‌دهد وضعیت گروه به حالت درخواستی تغییر نکرده است.',{exact:true}).waitFor({timeout:4000});
  assert.equal(await closeGroup.count(),0);
  assert.equal(await openGroup.isEnabled(),true);
  assert.equal((await api(manager.token,groupPath)).status,'DRAFT');
  assert.deepEqual(attemptedGroupChanges,['PUT']);
  pass('An acknowledgement cannot open a group unless every original cohort is confirmed in a fresh read');

  stage='recover from a lost group write response and failed verification without issuing another write';
  await admin.route(groupStatusRoute,async route=>{
    const realWrite=await route.fetch();
    assert.equal(realWrite.status(),200);
    await route.fulfill({status:503,json:{success:false,error:'Synthetic lost write response'}});
  },{times:1});
  await admin.route(groupRoute,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic status verification unavailable'}}),{times:1});
  await openGroup.click();
  await retryGroupRead.waitFor({timeout:4000});
  assert.equal(await closeGroup.count(),0);
  assert.equal(await openGroup.count(),0);
  assert.equal((await api(manager.token,groupPath)).status,'OPEN');
  const openedRead=admin.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname===groupPath);
  await retryGroupRead.click();
  const confirmedOpen=(await (await openedRead).json()).data;
  assert.equal(confirmedOpen.status,'OPEN');
  assert.equal(confirmedOpen.surveys.length,2);
  assert(confirmedOpen.surveys.every(s=>s.status==='OPEN'));
  await closeGroup.waitFor({timeout:4000});
  assert.deepEqual(attemptedGroupChanges,['PUT','PUT']);
  admin.off('request',logGroupChange);
  pass('Group stays in the same editor after create and open');
  pass('A lost group write response recovers by read without publishing again');
  stage='a restored group must match all cohorts before its controls become available';
  const restorePlan=preflight.getByRole('button',{name:'بازکردن طرح',exact:true});
  const groupAvailability=preflight.getByLabel('وضعیت گروه فرم‌ها',{exact:true});
  const restoreReads=[],restoreWrites=[];
  const logRestore=r=>{
    const routePath=new URL(r.url()).pathname;
    if(routePath===groupPath&&r.method()==='GET')restoreReads.push(routePath);
    if(routePath.startsWith('/api/demand/multi-cohort-')&&r.method()!=='GET')restoreWrites.push(routePath);
  };
  admin.on('request',logRestore);
  const variants=[
    {...confirmedOpen,surveys:confirmedOpen.surveys.slice(0,1)},
    {...confirmedOpen,surveys:confirmedOpen.surveys.map((s,i)=>i===0?{...s,courseCount:s.courseCount+1}:s)},
    {...confirmedOpen,title:'Different synthetic plan'},
  ];
  try{
    for(const [index,summary] of variants.entries()){
      await admin.route(groupRoute,route=>route.fulfill({status:200,json:{success:true,data:summary}}),{times:1});
      await (index===0?restorePlan:retryGroupRead).click();
      await retryGroupRead.waitFor({timeout:4000});
      assert.equal(await groupAvailability.count(),0,'An incomplete or unrelated group must not be shown');
      assert.equal(await closeGroup.count(),0);
    }
    await retryGroupRead.click();
    await closeGroup.waitFor();
    assert.equal(await retryGroupRead.count(),0);
    assert.deepEqual(restoreReads,[groupPath,groupPath,groupPath,groupPath]);
    assert.deepEqual(restoreWrites,[]);
  }finally{admin.off('request',logRestore);}
  pass('Restored groups require the saved membership and title, and recovery never changes form state');
  stage='retry a failed group lookup without reissuing a group mutation';
  await admin.route(groupRoute,route=>route.fulfill({status:503,contentType:'application/json',
    body:JSON.stringify({success:false,error:'Synthetic group read unavailable'})}),{times:1});
  await preflight.getByRole('button',{name:'بازکردن طرح',exact:true}).click();
  await retryGroupRead.waitFor({timeout:5000});
  assert.equal(await preflight.getByRole('button',{name:'بستن پاسخ‌دهی همهٔ ورودی‌ها',exact:true}).count(),0);
  assert.equal(await preflight.getByRole('button',{name:'شروع طرح جدید',exact:true}).isEnabled(),true);
  const postRetryMethods=[];
  const captureRetryMethods=r=>{
    const routePath=new URL(r.url()).pathname;
    if(routePath.startsWith('/api/demand/multi-cohort-'))postRetryMethods.push([r.method(),routePath]);
  };
  admin.on('request',captureRetryMethods);
  const currentGroupRead=admin.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname===groupPath);
  await retryGroupRead.click();
  const recoveredGroup=await currentGroupRead;
  assert.equal(recoveredGroup.status(),200);
  assert.equal((await recoveredGroup.json()).data.id,groupId);
  await preflight.getByRole('button',{name:'بستن پاسخ‌دهی همهٔ ورودی‌ها',exact:true}).waitFor();
  assert.equal(await retryGroupRead.count(),0);
  admin.off('request',captureRetryMethods);
  assert.deepEqual(postRetryMethods,[['GET',groupPath]],'Recover state with one read and no write');
  pass('Failed group lookup remains non-actionable and can recover the same group without replaying a mutation');
  stage='discard a delayed group retry when starting a new plan';
  await admin.route(groupRoute,route=>route.fulfill({status:503,contentType:'application/json',
    body:JSON.stringify({success:false,error:'Synthetic second group read unavailable'})}),{times:1});
  await preflight.getByRole('button',{name:'بازکردن طرح',exact:true}).click();
  await retryGroupRead.waitFor();
  let releaseRead, observedRead, finishedRead;
  const readGate=new Promise(resolve=>{releaseRead=resolve;});
  const readObserved=new Promise(resolve=>{observedRead=resolve;});
  const readFinished=new Promise(resolve=>{finishedRead=resolve;});
  await admin.route(groupRoute,async route=>{
    try {
      const actual=await route.fetch();
      observedRead(actual.status());
      await readGate;
      try { await route.fulfill({response:actual}); }
      catch { /* The browser may have already cancelled the superseded GET. */ }
    } finally { finishedRead(); }
  },{times:1});
  try {
    await retryGroupRead.click();
    assert.equal(await Promise.race([readObserved,delay(5000).then(()=>null)]),200);
    await preflight.getByRole('button',{name:'شروع طرح جدید',exact:true}).click();
    releaseRead();
    await readFinished;
    await delay(250);
    assert.equal(await preflight.getByRole('button',{name:'بستن پاسخ‌دهی همهٔ ورودی‌ها',exact:true}).count(),0,
      'A delayed response must not restore lifecycle actions for a cleared plan');
    assert.equal((await api(manager.token,groupPath)).status,'OPEN','Resetting the editor must not mutate the real group');
  } finally { releaseRead(); }
  pass('A stale explicit group retry cannot restore actions after starting a new plan');
  stage='project exact cohort and track forms';
  const firstStudentSurveys=await api(first.token,'/api/demand/surveys?view=student');
  const secondStudentSurveys=await api(second.token,'/api/demand/surveys?view=student');
  const otherStudentSurveys=await api(other.token,'/api/demand/surveys?view=student');
  const groupTitle='Synthetic saved cohort plan';
  assert.equal(firstStudentSurveys.filter(s=>s.title.startsWith(groupTitle)).length,0,'unselected track must not receive the scoped cohort form');
  const secondVisible=secondStudentSurveys.filter(s=>s.title.startsWith(groupTitle));
  const otherVisible=otherStudentSurveys.filter(s=>s.title.startsWith(groupTitle));
  assert.equal(secondVisible.length,1);assert.equal(otherVisible.length,1);
  assert.equal(secondVisible[0].entryYearIds[0],scope.entryYearId);
  assert.equal(otherVisible[0].entryYearIds[0],preflightYear.id);
  assert(!Object.hasOwn(secondVisible[0],'multiCohortGroupId'));
  stage='submit isolated cohort responses';
  const cohortSecondResponse=await api(second.token,'/api/demand/surveys/'+secondVisible[0].id+'/response',200,'PUT',{studentNumber:'1403123457',anticipatedGraduation:'UNKNOWN',courseIds:[courseId,electiveId]});
  assert.equal(cohortSecondResponse.snapshot.curriculumId,chart.id);
  const otherResponse=await api(other.token,'/api/demand/surveys/'+otherVisible[0].id+'/response',200,'PUT',{studentNumber:'1403123458',anticipatedGraduation:'UNKNOWN',courseIds:[courseId]});
  assert.equal(otherResponse.snapshot.curriculumId,preflightChart.id);
  stage='group member private roster authorization';
  await api(manager.token,'/api/demand/multi-cohort-groups/'+groupId+'/participants',403,'POST',{page:1});
  const groupParticipants=await api(exporter.token,'/api/demand/multi-cohort-groups/'+groupId+'/participants',200,'POST',{page:1});
  assert.equal(groupParticipants.groupId,groupId);assert.equal(groupParticipants.total,2);
  assert.deepEqual(groupParticipants.rows.map(r=>r.studentNumber).sort(),['1403123457','1403123458']);
  const groupDetailPath='/api/demand/multi-cohort-groups/'+groupId+'/participants';
  assert(groupParticipants.rows.every(row=>!Object.hasOwn(row,'questionAnswers')));
  const groupDetails=await api(exporter.token,groupDetailPath,200,'POST',{page:1,includeAnswers:true});
  assert(groupDetails.rows.every(row=>Array.isArray(row.questionAnswers)&&row.questionAnswers.length===0));
  await api(manager.token,groupDetailPath,403,'POST',{page:1,includeAnswers:true});
  await api(second.token,groupDetailPath,403,'POST',{page:1,includeAnswers:true});
  await api(exporter.token,groupDetailPath+'/export',400,'POST',{page:1,includeAnswers:true});

  const trackParticipants=await api(exporter.token,'/api/demand/multi-cohort-groups/'+groupId+'/participants',200,'POST',{page:1,track:trackId});
  assert.equal(trackParticipants.total,1);assert.equal(trackParticipants.rows[0].studentNumber,'1403123457');
  const electiveParticipants=await api(exporter.token,'/api/demand/multi-cohort-groups/'+groupId+'/participants',200,'POST',{page:1,course:electiveId});
  assert.equal(electiveParticipants.total,1);assert.equal(electiveParticipants.rows[0].studentNumber,'1403123457');
  const groupExport=await api(exporter.token,'/api/demand/multi-cohort-groups/'+groupId+'/participants/export',200,'POST',{page:1});
  assert.equal(groupExport.groupId,groupId);assert.equal(groupExport.rows.length,2);
  stage='authorized manager opens the combined group roster';
  const exporterPage=exporter.page;
  await exporterPage.goto(origin+'/admin?tab=demand');
  await exporterPage.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}).waitFor();
  await exporterPage.getByRole('button',{name:/Synthetic saved cohort plan.*ورودی/}).first().click();
  const groupReport=exporterPage.getByRole('region',{name:'گزارش خصوصی دانشجویان',exact:true});
  const groupRosterRequest=exporterPage.waitForResponse(r=>new URL(r.url()).pathname.includes('/participants')&&r.request().method()==='POST');
  await groupReport.getByRole('button',{name:'مشاهدهٔ اسامی و درس‌های درخواستی',exact:true}).click();
  const groupRosterHttp=await groupRosterRequest;
  const groupRosterPayload=await groupRosterHttp.json();
  assert.equal(new URL(groupRosterHttp.url()).pathname,'/api/demand/multi-cohort-groups/'+groupId+'/participants','group roster UI must call the group endpoint');
  assert.equal(groupRosterHttp.status(),200,groupRosterPayload.error||'group roster request failed');
  assert.equal(groupRosterPayload.data.total,2,JSON.stringify(groupRosterPayload.data));
  const groupReportStatus=groupReport.getByRole('status').filter({hasText:/۲ دانشجو با این فیلترها/});
  await groupReportStatus.waitFor();
  await groupReport.getByText('1403123457',{exact:true}).waitFor();
  await groupReport.getByText('1403123458',{exact:true}).waitFor();
  assert.equal(groupRosterPayload.data.uniqueStudentCount,2);
  await groupReport.getByRole('button',{name:/^ورودی .*سابقهٔ پاسخ$/}).first().waitFor();
  await groupReport.getByText('درس‌های درخواستی · ۲ درس',{exact:true}).waitFor();
  await groupReport.getByText('درس‌های درخواستی · ۱ درس',{exact:true}).waitFor();
  const sortControl=groupReport.getByRole('combobox',{name:'ترتیب دانشجویان'});
  const sortResponse=exporterPage.waitForResponse(r=>new URL(r.url()).pathname===groupDetailPath&&r.request().method()==='POST'&&r.request().postDataJSON().sort==='courses-desc');
  await sortControl.selectOption('courses-desc');
  assert.equal((await sortResponse).status(),200);
  const groupSorted=await api(exporter.token,groupDetailPath,200,'POST',{page:1,sort:'courses-desc'});
  assert.deepEqual(groupSorted.rows.map(row=>row.courses.length),[2,1]);
  const sortedExport=await api(exporter.token,groupDetailPath+'/export',200,'POST',{page:1,sort:'courses-desc'});
  assert.deepEqual(sortedExport.rows,groupSorted.rows);
  await groupReportStatus.waitFor();
  assert.deepEqual(await groupReport.locator('li > p.font-bold > bdi').allTextContents(),groupSorted.rows.map(row=>row.studentNumber));
  await api(exporter.token,groupDetailPath,400,'POST',{page:1,sort:'invalid'});
  await api(exporter.token,groupDetailPath+'/export',400,'POST',{page:1,sort:'invalid'});
  await sortControl.selectOption('name');
  await groupReportStatus.waitFor();
  pass('Private roster sort is applied before pagination, matches full export and rejects unknown modes');
  await groupReport.getByText(/یک دانشجو ممکن است در چند سابقهٔ تاریخی حضور داشته باشد/).waitFor();

  await groupReport.getByRole('combobox',{name:'درس درخواستی'}).selectOption(electiveId);
  await groupReport.getByRole('status').filter({hasText:/۱ دانشجو با این فیلترها/}).waitFor();
  await groupReport.getByRole('combobox',{name:'وضعیت پاسخ'}).selectOption('without-courses');
  await groupReport.getByRole('status').filter({hasText:/۰ دانشجو با این فیلترها/}).waitFor();
  await groupReport.getByRole('combobox',{name:'وضعیت پاسخ'}).selectOption('with-courses');
  await groupReport.getByRole('status').filter({hasText:/۱ دانشجو با این فیلترها/}).waitFor();
  await groupReport.getByRole('button',{name:'پاک‌کردن همهٔ فیلترها',exact:true}).click();
  await groupReport.getByRole('status').filter({hasText:/۲ دانشجو با این فیلترها/}).waitFor();
  assert.equal(await groupReport.getByRole('combobox',{name:'وضعیت پاسخ'}).inputValue(),'');
  pass('Submitted response-state filters combine with course and reset without inferring nonrespondents');
  pass('Authorized manager sees one private roster across all cohorts, with course filters and historical cohort/track details');
  pass('Atomic multi-cohort group opens all cohort forms; each student receives only their exact cohort and track form');
  pass('Independent cohort choices save, reopen and revise the same plan without publication or student access');
  await preview.getByRole('button',{name:'بستن مقایسهٔ ورودی‌ها',exact:true}).click();
  assert.equal(await preview.getByRole('region',{name:'اعتبارسنجی طرح چندورودی',exact:true}).count(),0);
  pass('Authorized manager previews active cohort charts without creating or publishing a survey');
  stage='manager retries the selected chart without resetting a new survey';
  await createSection.getByRole('combobox',{name:'سال ورود',exact:true}).selectOption(chart.entryYearId);
  const createChart=createSection.getByRole('combobox',{name:'چارت همین رشته، مقطع و ورودی',exact:true});
  if(await createChart.inputValue()===chart.id)await createChart.selectOption('');
  const createChartPath='/api/curriculum/'+encodeURIComponent(chart.id)+'/full';
  const createChartMatch=url=>url.origin===origin&&url.pathname===createChartPath;
  let createChartReads=0,wizardWrites=0,createChartResponse='unavailable';
  const countWizardWrites=request=>{
    if(new URL(request.url()).pathname==='/api/demand/surveys'&&request.method()==='POST')wizardWrites++;
  };
  admin.on('request',countWizardWrites);
  await admin.route(createChartMatch,async route=>{
    createChartReads++;
    if(createChartResponse==='unavailable'){
      return route.fulfill({status:503,json:{success:false,error:'Synthetic new survey chart unavailable'}});
    }
    if(createChartResponse==='wrong-chart'){
      const response=await route.fetch();
      const body=await response.json();
      assert.equal(body.data.curriculum.id,chart.id);
      return route.fulfill({response,json:{...body,data:{...body.data,
        curriculum:{...body.data.curriculum,id:preflightChart.id}}}});
    }
    return route.continue();
  });
  const createDescription=createSection.getByRole('textbox',{name:'توضیحات و اطلاعیه',exact:true});
  const oldCreateDescription=await createDescription.inputValue();
  const typedCreateDescription='Synthetic unsaved survey guidance';
  await createDescription.fill(typedCreateDescription);
  const beforeRetrySurveys=(await api(manager.token,'/api/demand/surveys')).map(item=>item.id).sort();
  await createChart.selectOption(chart.id);
  await admin.getByText('Synthetic new survey chart unavailable',{exact:true}).waitFor();
  const createSearch=createSection.getByRole('searchbox',{name:'جستجوی درس‌های چارت'});
  const creationElective=createSection.getByRole('checkbox',{name:new RegExp(electiveName)});
  assert.equal(await createSearch.isDisabled(),true);
  assert.equal(await createSection.getByRole('button',{name:'ساخت نیازسنجی مستقل برای همین ورودی',exact:true}).isDisabled(),true);
  const failedCreationReads=createChartReads;
  assert(failedCreationReads>0);
  const retryChart=createSection.getByRole('button',{name:'دریافت دوباره درس‌های چارت',exact:true});
  createChartResponse='wrong-chart';
  await retryChart.click({timeout:4000});
  await admin.getByText('پاسخ دریافتی مربوط به چارت انتخاب‌شده نیست؛ دوباره تلاش کن.',{exact:true}).waitFor({timeout:5000});
  assert.equal(await createSearch.isDisabled(),true);
  assert.equal(await creationElective.count(),0);
  assert.equal(await createDescription.inputValue(),typedCreateDescription);
  assert.equal(await createChart.inputValue(),chart.id);
  createChartResponse='correct-chart';
  await retryChart.click({timeout:4000});
  await creationElective.waitFor();
  assert.equal(await createSearch.isEnabled(),true);
  assert.equal(await createChart.inputValue(),chart.id);
  assert.equal(await createDescription.inputValue(),typedCreateDescription);
  assert.equal(await admin.getByText('Synthetic new survey chart unavailable',{exact:true}).count(),0);
  assert.equal(createChartReads,failedCreationReads+2);
  assert.equal(wizardWrites,0);
  assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(item=>item.id).sort(),beforeRetrySurveys);
  await createDescription.fill(oldCreateDescription);
  admin.off('request',countWizardWrites);
  await admin.unroute(createChartMatch);
  pass('New demand survey reloads the same chart without discarding fields or creating a draft');
  stage='find a chart course across keyboard conventions';
  const previousCreateSelection=await creationElective.isChecked();
  for(const query of ['كامپيوتر','qa-۴۲','QA-٤٢']){
    await createSearch.fill(query);
    await creationElective.waitFor({timeout:4000});
    assert.equal(await creationElective.isChecked(),previousCreateSelection);
  }
  await createSearch.fill('no-matching-course-1337');
  await createSection.getByText('در درس‌های قابل انتخاب نتیجه‌ای پیدا نشد.',{exact:true}).waitFor();
  assert.equal(await creationElective.count(),0);
  await createSearch.fill('');
  await creationElective.waitFor();
  stage='manager chooses unambiguous target terms';
  const newTerm=createSection.getByRole('combobox',{name:'نیمسال هدف',exact:true});
  assert.equal(await newTerm.locator(`option[value="${ambiguousTermId}"]`).count(),0);
  assert.equal(await newTerm.inputValue(),termId);
  await admin.getByRole('button',{name:new RegExp(unavailableTitle)}).click();
  stage='manager creation keeps intended choices after a stale existing draft receipt';
  const createTitle=createSection.getByPlaceholder('مثلاً نیازسنجی برق ورودی ۱۴۰۴');
  const createButton=createSection.getByRole('button',{name:'ساخت نیازسنجی مستقل برای همین ورودی',exact:true});
  const originalTitle=await createTitle.inputValue();
  const originalCourse=await creationElective.isChecked();
  const draftBeforeCreate=await api(manager.token,'/api/demand/surveys');
  const existingDraft=draftBeforeCreate.find(item=>item.id===unavailableDraftId);
  assert(existingDraft);
  const scopeUrl=url=>url.origin===origin&&url.pathname==='/api/demand/surveys';
  let createAttempts=0;
  const staleCreate=route=>{
    if(route.request().method()!=='POST')return route.fallback();
    createAttempts++;
    return route.fulfill({status:201,json:{success:true,data:existingDraft}});
  };
  await admin.route(scopeUrl,staleCreate);
  try{
    await createTitle.fill('Synthetic standalone create receipt');
    await creationElective.check();
    await createButton.click();
    await admin.waitForFunction(()=>document.querySelector('input[placeholder="مثلاً نیازسنجی برق ورودی ۱۴۰۴"]')?.disabled===false);
    assert.equal(createAttempts,1);
    assert(await creationElective.isChecked(),'An existing draft receipt must not reset the new form');
    assert.equal(await createTitle.inputValue(),'Synthetic standalone create receipt');
    assert.deepEqual((await api(manager.token,'/api/demand/surveys')).map(x=>x.id).sort(),draftBeforeCreate.map(x=>x.id).sort());
    assert.equal(await createButton.isDisabled(),true);
    await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
    await createButton.waitFor();
    await admin.waitForFunction(()=>[...document.querySelectorAll('button')]
      .some(b=>b.textContent.includes('ساخت نیازسنجی مستقل برای همین ورودی')&&!b.disabled));
    assert.equal(createAttempts,1,'Refresh must not replay the POST');
    assert(await creationElective.isChecked());
  }finally{await admin.unroute(scopeUrl,staleCreate);}
  pass('An existing draft receipt cannot clear a new standalone survey form');

  stage='a fresh list is necessary to confirm a new standalone survey';
  let hideNewDraftOnce=false, savedCreate;
  const createWithLostList=async route=>{
    if(route.request().method()==='POST'){
      createAttempts++;
      const response=await route.fetch();
      assert.equal(response.status(),201);
      savedCreate=(await response.json()).data;
      hideNewDraftOnce=true;
      return route.fulfill({response});
    }
    if(route.request().method()==='GET'&&hideNewDraftOnce){
      hideNewDraftOnce=false;
      return route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable create verification list'}});
    }
    return route.fallback();
  };
  await admin.route(scopeUrl,createWithLostList);
  try{
    await createButton.click();
    await admin.getByRole('alert').filter({hasText:'ساخت فرم تأیید نشد. انتخاب‌ها باقی مانده‌اند'}).waitFor();
    assert.equal(createAttempts,2);
    assert(await creationElective.isChecked());
    assert.equal(await createButton.isDisabled(),true);
    await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
    await admin.getByRole('button',{name:new RegExp(savedCreate.title)}).waitFor();
    assert.equal(createAttempts,2);
    assert(await creationElective.isChecked());
    assert.equal((await api(manager.token,'/api/demand/surveys')).filter(x=>x.id===savedCreate.id).length,1);
  }finally{await admin.unroute(scopeUrl,createWithLostList);}
  const verifiedTitle='Synthetic verified standalone creation';
  await createTitle.fill(verifiedTitle);
  const confirmed=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/demand/surveys'&&r.request().method()==='POST');
  await createButton.click();
  const confirmedResponse=await confirmed;
  assert.equal(confirmedResponse.status(),201);
  await admin.getByRole('status').filter({hasText:'پیش‌نویس مستقل این رشته و ورودی ساخته شد'}).waitFor();
  await admin.getByRole('heading',{name:verifiedTitle,exact:true}).waitFor();
  assert(!(await creationElective.isChecked()));
  await createTitle.fill(originalTitle);
  await creationElective.setChecked(originalCourse);
  pass('Only the exact newly listed standalone draft clears choices and confirms creation');
  await admin.getByRole('button',{name:unavailableTitle,exact:false}).click();
  await admin.getByRole('heading',{name:unavailableTitle,exact:true}).waitFor();
  stage='manager retries the draft chart without dropping unsaved edits';
  const editCatalogPath='/api/curriculum/'+encodeURIComponent(chart.id)+'/full';
  const editCatalogMatch=url=>url.origin===origin&&url.pathname===editCatalogPath;
  const draftWritePath='/api/demand/surveys/'+unavailableDraftId+'/draft';
  let editCatalogReads=0,draftWrites=0,editCatalogUnavailable=true;
  const detectDraftWrite=request=>{
    if(new URL(request.url()).pathname===draftWritePath&&request.method()==='PUT')draftWrites++;
  };
  admin.on('request',detectDraftWrite);
  await admin.route(editCatalogMatch,async route=>{
    editCatalogReads++;
    if(editCatalogUnavailable)await route.fulfill({status:503,json:{success:false,error:'Synthetic draft chart unavailable'}});
    else await route.continue();
  });
  await admin.getByRole('button',{name:'ویرایش سؤال‌ها و زمان‌بندی پیش‌نویس',exact:true}).click();
  const termEditor=admin.getByRole('region',{name:'ویرایش امن فرم پیش‌نویس',exact:true});
  const editTerm=termEditor.getByRole('combobox',{name:'نیمسال مورد نیازسنجی',exact:true});
  const saveTerm=termEditor.getByRole('button',{name:'ذخیره تغییرات پیش‌نویس',exact:true});
  const draftDescription=termEditor.getByRole('textbox',{name:'راهنمای فرم',exact:true});
  await termEditor.getByText('Synthetic draft chart unavailable',{exact:true}).waitFor();
  assert.equal(await editTerm.locator(`option[value="${ambiguousTermId}"]`).count(),0);
  assert.equal(await editTerm.inputValue(),'');
  await editTerm.selectOption(termId);
  assert.equal(await saveTerm.isDisabled(),true,'A valid term must not enable saving against an unverified chart');
  const oldDescription=await draftDescription.inputValue();
  const unsavedDescription='Synthetic unsaved instructions';
  await draftDescription.fill(unsavedDescription);
  const failedEditReads=editCatalogReads;
  assert(failedEditReads>0);
  editCatalogUnavailable=false;
  await termEditor.getByRole('button',{name:'دریافت دوباره درس‌های چارت',exact:true}).click({timeout:4000});
  await termEditor.getByRole('checkbox',{name:new RegExp(electiveName)}).waitFor();
  assert.equal(editCatalogReads,failedEditReads+1);
  assert.equal(draftWrites,0);
  assert.equal(await draftDescription.inputValue(),unsavedDescription);
  assert.equal(await editTerm.inputValue(),termId);
  assert.equal(await saveTerm.isEnabled(),true,'Saving is available only after the chart is verified');
  const persistedDraft=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===unavailableDraftId);
  assert.equal(persistedDraft.description,oldDescription);
  assert.equal(persistedDraft.targetTermId,ambiguousTermId);
  await draftDescription.fill(oldDescription);
  admin.off('request',detectDraftWrite);
  await admin.unroute(editCatalogMatch);
  pass('A manager can retry a failed chart read in place without saving or losing draft edits');
  stage='find an existing draft course across keyboard conventions';
  const draftSearch=termEditor.getByRole('searchbox',{name:'جستجوی دروس پیش‌نویس'});
  const draftElective=termEditor.getByRole('checkbox',{name:new RegExp(electiveName)});
  const previousDraftSelection=await draftElective.isChecked();
  for(const query of ['كامپيوتر','qa-۴۲','QA-٤٢']){
    await draftSearch.fill(query);
    await draftElective.waitFor({timeout:4000});
    assert.equal(await draftElective.isChecked(),previousDraftSelection);
  }
  await draftSearch.fill('no-matching-course-1337');
  await termEditor.getByText('در درس‌های قابل انتخاب نتیجه‌ای پیدا نشد.',{exact:true}).waitFor();
  assert.equal(await draftElective.count(),0);
  await draftSearch.fill('');
  await draftElective.waitFor();
  pass('Demand create and draft search normalize keyboard variants without changing selection');
  stage='manager repairs an ambiguous target term';
  const repairPromise=admin.waitForResponse(r=>new URL(r.url()).pathname===`/api/demand/surveys/${unavailableDraftId}/draft`&&r.request().method()==='PUT');
  await saveTerm.click();
  const repaired=await repairPromise;
  assert.equal(repaired.status(),200);
  assert.equal((await repaired.json()).data.targetTermId,termId);
  await termEditor.waitFor({state:'hidden'});
  pass('Ambiguous target terms are excluded, and a draft can be repaired without guessing a replacement');

  stage='manager selects draft';
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  stage='manager draft response window roundtrip';
  const saveDraftWindow=async edit=>{
    await admin.getByRole('button',{name:'ویرایش سؤال‌ها و زمان‌بندی پیش‌نویس',exact:true}).click();
    const editor=admin.getByRole('region',{name:'ویرایش امن فرم پیش‌نویس',exact:true});
    await edit(editor);
    const pending=admin.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/draft'&&r.request().method()==='PUT');
    await editor.getByRole('button',{name:'ذخیره تغییرات پیش‌نویس',exact:true}).click();
    const result=await pending;
    assert.equal(result.status(),200);
    await editor.waitFor({state:'hidden'});
    const saved=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id);
    return {sent:result.request().postDataJSON(),saved};
  };
  stage='general survey draft includes only eligible track electives';
  const withElective=await saveDraftWindow(async editor=>{
    await editor.getByRole('checkbox',{name:new RegExp(electiveName)}).check();
    assert.equal(await editor.getByRole('checkbox',{name:/Synthetic track requirement/}).count(),0);
  });
  assert.deepEqual(withElective.saved.courseIds,[courseId,electiveId]);
  const withoutElective=await saveDraftWindow(editor=>editor.getByRole('checkbox',{name:new RegExp(electiveName)}).uncheck());
  assert.deepEqual(withoutElective.saved.courseIds,[courseId]);
  pass('General survey draft can select an active track elective, but not a track requirement');
  stage='manager draft response window roundtrip';
  const unchanged=await saveDraftWindow(editor=>editor.locator('label').filter({hasText:'راهنمای فرم'}).locator('textarea').fill('Edited description'));
  assert.equal(unchanged.saved.description,'Edited description');
  assert.equal(unchanged.saved.startsAt,startsAt,'editing a description must preserve the exact start instant');
  assert.equal(unchanged.saved.endsAt,endsAt,'editing a description must preserve the exact end instant');
  assert(!Object.hasOwn(unchanged.sent,'startsAt')&&!Object.hasOwn(unchanged.sent,'endsAt'));
  const changed=await saveDraftWindow(editor=>editor.locator('label').filter({hasText:'پایان پاسخ‌دهی'}).locator('input[type=datetime-local]').fill('2099-12-10T12:30'));
  assert(!Object.hasOwn(changed.sent,'startsAt'));
  assert.equal(changed.saved.startsAt,startsAt);
  assert.equal(changed.saved.endsAt,'2099-12-10T12:30:00.000Z');
  const cleared=await saveDraftWindow(editor=>editor.locator('label').filter({hasText:'شروع پاسخ‌دهی'}).locator('input[type=datetime-local]').fill(''));
  assert.equal(cleared.sent.startsAt,null);
  assert(!Object.hasOwn(cleared.sent,'endsAt'));
  assert.equal(cleared.saved.startsAt,undefined);
  assert.equal(cleared.saved.endsAt,changed.saved.endsAt);
  pass('Draft editor preserves exact untouched bounds, updates one bound and explicitly clears a bound');
  stage='manager cannot reset or open an actively edited draft';
  let activeDraftWrites=0,activeStatusWrites=0,draftLookupReads=0;
  const countActiveWrites=request=>{
    const url=new URL(request.url()),pathname=url.pathname;
    if(pathname==='/api/demand/surveys'&&!url.search&&request.method()==='GET')draftLookupReads++;
    if(request.method()!=='PUT')return;
    if(pathname===endpoint+'/draft')activeDraftWrites++;
    if(pathname===endpoint+'/status')activeStatusWrites++;
  };
  admin.on('request',countActiveWrites);
  const editDraftButton=admin.getByRole('button',{name:'ویرایش سؤال‌ها و زمان‌بندی پیش‌نویس',exact:true});
  const openDraftButton=admin.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true});
  await editDraftButton.click();
  const activeEditor=admin.getByRole('region',{name:'ویرایش امن فرم پیش‌نویس',exact:true});
  const activeDescription=activeEditor.getByRole('textbox',{name:'راهنمای فرم',exact:true});
  const finalDraftDescription='Synthetic final instructions before opening';
  await activeDescription.fill(finalDraftDescription);
  assert.equal(await editDraftButton.isDisabled(),true,'Reopening the current editor must not reset unsaved work');
  assert.equal(await openDraftButton.isDisabled(),true,'An unsaved draft must not publish the older saved form');
  await activeEditor.getByRole('status').filter({hasText:'برای بازکردن فرم'}).waitFor();
  await editDraftButton.evaluate(button=>button.click());
  await openDraftButton.evaluate(button=>button.click());
  assert.equal(await activeDescription.inputValue(),finalDraftDescription);
  assert.equal(activeDraftWrites,0);
  assert.equal(activeStatusWrites,0);
  const attemptSave=activeEditor.getByRole('button',{name:'ذخیره تغییرات پیش‌نویس',exact:true});
  const matchDraftWrite=url=>url.origin===origin&&url.pathname===endpoint+'/draft';
  const verifyDraft=activeEditor.getByRole('button',{name:'بررسی نسخهٔ ذخیره‌شده',exact:true});
  const matchDraftList=url=>url.origin===origin&&url.pathname==='/api/demand/surveys'&&!url.search;
  const checkDraftWithoutWriting=async()=>{
    assert(await attemptSave.isDisabled(),'An unresolved save must not be sent again');
    assert(await openDraftButton.isDisabled(),'An unresolved draft must not be published');
    const before=activeDraftWrites,readsBefore=draftLookupReads;
    const read=admin.waitForResponse(r=>matchDraftList(new URL(r.url()))&&r.request().method()==='GET');
    await verifyDraft.click();
    await read;
    assert.equal(activeDraftWrites,before);
    assert.equal(draftLookupReads,readsBefore+1);
  };
  await admin.route(matchDraftWrite,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic draft save unavailable'}}),{times:1});
  await attemptSave.click();
  await admin.getByText('Synthetic draft save unavailable',{exact:true}).waitFor();
  await verifyDraft.waitFor({timeout:3000});
  await checkDraftWithoutWriting();
  assert.equal(await activeDescription.inputValue(),finalDraftDescription);
  assert.equal(await openDraftButton.isDisabled(),true);
  assert.equal(activeDraftWrites,1);
  assert.equal(activeStatusWrites,0);
  stage='draft save receipts must match the requested form and edit';
  const beforeReceipt=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id);
  const badReceipt=admin.getByRole('alert').filter({hasText:'ذخیرهٔ همین پیش‌نویس تأیید نشد'});
  for(const variant of [
    {...beforeReceipt,id:'synthetic-different-draft',description:finalDraftDescription},
    {...beforeReceipt,status:'OPEN',description:finalDraftDescription},
    {...beforeReceipt,description:finalDraftDescription,courseIds:[]},
    {...beforeReceipt,description:finalDraftDescription,questions:null},
    {id:draft.id,status:'DRAFT',description:finalDraftDescription},
  ]){
    await admin.route(matchDraftWrite,route=>route.fulfill({status:200,json:{success:true,data:variant}}),{times:1});
    await attemptSave.click();
    await badReceipt.waitFor({timeout:3000});
    await checkDraftWithoutWriting();
    await verifyDraft.waitFor({state:'hidden'});
    assert.equal(await activeDescription.inputValue(),finalDraftDescription);
    assert.equal(await openDraftButton.isDisabled(),true);
    assert.deepEqual((await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id),beforeReceipt);
  }
  await admin.route(matchDraftWrite,route=>route.fulfill({status:200,json:{
    success:'true',data:{...beforeReceipt,description:finalDraftDescription},
  }}),{times:1});
  await attemptSave.click();
  await badReceipt.waitFor({timeout:3000});
  await checkDraftWithoutWriting();
  await verifyDraft.waitFor({state:'hidden'});
  assert.equal(await activeDescription.inputValue(),finalDraftDescription);
  assert.equal(await openDraftButton.isDisabled(),true);
  assert.equal(activeDraftWrites,7);
  assert.equal(activeStatusWrites,0);
  const draftSaved=admin.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/draft'&&r.request().method()==='PUT');
  await attemptSave.click();
  assert.equal((await draftSaved).status(),200);
  await activeEditor.waitFor({state:'hidden'});
  assert.equal(await openDraftButton.isEnabled(),true);
  assert.equal(activeDraftWrites,8);
  assert.equal(activeStatusWrites,0);
  pass('Only a matching draft receipt clears the editor and enables publication');
  const reviewedDraft=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id);
  assert.equal(reviewedDraft.description,finalDraftDescription);
  assert.equal(reviewedDraft.status,'DRAFT');
  stage='manager recovers the actual committed draft after a lost response using one read per check';
  const afterLostDescription='Synthetic instructions recovered after lost acknowledgement';
  await editDraftButton.click();
  await activeDescription.fill(afterLostDescription);
  const oldManagedRow=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id);
  await admin.route(matchDraftWrite,async route=>{
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    await route.abort('failed');
  },{times:1});
  await attemptSave.click();
  await verifyDraft.waitFor({timeout:5000});
  assert.equal(await activeDescription.inputValue(),afterLostDescription);
  const actualManagedRow=(await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id);
  assert.equal(actualManagedRow.description,afterLostDescription);
  for(const syntheticList of [
    {status:503,json:{success:false}},
    {status:200,json:{success:true,data:[actualManagedRow,actualManagedRow]}},
    {status:200,json:{success:true,data:[{...actualManagedRow,campusId:'wrong-campus'}]}},
    {status:200,json:{success:true,data:[{...actualManagedRow,description:'A newer competing edit'}]}},
  ]){
    await admin.route(matchDraftList,route=>route.fulfill(syntheticList),{times:1});
    await checkDraftWithoutWriting();
    await admin.getByText('نسخهٔ فعلی با تغییرات شما مطابقت ندارد یا در دسترس نیست.',{exact:false}).waitFor();
    assert.equal(await activeDescription.inputValue(),afterLostDescription);
    assert(await attemptSave.isDisabled());
  }
  await checkDraftWithoutWriting();
  await activeEditor.waitFor({state:'hidden'});
  assert.equal(activeDraftWrites,9);
  assert.equal(activeStatusWrites,0);
  assert.equal(await openDraftButton.isEnabled(),true);
  assert.notEqual(actualManagedRow.updatedAt,oldManagedRow.updatedAt);
  assert.equal((await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id)?.status,'DRAFT');
  admin.off('request',countActiveWrites);
  pass('A lost draft acknowledgment is reconciled without resending the edit or publishing; failed, duplicate, wrong-scope, and different reads retain the editor');
  pass('An open editor preserves unsaved draft instructions and requires an explicit save before publication');
  stage='manager opens draft';
  await admin.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true}).click();
  await admin.getByRole('button',{name:'بستن نیازسنجی',exact:true}).waitFor();
  assert(!(await api(other.token,'/api/demand/surveys')).some(s=>s.id===draft.id));
  await api(other.token,endpoint+'/response',404,'PUT',{studentNumber:'1405000003',anticipatedGraduation:'NO',courseIds:[courseId],answers:{choice:'Morning'}});
  pass('Manager opens scoped form; other cohort cannot see or submit it');
  stage='manager can share a confirmed demand form when clipboard access fails';
  await admin.evaluate(()=>{
    let count=0;
    window.qaSharedLinks=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async url=>{
      window.qaSharedLinks.push(url);
      if(++count===1)throw new DOMException('Synthetic clipboard denial','NotAllowedError');
      if(count===2)await new Promise((_,reject)=>{window.qaDenyClipboard=()=>reject(new DOMException('Synthetic late denial','NotAllowedError'));});
    }}});
  });
  const expectedShare=origin+'/dashboard?tab=demand&survey='+encodeURIComponent(draft.id);
  const share=admin.getByRole('button',{name:'کپی لینک امن فرم برای دانشجویان',exact:true});
  const shareField=admin.getByRole('textbox',{name:'لینک این فرم برای دانشجویان',exact:true});
  const manualShare=admin.getByText('کپی خودکار انجام نشد؛ لینک را دستی کپی کنید.',{exact:true});
  let shareWrites=0;
  const onShareWrite=request=>{if(request.method()!=='GET'&&new URL(request.url()).pathname.startsWith('/api/demand/'))shareWrites++;};
  admin.on('request',onShareWrite);
  await share.focus();
  await share.press('Enter');
  await manualShare.waitFor({timeout:5000});
  assert.equal(await shareField.inputValue(),expectedShare);
  assert.equal(await shareField.evaluate(el=>el.readOnly && document.activeElement===el && el.selectionStart===0 && el.selectionEnd===el.value.length),true);
  await share.click();
  await admin.waitForFunction(()=>typeof window.qaDenyClipboard==='function');
  await admin.getByRole('button',{name:new RegExp(unavailableTitle)}).click();
  await admin.getByRole('heading',{name:unavailableTitle,exact:true}).waitFor();
  await admin.evaluate(async()=>{
    window.qaDenyClipboard();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  assert.equal(await shareField.count(),0);
  assert.equal(await manualShare.count(),0);
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  await share.click();
  await admin.getByText(/لینک ورود به همین فرم کپی شد/).waitFor();
  assert.equal(await shareField.inputValue(),expectedShare);
  assert.deepEqual(await admin.evaluate(()=>window.qaSharedLinks),[expectedShare,expectedShare,expectedShare]);
  assert.equal(shareWrites,0);
  admin.off('request',onShareWrite);
  pass('A scoped manager can copy an exact invitation manually when clipboard access fails; late errors cannot relabel a different form');
  {
    stage='template use does not replace an in-progress manager draft without confirmation';
    const createBuilder=admin.getByRole('region',{name:'تعریف نیازسنجی برای رشته و ورودی مستقل',exact:true});
    const createTitle=createBuilder.getByRole('textbox',{name:'عنوان نیازسنجی',exact:true});
    const createDescription=createBuilder.getByRole('textbox',{name:'توضیحات و اطلاعیه',exact:true});
    const createStarts=createBuilder.locator('input[type=datetime-local]').first();
    const reuse=admin.getByRole('button',{name:'استفاده از این فرم به‌عنوان الگو',exact:true});
    const replaceTemplate=admin.getByRole('alertdialog',{name:'جایگزینی پیش‌نویس با الگو؟',exact:true});
    const keepTemplate=replaceTemplate.getByRole('button',{name:'ادامهٔ ویرایش پیش‌نویس',exact:true});
    let templateWrites=0;
    const onTemplateWrite=request=>{
      if(request.method()!=='GET'&&new URL(request.url()).pathname.startsWith('/api/demand/'))templateWrites++;
    };
    admin.on('request',onTemplateWrite);
    await createTitle.fill('Unsaved manager draft');
    await createDescription.fill('Unsaved details');
    await createStarts.fill('2099-12-30T09:00');
    await reuse.focus();
    await reuse.press('Enter');
    await keepTemplate.waitFor({timeout:5000});
    assert.equal(await keepTemplate.evaluate(el=>document.activeElement===el),true);
    await admin.keyboard.press('Escape');
    await replaceTemplate.waitFor({state:'hidden'});
    assert.equal(await reuse.evaluate(el=>document.activeElement===el),true);
    assert.equal(await createTitle.inputValue(),'Unsaved manager draft');
    assert.equal(await createDescription.inputValue(),'Unsaved details');
    assert.equal(await createStarts.inputValue(),'2099-12-30T09:00');
    stage='a duplicate chart cannot replace an unsaved manager draft';
    const chartList=url=>url.origin===origin&&url.pathname==='/api/curriculum';
    const duplicateChartList=async route=>{
      const response=await route.fetch();
      const payload=await response.json();
      const chart=payload.data.find(row=>row.id===draft.curriculumId);
      assert(chart,'Synthetic template source chart must be in the manager list');
      return route.fulfill({response,json:{...payload,data:[
        ...payload.data,{...chart,status:'archived',version:'synthetic-duplicate'},
      ]}});
    };
    const refreshManager=admin.getByRole('button',{name:'به‌روزرسانی',exact:true});
    await admin.route(chartList,duplicateChartList);
    try{
      await refreshManager.click();
      await reuse.click();
      await replaceTemplate.getByRole('button',{name:'جایگزینی با الگو',exact:true}).click();
      await replaceTemplate.waitFor({state:'hidden'});
      assert.equal(await createTitle.inputValue(),'Unsaved manager draft');
      assert.equal(await createDescription.inputValue(),'Unsaved details');
      assert.equal(await createStarts.inputValue(),'2099-12-30T09:00');
      assert.equal(templateWrites,0);
      await admin.getByRole('alert').filter({hasText:'چارت معتبر و یکتای این فرم در دسترس نیست.'}).waitFor();
    }finally{await admin.unroute(chartList,duplicateChartList);}
    pass('An ambiguous chart cannot replace a local manager draft or send a write');
    await refreshManager.click();
    await reuse.click();
    await replaceTemplate.getByRole('button',{name:'جایگزینی با الگو',exact:true}).click();
    await replaceTemplate.waitFor({state:'hidden'});
    assert.equal(await createTitle.inputValue(),title+' (نسخه جدید)');
    assert.equal(await createTitle.evaluate(el=>document.activeElement===el),true);
    assert.equal(await createDescription.inputValue(),afterLostDescription);
    assert.equal(await createStarts.inputValue(),'');
    assert.equal(templateWrites,0);
    admin.off('request',onTemplateWrite);
    pass('Copying a saved demand template preserves an unsaved draft until confirmation, with no writes');
  }
  stage='student demand list failure does not mean there are no forms';
  const surveyPage=first.page;
  const surveyListMatcher=url=>url.origin===origin&&url.pathname==='/api/demand/surveys'&&url.searchParams.get('view')==='student';
  const surveyResponseMatcher=url=>url.origin===origin&&url.pathname===endpoint+'/response';
  let failList=true,failDetail=true,surveyWrites=0;
  const listRoute=route=>failList
    ?route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable survey list'}})
    :route.fallback();
  const detailRoute=route=>{
    if(route.request().method()==='PUT')surveyWrites++;
    if(failDetail&&route.request().method()==='GET')
      return route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable saved response'}});
    return route.fallback();
  };
  await surveyPage.route(surveyListMatcher,listRoute);
  await surveyPage.route(surveyResponseMatcher,detailRoute);
  await surveyPage.goto(origin+'/dashboard?tab=demand');
  const listFailure=surveyPage.getByRole('alert').filter({hasText:'Synthetic unavailable survey list'});
  const detailFailure=surveyPage.getByRole('alert').filter({hasText:'Synthetic unavailable saved response'});
  const refreshList=surveyPage.getByRole('button',{name:'به‌روزرسانی',exact:true});
  const emptyList=surveyPage.getByText('فعلاً نیازسنجی قابل دسترسی وجود ندارد.',{exact:true});
  await listFailure.waitFor();
  assert.equal(await emptyList.count(),0,'An unavailable list is not a verified empty list');
  failList=false;
  await refreshList.click();
  const surveyChoice=surveyPage.getByRole('button',{name:new RegExp(title)});
  await surveyChoice.click();
  await detailFailure.waitFor();
  stage='student demand detail retry clears stale error and performs no write';
  const responseSave=surveyPage.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true});
  assert(await responseSave.isDisabled());
  failDetail=false;
  await surveyPage.getByRole('button',{name:'تلاش دوباره برای دریافت اطلاعات همین فرم',exact:true}).click();
  await detailFailure.waitFor({state:'hidden',timeout:5000});
  await surveyPage.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert.equal(surveyWrites,0);
  stage='student demand failed refresh cannot keep a stale form editable';
  failList=true;
  await refreshList.click();
  await listFailure.waitFor();
  assert(await surveyChoice.isDisabled());
  assert.equal(await responseSave.count(),0);
  failList=false;
  await refreshList.click();
  await surveyChoice.waitFor();
  await surveyPage.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert.equal(surveyWrites,0);
  await surveyPage.unroute(surveyListMatcher,listRoute);
  await surveyPage.unroute(surveyResponseMatcher,detailRoute);
  pass('Failed and recovered demand reads never misrepresent availability or mutate a response');
  stage='signed-out student invitation';
  const invitation='/dashboard?tab=demand&survey='+encodeURIComponent(draft.id);
  const invited=await login(accounts[0],invitation);
  assert.equal(invited.page.url(),origin+invitation);
  await invited.page.getByRole('heading',{name:title,exact:true}).waitFor();
  const invitedOther=await login(accounts[2],invitation);
  assert.equal(invitedOther.page.url(),origin+invitation);
  await invitedOther.page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}).waitFor();
  assert.equal(await invitedOther.page.getByRole('heading',{name:title,exact:true}).count(),0);
  assert(!(await api(invitedOther.token,'/api/demand/surveys')).some(s=>s.id===draft.id));
  pass('A real signed-out invitation survives login without revealing an out-of-scope form');
  stage='two independent student submissions';
  const form=p=>p.getByRole('heading',{name:title,exact:true}).locator('..');
  async function studentPage(student){
    await student.page.goto(origin+'/dashboard?tab=demand');
    await student.page.getByRole('button',{name:new RegExp(title)}).waitFor();
    await student.page.getByRole('button',{name:new RegExp(title)}).click();
    await student.page.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  }
  async function submit(student,number,choice,checked){
    const p=student.page,section=form(p);
    await section.getByPlaceholder('شماره دانشجویی خودت').fill(number);
    await section.getByRole('checkbox').setChecked(checked);
    await section.getByRole('radio',{name:choice,exact:true}).check();
    const response=p.waitForResponse(res=>new URL(res.url()).pathname===endpoint+'/response'&&res.request().method()==='PUT');
    await section.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true}).click();
    assert.equal((await response).status(),200);
    await p.getByRole('status').filter({hasText:'پاسخ نیازسنجی ذخیره شد.'}).waitFor();
  }
  stage='manual refresh and form switch preserve unsaved responses unless explicitly discarded';
  const alternateTitle='Synthetic alternate demand form';
  const alternate=await api(manager.token,'/api/demand/surveys',201,'POST',{...scope,entryYearId:undefined,
    curriculumId:chart.id,entryYearIds:[chart.entryYearId],targetTermId:termId,title:alternateTitle,
    trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2},questions:[]});
  await api(manager.token,'/api/demand/surveys/'+encodeURIComponent(alternate.id)+'/status',200,'PUT',{status:'OPEN'});
  await studentPage(first);
  const firstForm=form(first.page);
  const number=firstForm.getByPlaceholder('شماره دانشجویی خودت');
  await number.fill('1405000001');
  await firstForm.getByRole('checkbox').check();
  await firstForm.getByRole('radio',{name:'Morning',exact:true}).check();
  const refresh=first.page.getByRole('button',{name:'به‌روزرسانی',exact:true});
  const confirmation=first.page.getByRole('alertdialog',{name:'تغییرات ذخیره‌نشده',exact:true});
  const keep=confirmation.getByRole('button',{name:'ادامهٔ ویرایش',exact:true});
  const discard=confirmation.getByRole('button',{name:'کنار گذاشتن تغییرات',exact:true});
  const alternateButton=first.page.getByRole('button',{name:new RegExp(alternateTitle)});
  await refresh.click();
  await confirmation.waitFor({timeout:3000});
  assert.equal(await keep.evaluate(el=>document.activeElement===el),true);
  await first.page.keyboard.press('Escape');
  await confirmation.waitFor({state:'hidden'});
  assert.equal(await refresh.evaluate(el=>document.activeElement===el),true);
  assert.equal(await number.inputValue(),'1405000001');
  assert(await firstForm.getByRole('radio',{name:'Morning',exact:true}).isChecked());
  await alternateButton.click();
  await confirmation.waitFor();
  await keep.click();
  assert(await firstForm.getByRole('checkbox').isChecked());
  assert.equal(await api(first.token,endpoint+'/response'),null);
  await alternateButton.click();
  await discard.click();
  await first.page.getByRole('heading',{name:alternateTitle,exact:true}).waitFor();
  const noDraftNumber=first.page.getByPlaceholder('شماره دانشجویی خودت');
  await first.page.waitForFunction(()=>document.querySelector('input[placeholder="شماره دانشجویی خودت"]')?.disabled===false);
  assert.equal(await noDraftNumber.inputValue(),'');
  await first.page.getByRole('button',{name:new RegExp(title)}).click();
  await firstForm.getByRole('radio',{name:'Morning',exact:true}).waitFor();
  assert.equal(await confirmation.count(),0);
  assert(!(await firstForm.getByRole('checkbox').isChecked()));
  const evening=firstForm.getByRole('radio',{name:'Evening',exact:true});
  await evening.check();
  await refresh.click();
  const refreshed=first.page.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/response'&&r.request().method()==='GET');
  await discard.click();
  assert.equal((await refreshed).status(),200);
  await firstForm.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert(!(await evening.isChecked()));
  pass('Unsaved responses remain on cancel; explicit discard refreshes or switches without carrying fields');
  await studentPage(first);await submit(first,'1405000001','Morning',true);
  stage='student save rejects a stale receipt for the same student and survey';
  const originalReceipt=await api(first.token,endpoint+'/response');
  const responsePath=url=>url.pathname===endpoint+'/response';
  let staleWrites=0;
  const duplicateReceipt=async route=>{
    if(route.request().method()!=='PUT')return route.fallback();
    staleWrites++;
    await route.fulfill({status:200,json:{success:true,data:originalReceipt}});
  };
  await first.page.route(responsePath,duplicateReceipt);
  try{
    await number.fill('۱۴۰۵۰۰۰۰۹۹');
    await firstForm.getByRole('checkbox').uncheck();
    await evening.check();
    await firstForm.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true}).click();
    await firstForm.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
    assert.equal(staleWrites,1);
    assert.equal(await number.inputValue(),'۱۴۰۵۰۰۰۰۹۹','A stale receipt must not overwrite the student number');
    assert(await evening.isChecked(),'A stale receipt must not overwrite the answer');
    assert(!(await firstForm.getByRole('checkbox').isChecked()),'A stale receipt must not restore a removed course');
    assert.equal(await first.page.getByRole('status').filter({hasText:'پاسخ نیازسنجی ذخیره شد.'}).count(),0);
    assert.deepEqual(await api(first.token,endpoint+'/response'),originalReceipt);
  }finally{await first.page.unroute(responsePath,duplicateReceipt);}
  await submit(first,'۱۴۰۵۰۰۰۰۰۱','Morning',true);
  assert.equal(await number.inputValue(),'1405000001');
  pass('Only a matching student receipt confirms a save and restores the canonical student number');
  stage='student checks a lost save acknowledgment without resending the response';
  let confirmReads=0,lostWrites=0,confirmMode='fail',recoveryReceipt;
  const lostSave=async route=>{
    if(route.request().method()==='PUT'){
      lostWrites++;
      if(lostWrites===1){
        const persisted=await route.fetch();
        assert.equal(persisted.status(),200);
        recoveryReceipt=(await persisted.json()).data;
      }
      return route.abort();
    }
    confirmReads++;
    if(confirmMode==='fail')return route.abort();
    if(confirmMode==='stale')return route.fulfill({status:200,json:{success:true,data:originalReceipt}});
    if(confirmMode==='other')return route.fulfill({status:200,json:{success:true,data:{...recoveryReceipt,userId:'other-student'}}});
    return route.fallback();
  };
  await first.page.route(responsePath,lostSave);
  try{
    await firstForm.getByRole('checkbox').uncheck();
    await evening.check();
    await firstForm.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true}).click();
    const verifySave=firstForm.getByRole('button',{name:'بررسی پاسخ ذخیره‌شده',exact:true});
    await verifySave.waitFor({timeout:3000});
    assert.equal(lostWrites,1);
    assert.equal(confirmReads,0);
    assert.equal((await api(first.token,endpoint+'/response')).answers.choice,'Evening');
    for(const mode of ['fail','stale','other']){
      confirmMode=mode;
      const before=confirmReads;
      await verifySave.click();
      await firstForm.locator('button:not([disabled])').filter({hasText:'بررسی پاسخ ذخیره‌شده'}).waitFor();
      assert.equal(confirmReads,before+1);
      assert.equal(lostWrites,1);
      assert(await evening.isChecked(),'An inconclusive read must preserve the draft answer');
      assert(!(await firstForm.getByRole('checkbox').isChecked()),'An inconclusive read must preserve selected courses');
      assert.equal(await first.page.getByRole('status').filter({hasText:'پاسخ نیازسنجی ذخیره شد.'}).count(),0);
    }
    confirmMode='match';
    await verifySave.click();
    await first.page.getByRole('status').filter({hasText:'پاسخ نیازسنجی ذخیره شد.'}).waitFor();
    assert.equal(confirmReads,4);
    assert.equal(lostWrites,1);
    assert(await evening.isChecked());
    assert(!(await firstForm.getByRole('checkbox').isChecked()));
    assert.equal(await verifySave.count(),0);
  }finally{await first.page.unroute(responsePath,lostSave);}
  await submit(first,'1405000001','Morning',true);
  pass('A lost acknowledgment can be verified with one read per click, preserving drafts on failed, older, or wrong-account reads');
  stage='review confirmed demand response';
  const reviewSaved=first.page.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/response'&&r.request().method()==='GET');
  await refresh.click();
  assert.equal((await reviewSaved).status(),200);
  await firstForm.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert.equal(await confirmation.count(),0);
  assert(await firstForm.getByRole('radio',{name:'Morning',exact:true}).isChecked());
  await studentPage(second);await submit(second,'1405000002','Evening',true);
  const firstResponse=await api(first.token,endpoint+'/response');
  const secondResponse=await api(second.token,endpoint+'/response');
  assert.notEqual(firstResponse.id,secondResponse.id);
  assert.notEqual(firstResponse.userId,secondResponse.userId);
  assert.equal(firstResponse.snapshot.curriculumId,chart.id);
  assert.equal(secondResponse.snapshot.curriculumId,chart.id);
  assert.equal(secondResponse.answers.choice,'Evening');
  await api(first.token,endpoint+'/report',403);
  pass('Independent student submissions and response ownership verified');
  stage='an unanswered survey uses the current profile identifier, not the previous response';
  const correctedNumber='1405000101';
  const correctedResponse=await api(first.token,'/api/demand/surveys/'+alternate.id+'/response',200,'PUT',
    {studentNumber:correctedNumber,anticipatedGraduation:'UNKNOWN',courseIds:[courseId],answers:{}});
  assert.equal(correctedResponse.studentNumber,correctedNumber);
  assert.equal((await api(first.token,'/api/student/profile')).profile.studentNumber,correctedNumber);
  const unansweredTitle='Synthetic first response after correcting profile identifier';
  const unanswered=await api(manager.token,'/api/demand/surveys',201,'POST',{...scope,entryYearId:undefined,
    curriculumId:chart.id,entryYearIds:[chart.entryYearId],targetTermId:termId,title:unansweredTitle,
    trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2},questions:[]});
  await api(manager.token,'/api/demand/surveys/'+unanswered.id+'/status',200,'PUT',{status:'OPEN'});
  await studentPage(first);
  await firstForm.getByRole('radio',{name:'Morning',exact:true}).waitFor();
  assert.equal(await number.inputValue(),'1405000001','The existing response keeps its recorded identifier');
  await first.page.getByRole('button',{name:new RegExp(unansweredTitle)}).click();
  const unansweredForm=first.page.getByRole('heading',{name:unansweredTitle,exact:true}).locator('..');
  await unansweredForm.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert.equal(await unansweredForm.getByPlaceholder('شماره دانشجویی خودت').inputValue(),correctedNumber);
  assert.equal(await api(first.token,'/api/demand/surveys/'+unanswered.id+'/response'),null);
  await first.page.getByRole('button',{name:new RegExp(title)}).click();
  assert.equal(await confirmation.count(),0,'The automatic profile identifier is not an edit');
  await firstForm.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor();
  assert.equal(await number.inputValue(),'1405000001');
  pass('Historical identifiers remain on their response; unanswered forms use the latest confirmed profile identifier');
  stage='manager aggregate privacy and counts';
  async function verifyReport(count){
    await admin.reload({waitUntil:'domcontentloaded'});
    await admin.getByRole('button',{name:new RegExp(title)}).click();
    const participants=admin.getByText('تعداد دانشجویان پاسخ‌دهنده',{exact:true}).locator('..').locator('strong');
    await participants.filter({hasText:/^2$/}).waitFor();
    const bar=admin.getByRole('region',{name:'تصمیم‌یار عرضهٔ درس'}).getByRole('progressbar');
    assert.equal(await bar.getAttribute('aria-valuenow'),String(count));
    const stats=await api(manager.token,endpoint+'/report');
    assert.equal(stats.participantCount,2);assert.equal(stats.byCourse[0].count,count);
    const coverage=admin.getByRole('region',{name:'پوشش فهرست دانشجویان واجد شرایط',exact:true});
    await coverage.getByText('قابل محاسبه نیست',{exact:true}).waitFor();
    assert.equal(await coverage.getByText('نامشخص',{exact:true}).count(),2);
    assert.equal(await coverage.getByText('پاسخ‌های ثبت‌شده',{exact:true}).locator('..').locator('dd').innerText(),'۲');
    assert.equal(await coverage.getByRole('button').count(),0,'Unavailable roster must not offer an inferred nonrespondent list');
    assert(!JSON.stringify(stats).includes('1405000001')&&!JSON.stringify(stats).includes('1405000002'));
    assert.equal(await admin.getByRole('button',{name:/CSV با مشخصات دانشجویان/}).count(),0);
    await api(manager.token,endpoint+'/export.csv?format=json',403);
    await api(manager.token,endpoint+'/answers.csv?format=json',403);
    await api(manager.token,endpoint+'/participants',403);
    assert.equal(await admin.getByRole('button',{name:'مشاهدهٔ اسامی و درس‌های درخواستی',exact:true}).count(),0);
  }
  await verifyReport(2);
  pass('Manager sees exact counts without personal export permission');
  {
    stage='a current manager report must match the selected form and complete its totals';
    const currentReportUrl=origin+endpoint+'/report';
    const expected=await api(manager.token,endpoint+'/report');
    const other=await api(manager.token,'/api/demand/surveys/'+encodeURIComponent(alternate.id)+'/report');
    const managerCounts=admin.getByText('تعداد دانشجویان پاسخ‌دهنده',{exact:true}).locator('..').locator('strong');
    const retry=admin.getByRole('button',{name:'تلاش دوباره برای دریافت اطلاعات همین فرم',exact:true});
    const invalid=admin.getByText('گزارش دریافتی با این نیازسنجی مطابقت ندارد یا کامل نیست.',{exact:true});
    const changes=[];
    const watch=request=>{
      if(new URL(request.url()).pathname.startsWith('/api/demand/')&&request.method()!=='GET')changes.push(request.method());
    };
    admin.on('request',watch);
    for(const [index,data] of [other,{...expected,byCourse:undefined},{...expected,participation:{}}].entries()){
      await admin.route(currentReportUrl,route=>route.fulfill({status:200,json:{success:true,data}}),{times:1});
      if(index===0)await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
      else await retry.click();
      await invalid.waitFor({timeout:5000});
      assert.equal(await managerCounts.innerText(),'—');
      assert.equal(await admin.getByRole('region',{name:'برنامه‌ریزی ظرفیت گروه‌های درسی',exact:true}).count(),0);
    }
    await retry.click();
    await managerCounts.filter({hasText:/^2$/}).waitFor();
    assert.deepEqual(changes,[]);
    admin.off('request',watch);
    pass('Current manager report rejects another form and incomplete statistics; one read-only retry restores exact counts');
  }
  stage='same-form capacity assumptions survive report failure and refetch without stale results';
  const capacityPlanner=admin.getByRole('region',{name:'برنامه‌ریزی ظرفیت گروه‌های درسی',exact:true});
  const baseCapacity=capacityPlanner.getByLabel('ظرفیت هر گروه',{exact:true});
  const uptake=capacityPlanner.getByLabel('درصد تبدیل تقاضا به ثبت‌نام',{exact:true});
  const capacitySettings=capacityPlanner.locator('summary');
  const overrideCapacity=capacityPlanner.getByRole('textbox',{name:/^ظرفیت اختصاصی /}).first();
  const capacityResult=capacityPlanner.getByLabel('جدول سناریوی ظرفیت',{exact:true});
  const reportUrl=origin+endpoint+'/report';
  const demandChanges=[];
  const trackDemandChanges=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/demand/')&&request.method()!=='GET')demandChanges.push(request.method());
  };
  admin.on('request',trackDemandChanges);
  await baseCapacity.fill('۳۰');
  await uptake.fill('۸۰');
  await capacitySettings.click();
  await overrideCapacity.fill('۱۵');
  await capacityResult.waitFor();
  await admin.route(reportUrl,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic report unavailable'})}),{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  const retryCapacityReport=admin.getByRole('button',{name:'تلاش دوباره برای دریافت اطلاعات همین فرم',exact:true});
  await retryCapacityReport.waitFor();
  assert.equal(await capacityResult.count(),0,'An unavailable report must not expose stale capacity results');
  await retryCapacityReport.click();
  await baseCapacity.waitFor();
  assert.equal(await baseCapacity.inputValue(),'۳۰');
  assert.equal(await uptake.inputValue(),'۸۰');
  assert.equal(await overrideCapacity.inputValue(),'۱۵');
  await capacityResult.waitFor();
  await admin.getByRole('button',{name:new RegExp(alternateTitle)}).click();
  await baseCapacity.waitFor();
  assert.equal(await baseCapacity.inputValue(),'','Another cohort form must not receive the previous assumptions');
  assert.equal(await capacityResult.count(),0);
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  await baseCapacity.waitFor();
  assert.equal(await baseCapacity.inputValue(),'','Returning from a different form starts a fresh scenario');
  admin.off('request',trackDemandChanges);
  assert.deepEqual(demandChanges,[],'Capacity assumptions and report retry are local or read-only');
  pass('Capacity assumptions survive same-form report retry without stale results or cross-form carries');
  stage='cross-form aggregate deduplicates participants and discards an obsolete request';
  const termAggregate=admin.getByRole('region',{name:'گزارش تجمیعی نیازسنجی‌های هم‌نیمسال',exact:true});
  const aggregateResult=termAggregate.getByTestId('demand-term-aggregate-result');
  const aggregateRun=termAggregate.getByRole('button',{name:'محاسبه گزارش تجمیعی',exact:true});
  const secondFormCheck=termAggregate.getByRole('checkbox',{name:new RegExp(alternateTitle)});
  const otherFormCheck=termAggregate.getByRole('checkbox',{name:new RegExp(unansweredTitle)});
  const aggregatePath=endpoint+'/aggregate', aggregateUrl=origin+aggregatePath;
  const beforeAggregate=(await fixture()).demandResponses;
  assert(await aggregateRun.isDisabled());
  await secondFormCheck.check();
  let releaseObsolete,oldResult,obsoleteFinished;
  const holdObsolete=new Promise(resolve=>{releaseObsolete=resolve;});
  const obsoleteReady=new Promise(resolve=>{oldResult=resolve;});
  const obsoleteDone=new Promise(resolve=>{obsoleteFinished=resolve;});
  await admin.route(aggregateUrl,async route=>{
    try{
      const payload=route.request().postDataJSON();
      const response=await route.fetch();
      if(payload.surveyIds.join() === [endpoint.split('/').at(-1),alternate.id].join()){
        oldResult(await response.json());
        await holdObsolete;
        await route.fulfill({response}).catch(()=>{});
      }else await route.fulfill({response});
    }finally{
      if(route.request().postDataJSON().surveyIds.includes(alternate.id))obsoleteFinished();
    }
  });
  await aggregateRun.click();
  const oldAggregate=await Promise.race([obsoleteReady,delay(5000).then(()=>null)]);
  assert.equal(oldAggregate?.success,true);
  assert.equal(oldAggregate.data.participantCount,2);
  assert.equal(oldAggregate.data.submittedResponseCount,3);
  assert.equal(oldAggregate.data.byCourse.find(row=>row.courseId===courseId)?.count,2);
  assert(!JSON.stringify(oldAggregate.data).includes('1405000001'));
  assert(!JSON.stringify(oldAggregate.data).includes(firstResponse.userId));
  await secondFormCheck.uncheck();
  await otherFormCheck.check();
  const latestAggregate=admin.waitForResponse(r=>r.url()===aggregateUrl&&r.request().method()==='POST'&&r.request().postDataJSON().surveyIds.includes(unanswered.id));
  await aggregateRun.click();
  assert.equal((await latestAggregate).status(),200);
  const localNumber=n=>n.toLocaleString('fa-IR');
  const countFor=label=>aggregateResult.getByText(label,{exact:true}).locator('..').locator('strong');
  assert.equal(await countFor('پاسخ فرم‌ها').textContent(),localNumber(2));
  releaseObsolete();
  await Promise.race([obsoleteDone,delay(5000).then(()=>{throw Error('Obsolete request did not settle');})]);
  assert.equal(await countFor('پاسخ فرم‌ها').textContent(),localNumber(2));
  await admin.unroute(aggregateUrl);
  await otherFormCheck.uncheck();
  assert.equal(await aggregateResult.count(),0);
  await secondFormCheck.check();
  const reloadedAggregate=admin.waitForResponse(r=>r.url()===aggregateUrl&&r.request().method()==='POST');
  await aggregateRun.click();
  assert.equal((await reloadedAggregate).status(),200);
  assert.equal(await countFor('دانشجوی یکتا').textContent(),localNumber(2));
  assert.equal(await countFor('پاسخ فرم‌ها').textContent(),localNumber(3));
  const pendingWorkbook=admin.waitForEvent('download');
  await aggregateResult.getByRole('button',{name:'دریافت اکسل گزارش تجمیعی',exact:true}).click();
  const workbook=await pendingWorkbook;
  assert.equal(workbook.suggestedFilename(),'darschin-term-demand.xlsx');
  const workbookBytes=await readFile(await workbook.path());
  assert.equal(workbookBytes.readUInt32LE(0),0x04034b50);
  assert(!workbookBytes.includes(Buffer.from('1405000001')));
  assert(!workbookBytes.includes(Buffer.from(firstResponse.userId)));
  assert.deepEqual((await fixture()).demandResponses,beforeAggregate);
  pass('Actual same-term report deduplicates overlapping respondents, rejects an obsolete response, and exports an aggregate-only workbook');
  stage='same-term aggregate refuses incomplete results and recomputes the same forms';
  const selectionIds=[draft.id,alternate.id];
  const aggregateAttempts=[];
  await admin.route(aggregateUrl,async route=>{
    const body=route.request().postDataJSON().surveyIds;
    aggregateAttempts.push(body);
    if(aggregateAttempts.length===1){
      return route.fulfill({status:200,json:{success:true,data:{surveyIds:body,participantCount:2,
        submittedResponseCount:3,withRequests:2,withoutRequests:0,forms:[],
        byCourse:[{courseId,count:200}]}}});
    }
    if(aggregateAttempts.length===2){
      const response=await route.fetch();
      const json=await response.json();
      assert.equal(response.status(),200);
      assert(json.data.withRequests>0);
      // The form totals and cohort sizes all still match; no course can
      // account for the response's positive count of unique requesters.
      json.data.byCourse=json.data.byCourse.map(row=>({...row,count:0}));
      json.data.cohorts=json.data.cohorts.map(group=>({...group,byCourse:[]}));
      return route.fulfill({response,json});
    }
    return route.continue();
  });
  const clickAggregate=async status=>{
    const response=admin.waitForResponse(r=>r.url()===aggregateUrl&&r.request().method()==='POST');
    await aggregateRun.click();
    assert.equal((await response).status(),status);
  };
  await clickAggregate(200);
  await termAggregate.getByRole('alert').filter({hasText:'گزارش تجمیعی کامل یا معتبر نیست'}).waitFor({timeout:5000});
  assert.equal(await aggregateResult.count(),0);
  assert.equal(await termAggregate.getByRole('button',{name:'دریافت اکسل گزارش تجمیعی',exact:true}).count(),0);
  assert(await secondFormCheck.isChecked());
  assert(!await otherFormCheck.isChecked());
  await clickAggregate(200);
  await termAggregate.getByRole('alert').filter({hasText:'گزارش تجمیعی کامل یا معتبر نیست'}).waitFor({timeout:5000});
  assert.equal(await aggregateResult.count(),0);
  assert.equal(await termAggregate.getByRole('button',{name:'دریافت اکسل گزارش تجمیعی',exact:true}).count(),0);
  assert(await secondFormCheck.isChecked());
  assert(!await otherFormCheck.isChecked());
  await clickAggregate(200);
  assert.equal(await countFor('پاسخ فرم‌ها').textContent(),localNumber(3));
  assert.equal(await termAggregate.getByRole('alert').count(),0);
  assert.deepEqual(aggregateAttempts,[selectionIds,selectionIds,selectionIds]);
  assert.deepEqual((await fixture()).demandResponses,beforeAggregate);
  await admin.unroute(aggregateUrl);
  pass('Manager recovers from incomplete and inconsistent success responses using the same read-only selection without a misleading report');
  stage='same-form report recovery keeps aggregate inputs but not results';
  const restoredAggregateCalls=[];
  await admin.route(aggregateUrl,route=>{
    restoredAggregateCalls.push(route.request().postDataJSON().surveyIds);
    return route.continue();
  });
  assert(await secondFormCheck.isChecked());
  await aggregateResult.waitFor();
  await admin.route(reportUrl,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic report unavailable'})}),{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await retryCapacityReport.waitFor();
  assert.equal(await aggregateResult.count(),0,'An unavailable report must hide aggregate evidence');
  await retryCapacityReport.click();
  await secondFormCheck.waitFor();
  assert(await secondFormCheck.isChecked(),'The same form must keep the manually selected aggregate cohort');
  assert(!await otherFormCheck.isChecked());
  assert.equal(await aggregateResult.count(),0);
  assert.deepEqual(restoredAggregateCalls,[],'Retry must not calculate an aggregate automatically');
  await clickAggregate(200);
  assert.equal(await countFor('پاسخ فرم‌ها').textContent(),localNumber(3));
  assert.deepEqual(restoredAggregateCalls,[selectionIds]);
  // Once a confirmed list no longer contains a form, do not resurrect that
  // selection if a later refresh makes it visible again.
  await admin.route(origin+'/api/demand/surveys',async route=>{
    const response=await route.fetch();
    const payload=await response.json();
    return route.fulfill({response,json:{...payload,data:payload.data.filter(item=>item.id!==alternate.id)}});
  },{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await termAggregate.waitFor();
  await secondFormCheck.waitFor({state:'hidden'});
  assert(await aggregateRun.isDisabled());
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await secondFormCheck.waitFor();
  assert(!await secondFormCheck.isChecked(),'A no-longer-eligible choice must not be resurrected');
  assert.deepEqual(restoredAggregateCalls,[selectionIds]);
  await secondFormCheck.check();
  await admin.getByRole('button',{name:new RegExp(alternateTitle)}).click();
  await termAggregate.waitFor();
  assert(await aggregateRun.isDisabled(),'Another form must start without inherited cohort choices');
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  await secondFormCheck.waitFor();
  assert(!await secondFormCheck.isChecked(),'Returning from a different form must not recover those choices');
  assert.deepEqual((await fixture()).demandResponses,beforeAggregate);
  await admin.unroute(aggregateUrl);
  pass('Aggregate cohort choices survive a retry without reusing results or automatically calculating');
  stage='course report reading filters survive same-form report recovery';
  const decision=admin.getByRole('region',{name:'تصمیم‌یار عرضهٔ درس',exact:true});
  const courseQueryInput=decision.getByRole('searchbox',{name:'جست‌وجوی نام یا کد درس',exact:true});
  const courseSort=decision.getByRole('combobox');
  const unmetStatus=decision.getByRole('button',{name:/کمتر از حدنصاب پیشنهادی/});
  const allStatuses=decision.getByRole('button',{name:/همهٔ درس‌ها/});
  const temporaryQuery='fixture-no-matching-course';
  demandChanges.length=0;
  admin.on('request',trackDemandChanges);
  await courseQueryInput.fill(temporaryQuery);
  await unmetStatus.click();
  await courseSort.selectOption('name');
  await admin.route(reportUrl,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic report unavailable'})}),{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await retryCapacityReport.waitFor();
  assert.equal(await decision.count(),0,'An unavailable report must hide previous course rows');
  await retryCapacityReport.click();
  await courseQueryInput.waitFor();
  assert.equal(await courseQueryInput.inputValue(),temporaryQuery,'The current form must keep the course search across retry');
  assert.equal(await unmetStatus.getAttribute('aria-pressed'),'true');
  assert.equal(await courseSort.inputValue(),'name');
  assert.equal(await decision.getByRole('article').count(),0);
  await admin.getByRole('button',{name:new RegExp(alternateTitle)}).click();
  await courseQueryInput.waitFor();
  assert.equal(await courseQueryInput.inputValue(),'');
  assert.equal(await allStatuses.getAttribute('aria-pressed'),'true');
  assert.equal(await courseSort.inputValue(),'demand');
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  await courseQueryInput.waitFor();
  assert.equal(await courseQueryInput.inputValue(),'','Returning from a different form must not recover those filters');
  assert.equal(await allStatuses.getAttribute('aria-pressed'),'true');
  assert.equal(await courseSort.inputValue(),'demand');
  assert.deepEqual(demandChanges,[],'Course filters and report retry must not write demand data');
  admin.off('request',trackDemandChanges);
  pass('Course report search, status and sort survive same-form retry without stale rows or cross-form carries');
  stage='baseline choice survives current report recovery without stale comparison rows';
  const comparePanel=admin.getByRole('region',{name:'مقایسه نیازسنجی‌ها',exact:true});
  const baselinePicker=comparePanel.getByRole('combobox');
  const compareRows=comparePanel.getByRole('table');
  const refreshBaseline=comparePanel.getByRole('button',{name:'به‌روزرسانی گزارش مبنا',exact:true});
  const baselineReportUrl=origin+'/api/demand/surveys/'+encodeURIComponent(alternate.id)+'/report';
  const baselineCalls=[];
  let releaseBaseline, observeBaseline;
  const baselineHeld=new Promise(resolve=>{observeBaseline=resolve;});
  const allowBaseline=new Promise(resolve=>{releaseBaseline=resolve;});
  demandChanges.length=0;
  admin.on('request',trackDemandChanges);
  await admin.route(baselineReportUrl,async route=>{
    baselineCalls.push(route.request().method());
    if(baselineCalls.length!==2)return route.continue();
    try{
      const response=await route.fetch();
      observeBaseline(response.status());
      await allowBaseline;
      await route.fulfill({response}).catch(()=>{});
    }catch{observeBaseline(0);}
  });
  await baselinePicker.selectOption(alternate.id);
  await compareRows.waitFor();
  await admin.route(reportUrl,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic report unavailable'})}),{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await retryCapacityReport.waitFor();
  assert.equal(await compareRows.count(),0,'Current-form failure must hide every stale comparison row');
  assert.deepEqual(baselineCalls,['GET'],'A failed current report must not refresh the baseline');
  try{
    await retryCapacityReport.click();
    await baselinePicker.waitFor();
    assert.equal(await baselinePicker.inputValue(),alternate.id,'The same form must retain the selected comparison baseline');
    assert.equal(await Promise.race([baselineHeld,delay(5000).then(()=>null)]),200);
    assert.equal(await compareRows.count(),0,'Previous baseline rows must stay hidden while the fresh GET is pending');
  }finally{releaseBaseline();}
  await compareRows.waitFor();
  assert.deepEqual(baselineCalls,['GET','GET']);
  await admin.route(origin+'/api/demand/surveys',async route=>{
    const response=await route.fetch(),payload=await response.json();
    return route.fulfill({response,json:{...payload,data:payload.data.filter(item=>item.id!==alternate.id)}});
  },{times:1});
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await baselinePicker.waitFor();
  assert.equal(await baselinePicker.inputValue(),'');
  assert.equal(await compareRows.count(),0);
  await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await baselinePicker.locator('option[value="'+alternate.id+'"]').waitFor({state:'attached'});
  assert.equal(await baselinePicker.inputValue(),'','A baseline removed from a confirmed list cannot be resurrected');
  assert.deepEqual(baselineCalls,['GET','GET']);
  await baselinePicker.selectOption(alternate.id);
  await compareRows.waitFor();
  assert.deepEqual(baselineCalls,['GET','GET','GET']);
  await admin.unroute(baselineReportUrl);
  await admin.getByRole('button',{name:new RegExp(alternateTitle)}).click();
  await baselinePicker.waitFor();
  assert.equal(await baselinePicker.inputValue(),'','A different current form must not inherit the previous baseline');
  await admin.getByRole('button',{name:new RegExp(title)}).click();
  await baselinePicker.waitFor();
  assert.equal(await baselinePicker.inputValue(),'','Returning from a different form must not restore its former baseline');
  assert.equal(await compareRows.count(),0);
  assert.deepEqual(demandChanges,[],'Comparison recovery must be read-only');
  admin.off('request',trackDemandChanges);
  pass('Comparison restores an eligible baseline, fetches fresh rows, and never restores a removed or cross-form choice');
  stage='comparison refresh cannot restart the pending read of the same selected baseline';
  assert.equal(await baselinePicker.inputValue(),'');
  const heldBaselineMethods=[];
  let releaseInitialBaseline=()=>{}, acknowledgeInitialBaseline=()=>{};
  const initialBaselineHeld=new Promise(resolve=>{releaseInitialBaseline=resolve;});
  const initialBaselineStarted=new Promise(resolve=>{acknowledgeInitialBaseline=resolve;});
  let initialBaselineDone=Promise.resolve();
  const holdInitialBaseline=route=>{
    heldBaselineMethods.push(route.request().method());
    if(heldBaselineMethods.length!==1)return route.continue();
    initialBaselineDone=(async()=>{
      acknowledgeInitialBaseline();
      await initialBaselineHeld;
      await route.continue();
    })();
    return initialBaselineDone;
  };
  demandChanges.length=0;
  admin.on('request',trackDemandChanges);
  await admin.route(baselineReportUrl,holdInitialBaseline);
  try{
    await baselinePicker.selectOption(alternate.id);
    let initialBaselineTimeout;
    try{
      await Promise.race([initialBaselineStarted,new Promise((_,reject)=>{
        initialBaselineTimeout=setTimeout(()=>reject(Error('Scoped baseline read never started')),5000);
      })]);
    }finally{clearTimeout(initialBaselineTimeout);}
    await comparePanel.getByRole('status').filter({hasText:'در حال دریافت گزارش فرم مبنا'}).waitFor({timeout:4000});
    assert.equal(await refreshBaseline.isDisabled(),true,'Do not enable a duplicate refresh while the same baseline is loading');
    assert.equal(await baselinePicker.isEnabled(),true,'Managers may still choose a different baseline');
    await refreshBaseline.dispatchEvent('click');
    await admin.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.deepEqual(heldBaselineMethods,['GET'],'A repeat action must not restart the in-flight read');
    assert.equal(await compareRows.count(),0);
    releaseInitialBaseline();
    await compareRows.waitFor({timeout:5000});
    assert.equal(await refreshBaseline.isEnabled(),true,'An explicit refresh is available again after the baseline settles');
    const refreshedBaseline=admin.waitForResponse(r=>r.url()===baselineReportUrl&&r.request().method()==='GET');
    await refreshBaseline.click();
    assert.equal((await refreshedBaseline).status(),200);
    await compareRows.waitFor({timeout:5000});
    assert.deepEqual(heldBaselineMethods,['GET','GET']);
    assert.deepEqual(demandChanges,[],'Comparison refreshes must stay read-only');
  }finally{
    releaseInitialBaseline();
    await initialBaselineDone;
    await admin.unroute(baselineReportUrl,holdInitialBaseline);
    admin.off('request',trackDemandChanges);
  }
  await baselinePicker.selectOption('');
  pass('Comparison avoids duplicate baseline fetches while preserving selection and read-only retry');
  stage='verified personal participant report';
  const privatePage=exporter.page;
  await privatePage.goto(origin+'/admin?tab=demand');
  await privatePage.getByRole('button',{name:new RegExp(title)}).click();
  const privateReport=privatePage.getByRole('region',{name:'گزارش خصوصی دانشجویان',exact:true});
  const showPrivate=privateReport.getByRole('button',{name:'مشاهدهٔ اسامی و درس‌های درخواستی',exact:true});
  await showPrivate.waitFor();
  assert.equal(await privateReport.getByText('Synthetic student one',{exact:false}).count(),0);
  await showPrivate.click();
  const firstName=privateReport.getByText('Synthetic student one',{exact:false});
  const secondName=privateReport.getByText('Synthetic student two',{exact:false});
  await firstName.waitFor();await secondName.waitFor();
  stage='private report rejects a foreign response before disclosure';
  const privateRosterUrl=origin+endpoint+'/participants';
  const foreignRoster=async route=>{
    const response=await route.fetch();
    const payload=await response.json();
    await route.fulfill({status:200,json:{...payload,data:{...payload.data,surveyId:'synthetic-foreign-survey'}}});
  };
  await privatePage.route(privateRosterUrl,foreignRoster);
  try{
    await privateReport.getByRole('button',{name:'بستن گزارش خصوصی',exact:true}).click();
    await showPrivate.click();
    await privateReport.getByRole('alert').filter({hasText:'گزارش خصوصی با محدودهٔ انتخاب‌شده سازگار نیست'}).waitFor();
    assert.equal(await firstName.count(),0);assert.equal(await secondName.count(),0);
    assert.equal(await privateReport.getByRole('button',{name:'دریافت اکسل فیلترشده',exact:true}).count(),0);
  }finally{await privatePage.unroute(privateRosterUrl,foreignRoster);}
  const privateRetry=privateReport.getByRole('button',{name:'تلاش دوباره',exact:true});
  const privateResultsHeading=privateReport.getByRole('heading',{name:/نتایج گزارش خصوصی/});
  await privateRetry.focus();
  await privateRetry.press('Enter');
  await firstName.waitFor();await secondName.waitFor();
  assert(await privateResultsHeading.evaluate(el=>el===document.activeElement),'Retry must preserve keyboard focus on the stable private results heading');
  pass('Foreign private report identity never renders rows or exposes export controls; keyboard retry retains focus');
  stage='opt-in private custom-question details';
  const detailsPath=endpoint+'/participants';
  const defaultRoster=await api(exporter.token,detailsPath,200,'POST',{page:1});
  assert(defaultRoster.rows.every(row=>!Object.hasOwn(row,'questionAnswers')));
  const detailRoster=await api(exporter.token,detailsPath,200,'POST',{page:1,includeAnswers:true});
  assert(detailRoster.rows.find(row=>row.studentNumber==='1405000002').questionAnswers.some(answer=>answer.values.includes('Evening')));
  await api(manager.token,detailsPath,403,'POST',{page:1,includeAnswers:true});
  await api(first.token,detailsPath,403,'POST',{page:1,includeAnswers:true});
  await api(exporter.token,detailsPath,400,'POST',{page:1,includeAnswers:'true'});
  await api(exporter.token,detailsPath+'/export',400,'POST',{page:1,includeAnswers:true});
  const ordinaryExport=await api(exporter.token,detailsPath+'/export',200,'POST',{page:1});
  assert(ordinaryExport.rows.every(row=>!Object.hasOwn(row,'questionAnswers')));
  const detailsToggle=privateReport.getByRole('checkbox',{name:'نمایش پاسخ‌های اختصاصی این صفحه (محرمانه)',exact:true});
  assert.equal(await privateReport.getByText('Evening',{exact:true}).count(),0);
  await detailsToggle.check();
  await privateReport.getByText('Evening',{exact:true}).waitFor();
  await detailsToggle.uncheck();
  await privateReport.getByText('Evening',{exact:true}).waitFor({state:'hidden'});
  await firstName.waitFor();await secondName.waitFor();
  pass('Private question details require explicit opt-in and scoped export permission; ordinary exports omit answers');
  await privateReport.getByLabel('ورودی',{exact:true}).selectOption(chart.entryYearId);
  await secondName.waitFor();
  const trackFilter=privateReport.getByLabel('گرایش رسمی',{exact:true});
  await trackFilter.selectOption('track:'+trackId);
  await secondName.waitFor();
  assert.equal(await firstName.count(),0);
  await trackFilter.selectOption('undeclared');
  await firstName.waitFor();
  assert.equal(await secondName.count(),0);
  await privateReport.getByRole('button',{name:'پاک‌کردن همهٔ فیلترها',exact:true}).click();
  await firstName.waitFor();await secondName.waitFor();
  const search=privateReport.getByRole('searchbox',{name:'نام یا شماره دانشجویی'});
  const csvExport=privateReport.getByRole('button',{name:'دریافت CSV فیلترشده',exact:true});
  const excelExport=privateReport.getByRole('button',{name:'دریافت اکسل فیلترشده',exact:true});
  const exportUrl=origin+endpoint+'/participants/export';
  const exportFilters=[];
  const trackPrivateExport=request=>{if(request.url()===exportUrl)exportFilters.push(request.postDataJSON());};
  privatePage.on('request',trackPrivateExport);
  try{
    await search.fill('۱۴۰۵۰۰۰۰۰۱');
    assert.equal(await secondName.count(),1,'Unsubmitted search must not change disclosed rows');
    assert.equal(await csvExport.isDisabled(),true,'Do not export a broader private report while search is unapplied');
    assert.equal(await excelExport.isDisabled(),true);
    await privateReport.getByRole('status').filter({hasText:'برای خروجی، ابتدا جست‌وجو را اعمال کنید'}).waitFor();
    await csvExport.dispatchEvent('click');
    assert.deepEqual(exportFilters,[],'An unapplied search must not start a report export');
    await privateReport.getByRole('button',{name:'جست‌وجو',exact:true}).click();
    await firstName.waitFor();
    await secondName.waitFor({state:'hidden'});
    assert.equal(await csvExport.isEnabled(),true);
    assert.equal(await excelExport.isEnabled(),true);
    const foreignExport=async route=>{
      const response=await route.fetch();const payload=await response.json();
      await route.fulfill({status:200,json:{...payload,data:{...payload.data,surveyId:'synthetic-foreign-export'}}});
    };
    await privatePage.route(exportUrl,foreignExport);
    let rejectedDownloads=0;
    const countDownload=()=>{rejectedDownloads++;};
    privatePage.on('download',countDownload);
    try{
      await excelExport.click();
      await privateReport.getByRole('alert').filter({hasText:'فایل گزارش با محدودهٔ انتخاب‌شده سازگار نیست'}).waitFor();
      assert.equal(rejectedDownloads,0);
    }finally{privatePage.off('download',countDownload);await privatePage.unroute(exportUrl,foreignExport);}
    assert.equal(exportFilters.length,1);exportFilters.length=0;
    const download=privatePage.waitForEvent('download');
    await csvExport.click();
    const file=await download;
    const saved=await file.path();
    assert(saved,'The submitted search must produce an authorized export');
    const csv=await readFile(saved,'utf8');
    assert.match(csv,/Synthetic student one/);
    assert.doesNotMatch(csv,/Synthetic student two/);
    assert.equal(exportFilters.length,1);
    assert.equal(exportFilters[0].query,'۱۴۰۵۰۰۰۰۰۱');
  }finally{privatePage.off('request',trackPrivateExport);}
  pass('Private exports use only an explicitly applied participant search');
  await privateReport.getByRole('button',{name:'پاک‌کردن همهٔ فیلترها',exact:true}).click();
  await secondName.waitFor();
  await privateReport.getByRole('button',{name:'بستن گزارش خصوصی',exact:true}).click();
  assert.equal(await firstName.count(),0);
  assert(await showPrivate.evaluate(el=>el===document.activeElement));
  await api(first.token,endpoint+'/participants',403);
  pass('Explicit private report groups historical responses by cohort and declared track without exposing unpermitted identities');
  stage='replace only own answer';
  await studentPage(first);await submit(first,'1405000001','Evening',false);
  assert.equal((await api(first.token,endpoint+'/response')).id,firstResponse.id);
  assert.deepEqual(await api(second.token,endpoint+'/response'),secondResponse);
  await verifyReport(1);
  pass('Editing one answer does not alter the other student or duplicate totals');
  stage='status mutation recovery only rereads the selected demand form';
  const closeDemand=admin.getByRole('button',{name:'بستن نیازسنجی',exact:true});
  const reopenDemand=admin.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true});
  const demandStatusAlert=admin.getByRole('alert').filter({hasText:'وضعیت جدید این فرم هنوز قابل تأیید نیست'});
  let closeWrites=0, statusListReads=0;
  let hideNextStatusList=false;
  const statusTarget=url=>url.origin===origin&&url.pathname===endpoint+'/status';
  const statusList=url=>url.origin===origin&&url.pathname==='/api/demand/surveys';
  const loseStatusResponse=async route=>{
    closeWrites++;
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    assert.equal((await committed.json()).data.status,'CLOSED');
    hideNextStatusList=true;
    await route.fulfill({status:503,json:{success:false,error:'Synthetic lost close acknowledgment'}});
  };
  const recoverStatusList=async route=>{
    if(route.request().method()!=='GET')return route.continue();
    statusListReads++;
    if(hideNextStatusList){
      hideNextStatusList=false;
      return route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable status read'}});
    }
    await route.continue();
  };
  await admin.route(statusTarget,loseStatusResponse);
  await admin.route(statusList,recoverStatusList);
  try{
    await closeDemand.click();
    await demandStatusAlert.waitFor({timeout:4000});
    assert.equal(await closeDemand.count(),0,'An ambiguous write and no current list cannot expose a repeat action.');
    assert.equal(await reopenDemand.count(),0);
    assert.equal(closeWrites,1);
    assert.equal(statusListReads,1);
    await admin.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
    await reopenDemand.waitFor();
    await admin.getByRole('status').filter({hasText:'وضعیت ذخیره‌شدهٔ فرم تأیید شد'}).waitFor();
    assert.equal(await demandStatusAlert.count(),0);
    assert.equal(closeWrites,1);
    assert.equal(statusListReads,2);
  } finally{
    await admin.unroute(statusTarget,loseStatusResponse);
    await admin.unroute(statusList,recoverStatusList);
  }
  assert.equal((await api(manager.token,'/api/demand/surveys')).find(s=>s.id===draft.id)?.status,'CLOSED');
  pass('A lost demand status acknowledgment and list failure recover through one read-only retry');
  stage='closed history and restart';
  await stop();await start();
  for(const student of [first,second]){
    await student.page.goto(origin+'/dashboard?tab=demand');
    await student.page.getByRole('button',{name:new RegExp(title)}).click();
    const section=form(student.page);
    await section.getByRole('status').filter({hasText:'این فرم فقط برای مشاهده سوابق است'}).waitFor();
    assert(await section.getByPlaceholder('شماره دانشجویی خودت').isDisabled());
    assert(await section.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true}).isDisabled());
    assert(await section.getByRole('checkbox').isDisabled());
    assert.equal(await section.getByRole('checkbox').isChecked(),student===second);
    await api(student.token,endpoint+'/response',409,'PUT',{studentNumber:'1405000001',anticipatedGraduation:'NO',courseIds:[courseId],answers:{choice:'Morning'}});
  }
  await verifyReport(1);
  pass('Closed history remains reachable, immutable and persistent after server restart');
  stage='academic history distinguishes unavailable and confirmed data';
  const recordPage=first.page,historyPath='/api/student/passed-courses';
  let failHistoryRead=true,failCatalogue=false,failWrite=false,writeCount=0;
  let releaseWrite,onWriteStarted;
  const failRead=route=>route.fulfill({status:503,json:{success:false,error:'Synthetic service interruption'}});
  await recordPage.route(url=>url.origin===origin&&url.pathname===historyPath,async route=>{
    if(route.request().method()==='POST'){
      writeCount++;
      if(failWrite){
        onWriteStarted();
        await new Promise(resolve=>{releaseWrite=resolve;});
        return failRead(route);
      }
    }
    if(route.request().method()==='GET'&&failHistoryRead)return failRead(route);
    return route.fallback();
  });
  await recordPage.route(url=>url.origin===origin&&url.pathname==='/api/academic/courses',route=>
    failCatalogue?failRead(route):route.fallback());
  const retryHistory=recordPage.getByRole('button',{name:'تلاش دوباره برای دریافت سوابق',exact:true});
  const addHistory=recordPage.getByRole('button',{name:'ثبت قبولی '+template.name,exact:true});
  const savedHistory=recordPage.getByRole('button',{name:'حذف قبولی '+template.name,exact:true});
  await recordPage.goto(origin+'/dashboard?tab=passed');
  await retryHistory.waitFor({timeout:5000});
  assert.equal(await addHistory.count(),0,'An incomplete first load must not display unchecked catalogue rows');
  assert.equal(await recordPage.getByText('0 درس پاس‌شده',{exact:true}).count(),0);
  failHistoryRead=false;
  await retryHistory.click();
  await addHistory.waitFor();
  stage='academic history serializes a failed write';
  failWrite=true;
  const started=new Promise(resolve=>{onWriteStarted=resolve;});
  await addHistory.click();
  let startedTimer;
  try {
    await Promise.race([started,new Promise((_,reject)=>{
      startedTimer=setTimeout(()=>reject(new Error('Pending history write never reached the isolated route')),5000);
    })]);
  } finally { clearTimeout(startedTimer); }
  assert(await addHistory.isDisabled());
  await addHistory.dispatchEvent('click');
  releaseWrite();
  await recordPage.getByRole('alert').filter({hasText:'نتیجهٔ ثبت سابقه تأیید نشد'}).waitFor();
  assert.equal(writeCount,1,'A second click during a pending mutation must not send another write');
  assert.deepEqual((await api(first.token,historyPath)).passedCourses,[]);
  stage='academic history retries a read without repeating a saved write';
  failWrite=false;failCatalogue=true;
  await addHistory.click();
  await retryHistory.waitFor();
  assert(await addHistory.isDisabled(),'Last verified rows must stay read-only after a failed refresh');
  assert.equal(await savedHistory.count(),0,'Do not blend a new history response with a stale catalogue');
  assert.equal((await api(first.token,historyPath)).passedCourses.length,1);
  failCatalogue=false;
  await retryHistory.click();
  await savedHistory.waitFor();
  assert.equal(writeCount,2,'Retry after a refresh failure must read, not repeat the successful write');
  assert.deepEqual((await api(second.token,historyPath)).passedCourses,[]);
  await savedHistory.click();
  await addHistory.waitFor();
  assert.deepEqual((await api(first.token,historyPath)).passedCourses,[]);
  pass('Academic history distinguishes unavailable, stale and confirmed records without repeating a write');
  stage='guided step only advances after a matching save receipt';
  const journeyPath='/api/student/journey';
  await api(first.token,journeyPath,200,'PUT',{step:6});
  const peersJourney=(await api(second.token,'/api/student/plan')).journeyStep;
  const journeyPage=first.page;
  await journeyPage.goto(origin+'/dashboard?tab=schedule');
  const stepper=journeyPage.getByRole('region',{name:'مسیر گام‌به‌گام آماده‌سازی انتخاب واحد'});
  const stepSix=stepper.getByRole('button',{name:'مرحلهٔ ۵: اولویت استاد و جایگزین‌ها',exact:true});
  const stepSeven=stepper.getByRole('button',{name:'مرحلهٔ ۶: صف ثبت مشترک',exact:true});
  const stepPattern='**'+journeyPath;
  const reads=[];
  journeyPage.on('request',observePlan);
  function observePlan(request){
    if(new URL(request.url()).pathname==='/api/student/plan')reads.push(request.method());
  }
  let journeyWrites=0, releaseJourney=()=>{};
  const heldJourney=new Promise(resolve=>{releaseJourney=resolve;});
  const breakReceipt=async route=>{
    journeyWrites++;
    await heldJourney;
    const saved=await route.fetch();
    assert.equal(saved.status(),200);
    assert.deepEqual((await saved.json()).data,{step:5});
    await route.fulfill({response:saved,json:{success:true,data:{step:4}}});
  };
  await journeyPage.route(stepPattern,breakReceipt);
  try{
    await stepSeven.waitFor();
    assert.equal(await stepSeven.getAttribute('aria-current'),'step');
    const requestedStep=journeyPage.waitForRequest(request=>new URL(request.url()).pathname===journeyPath&&request.method()==='PUT',{timeout:5000});
    await stepSix.click();
    await requestedStep;
    assert.equal(await stepSix.isDisabled(),true);
    await stepSix.dispatchEvent('click');
    releaseJourney();
    const recovery=journeyPage.getByRole('alert').filter({hasText:'نتیجهٔ ثبت مرحله تأیید نشد'});
    await recovery.waitFor({timeout:5000});
    assert.equal(await stepSeven.getAttribute('aria-current'),'step');
    assert.equal(await stepSix.isDisabled(),true);
    assert.equal(new URL(journeyPage.url()).searchParams.get('tab'),'schedule');
    assert.equal((await api(first.token,'/api/student/plan')).journeyStep,5);
    assert.equal((await api(second.token,'/api/student/plan')).journeyStep,peersJourney);
    reads.length=0;
    await recovery.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
    await journeyPage.waitForFunction(()=>document.querySelector('[aria-label="مرحلهٔ ۵: اولویت استاد و جایگزین‌ها"][aria-current="step"]')!==null);
    assert.equal(new URL(journeyPage.url()).searchParams.get('tab'),'schedule');
    assert.deepEqual(reads,['GET']);
    await journeyPage.getByRole('status').filter({hasText:'رسید عملیات قبلی در داده‌های فعلی سرور مشاهده شد'}).waitFor();
    assert.equal(journeyWrites,1,'Recovery must never resubmit a guided step.');
  }finally{
    releaseJourney();
    await journeyPage.unroute(stepPattern,breakReceipt);
    journeyPage.off('request',observePlan);
  }
  const verifiedStep=stepper.getByRole('button',{name:'مرحلهٔ ۴: انتخاب درس‌ها',exact:true});
  await verifiedStep.focus();
  await journeyPage.keyboard.press('Enter');
  await journeyPage.waitForFunction(()=>document.querySelector('[aria-label="مرحلهٔ ۴: انتخاب درس‌ها"][aria-current="step"]')!==null);
  await journeyPage.waitForFunction(()=>document.activeElement?.matches('.dc-stepper h2')&&
    document.activeElement.textContent?.includes('انتخاب درس‌ها'));
  assert.equal(new URL(journeyPage.url()).searchParams.get('tab'),'registration');
  assert.equal((await api(first.token,'/api/student/plan')).journeyStep,4);
  assert.equal((await api(second.token,'/api/student/plan')).journeyStep,peersJourney);
  pass('Guided step keeps the prior view on a mismatched success receipt and recovers the committed step without a second write');
  stage='course picker reconciles a committed teacher step after the receipt is lost';
  await api(first.token,wishlistUrl,200,'PUT',{courseIds:[plannerCourseId]});
  await journeyPage.goto(origin+'/dashboard?tab=registration');
  const advance=journeyPage.getByRole('button',{name:'مرحله بعد: اولویت استاد',exact:true});
  let lostReceiptWrites=0;
  const dropReceipt=async route=>{
    lostReceiptWrites++;
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    assert.deepEqual((await committed.json()).data,{step:5});
    await route.abort('failed');
  };
  await journeyPage.route(stepPattern,dropReceipt);
  journeyPage.on('request',observePlan);
  try{
    await advance.click();
    const recovery=journeyPage.getByRole('alert').filter({hasText:'نتیجهٔ ثبت مرحله تأیید نشد'});
    await recovery.waitFor();
    assert.equal((await api(first.token,'/api/student/plan')).journeyStep,5);
    reads.length=0;
    await recovery.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
    await stepper.locator('[aria-current="step"][aria-label="مرحلهٔ ۵: اولویت استاد و جایگزین‌ها"]').waitFor();
    assert.equal(await advance.count(),0,'The workspace must match the committed teacher step after recovery');
    await journeyPage.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).first().waitFor();
    assert.deepEqual(reads,['GET'],'Recover from exactly one authoritative plan read');
    await journeyPage.getByRole('status').filter({hasText:'رسید عملیات قبلی در داده‌های فعلی سرور مشاهده شد'}).waitFor();
    assert.equal(lostReceiptWrites,1,'Recovery must not repeat a committed write');
    assert.equal((await api(second.token,'/api/student/plan')).journeyStep,peersJourney);
  }finally{
    await journeyPage.unroute(stepPattern,dropReceipt);
    journeyPage.off('request',observePlan);
  }
  pass('The course picker recovers the committed teacher workspace without repeating a write');

  stage='failed teacher eligibility read is not a pending save';
  const registrationFlow=journeyPage.getByRole('region',{name:'انتخاب درس و صف ثبت یکپارچه',exact:true});
  const editCourses=registrationFlow.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).first();
  const fakeSaving=registrationFlow.getByText('در حال ذخیرهٔ تغییرات…',{exact:true});
  const assessmentPattern='**/api/eligibility/evaluate';
  const failAssessment=route=>route.fulfill({status:503,json:{success:false,error:'Synthetic teacher analysis unavailable'}});
  const studentWrites=[];
  const observeWrite=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/student/')&&request.method()!=='GET')studentWrites.push(request.method());
  };
  await journeyPage.route(assessmentPattern,failAssessment,{times:1});
  journeyPage.on('request',observeWrite);
  try{
    await journeyPage.goto(origin+'/dashboard?tab=registration');
    const blocked=journeyPage.getByRole('alert').filter({hasText:'Synthetic teacher analysis unavailable'});
    await blocked.waitFor();
    await editCourses.waitFor();
    assert.equal(await editCourses.isDisabled(),true,'Do not enable mutations on an unverified plan');
    assert.equal(await fakeSaving.count(),0,'A failed eligibility read must not claim a save is running');
    await blocked.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
    await journeyPage.waitForFunction(()=>[...document.querySelectorAll('.dc-registration-flow button')].some(button=>
      button.textContent?.trim()==='ویرایش درس‌ها'&&!button.disabled));
    assert.deepEqual(studentWrites,[],'Retry and loading state must not write student records');
  }finally{
    await journeyPage.unroute(assessmentPattern,failAssessment);
    journeyPage.off('request',observeWrite);
  }
  pass('Registration distinguishes a failed verification from an active save and retries read-only');

  stage='smart scheduler respects a strict one-day cap without saving a plan';
  const planPath='/api/student/plan';
  const previousPlans=await Promise.all([first,second].map(s=>api(s.token,planPath)));
  const plannerPage=first.page;
  const smart=plannerPage.getByRole('region',{name:'ساخت برنامهٔ پیشنهادی',exact:true});
  const stepToPreferences=plannerPage.getByRole('button',{name:/مرحله بعد: اولویت استاد/});
  const proposal=smart.getByRole('button',{name:'اعمال این ترکیب در برنامه من',exact:true});
  const one=smart.getByRole('button',{name:'حداکثر ۱ روز',exact:true});
  const two=smart.getByRole('button',{name:'حداکثر ۲ روز',exact:true});
  const generate=smart.getByRole('button',{name:'پیشنهاد برنامه‌ها',exact:true});
  const unavailable=smart.getByText(/ترکیب کاملِ بدون تداخل قطعی پیدا نشد/);
  const relatedWrites=[];
  const onPlannerWrite=request=>{
    if(new URL(request.url()).pathname===planPath&&request.method()!=='GET')relatedWrites.push(request.method());
  };
  plannerPage.on('request',onPlannerWrite);
  async function showAttendance(secondCourse) {
    await api(first.token,wishlistUrl,200,'PUT',{courseIds:[plannerCourseId,secondCourse.id]});
    await api(first.token,'/api/student/journey',200,'PUT',{step:5});
    await plannerPage.goto(origin+'/dashboard?tab=registration');
    await smart.or(stepToPreferences).waitFor();
    if(await stepToPreferences.isVisible())await stepToPreferences.click();
    await one.click();
    assert.equal(await one.getAttribute('aria-pressed'),'true');
    await generate.click();
  }
  await showAttendance(attendanceCourses[1]);
  await unavailable.waitFor();
  assert.equal(await proposal.count(),0);
  await two.click();
  await proposal.waitFor();
  await smart.getByRole('listitem').filter({hasText:attendanceCourses[1].name}).waitFor();
  await smart.getByText(/۲ روز حضور برای درس‌های فهرست/).waitFor();
  const examReview=smart.getByText('امتحان‌های هم‌روز نیاز به بررسی دارند.',{exact:true});
  assert.equal(await examReview.count(),0,'Different exam dates need no same-day warning');
  await showAttendance(attendanceCourses[0]);
  await proposal.waitFor();
  await smart.locator('article > ol').getByRole('listitem').filter({hasText:attendanceCourses[0].name}).waitFor();
  await smart.getByText(/۱ روز حضور برای درس‌های فهرست/).waitFor();
  await smart.getByText(/فاصلهٔ بین کلاس‌های فهرست ۶۰ دقیقه/).waitFor();
  assert.equal(await unavailable.count(),0);
  await examReview.waitFor();
  const review = smart.getByRole('listitem').filter({hasText:plannerCourseName+' و '+attendanceCourses[0].name});
  assert.equal(await review.locator('bdi').innerText(),'1405/01/21');
  const proposalDescriptions=(await proposal.getAttribute('aria-describedby')||'').split(/\s+/);
  const reviewId=proposalDescriptions.find(id=>id.includes('-exam-review-'));
  const examEndReviewId=proposalDescriptions.find(id=>id.includes('-exam-end-review-'));
  assert(reviewId);
  assert(examEndReviewId);
  assert.match(await plannerPage.locator('[id='+JSON.stringify(reviewId)+']').innerText(),/نبود تداخل تأیید نشده است/);
  const missingEnds=await plannerPage.locator('[id='+JSON.stringify(examEndReviewId)+']').innerText();
  assert(missingEnds.includes(plannerCourseName)&&missingEnds.includes(attendanceCourses[0].name));
  assert.deepEqual(relatedWrites,[]);
  for(const [index,student] of [first,second].entries()){
    assert.deepEqual((await api(student.token,planPath)).selectedOfferingIds,previousPlans[index].selectedOfferingIds);
  }
  plannerPage.off('request',onPlannerWrite);
  pass('Authenticated smart scheduling accepts a genuine one-day combination, rejects a two-day combination under that cap, and never saves automatically');
  pass('Same-day exam uncertainty names both courses and the date before any plan save');
  stage='committed suggested schedule stays visible while verified analysis is refreshed';
  const analysisPath='**/api/eligibility/evaluate';
  const isAnalysis=request=>new URL(request.url()).pathname==='/api/eligibility/evaluate';
  const isSave=response=>new URL(response.url()).pathname===planPath&&response.request().method()==='PUT';
  const savedNotice=smart.getByRole('status').filter({hasText:'ترکیب پیشنهادی با بررسی سرور در برنامه ذخیره شد.'});
  const refreshing=plannerPage.getByRole('status').filter({hasText:'در حال به‌روزرسانی تحلیل برنامه'});
  const suggestedIds=[plannerOfferingId,'off-'+attendanceCourses[0].id];
  let releaseAnalysis=()=>{};
  const analysisHeld=new Promise(resolve=>{releaseAnalysis=resolve;});
  let pendingReads=0;
  const holdAnalysis=async route=>{pendingReads++;await analysisHeld;await route.continue();};
  await plannerPage.route(analysisPath,holdAnalysis);
  plannerPage.on('request',onPlannerWrite);
  const saved=plannerPage.waitForResponse(isSave);
  const requested=plannerPage.waitForRequest(isAnalysis);
  try{
    await proposal.click();
    assert.equal((await saved).status(),200);
    await requested;
    assert.equal(await smart.isVisible(),true,'Refreshing the confirmed plan must keep the suggestion workspace mounted.');
    await smart.getByRole('status').filter({hasText:'نتیجهٔ قبلی موقت و قابل اعمال نیست'}).waitFor();
    assert.equal(await proposal.isDisabled(),true,'A second apply must wait for current analysis.');
    assert.equal(await one.getAttribute('aria-pressed'),'true','Keep the explicit attendance preference during refresh');
    assert.equal(await one.isDisabled(),true);
    assert.equal(await generate.isDisabled(),true);
    assert.equal(await smart.locator('[data-schedule-freshness]').getAttribute('data-schedule-freshness'),'refreshing');
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,suggestedIds);
    assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,previousPlans[1].selectedOfferingIds);
  }finally{releaseAnalysis();}
  await savedNotice.waitFor();
  await refreshing.waitFor({state:'hidden'});
  await smart.getByText(/فاصلهٔ بین کلاس‌های فهرست ۶۰ دقیقه/).waitFor();
  assert.equal(await one.getAttribute('aria-pressed'),'true');
  assert.equal(pendingReads,1);
  assert.deepEqual(relatedWrites,['PUT']);
  await plannerPage.unroute(analysisPath,holdAnalysis);
  const failAnalysis=route=>route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable suggested-plan analysis'}});
  await plannerPage.route(analysisPath,failAnalysis);
  const savedAgain=plannerPage.waitForResponse(isSave);
  await proposal.click();
  assert.equal((await savedAgain).status(),200);
  const failure=plannerPage.getByRole('alert').filter({hasText:'Synthetic unavailable suggested-plan analysis'});
  await failure.waitFor();
  assert.equal(await smart.isVisible(),true);
  assert.equal(await proposal.count(),0,'An old suggestion must not become actionable after analysis fails.');
  assert.equal(await generate.isDisabled(),true);
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,suggestedIds);
  assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,previousPlans[1].selectedOfferingIds);
  await plannerPage.unroute(analysisPath,failAnalysis);
  await failure.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await failure.waitFor({state:'hidden'});
  await smart.waitFor();
  await proposal.waitFor();
  await savedNotice.waitFor();
  assert.equal(await one.getAttribute('aria-pressed'),'true');
  assert.deepEqual(relatedWrites,['PUT','PUT'],'Read recovery must not replay either confirmed save.');
  plannerPage.off('request',onPlannerWrite);
  pass('Applying a suggestion keeps the workspace, saved plan and one-day choice during analysis; failure recovery never resaves');
  stage='manual primary selection retains its registration workspace while analysis refreshes';
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:[]});
  await showAttendance(attendanceCourses[0]);
  await proposal.waitFor();
  const manualCourse=plannerPage.getByRole('article').filter({has:plannerPage.getByRole('heading',{name:attendanceCourses[0].name,exact:true})});
  const courseDisclosure=manualCourse.getByRole('button',{expanded:false}).first();
  if(await courseDisclosure.count())await courseDisclosure.click();
  const choosePrimary=manualCourse.getByRole('button',{name:'استاد اول',exact:true});
  await choosePrimary.waitFor();
  relatedWrites.length=0;
  let finishManualAnalysis=()=>{};
  const heldManualAnalysis=new Promise(resolve=>{finishManualAnalysis=resolve;});
  let manualReads=0;
  const manualFailure=async route=>{
    manualReads++;
    await heldManualAnalysis;
    const verified=await route.fetch();
    assert.equal(verified.status(),200);
    const payload=await verified.json();
    const row=payload.data.report.results.find(row=>row.offeringId===expectedPrimary[0]);
    assert(row);
    if(manualReads===1)payload.data.context.term.id='synthetic-wrong-display-term';
    else payload.data.report.results.push({...row,startTime:'11:11',endTime:'12:12'});
    await route.fulfill({response:verified,json:payload});
  };
  const duplicateRowsError=plannerPage.getByRole('alert').filter({hasText:'شناسهٔ گروه‌ها در گزارش ارائه‌ها معتبر نیست'});
  await plannerPage.route(analysisPath,manualFailure);
  plannerPage.on('request',onPlannerWrite);
  const primarySaved=plannerPage.waitForResponse(isSave);
  const primaryAnalyzed=plannerPage.waitForRequest(isAnalysis);
  const expectedPrimary=['off-'+attendanceCourses[0].id];
  try{
    await choosePrimary.click();
    assert.equal((await primarySaved).status(),200);
    await primaryAnalyzed;
    assert.equal(await smart.isVisible(),true,'Refreshing the confirmed primary must keep registration mounted.');
    assert.equal(await proposal.isDisabled(),true);
    assert.equal(await one.getAttribute('aria-pressed'),'true');
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,expectedPrimary);
    assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,previousPlans[1].selectedOfferingIds);
  }finally{finishManualAnalysis();}
  await contextAlert.waitFor({timeout:6000});
  assert.equal(await smart.isVisible(),true);
  assert.equal(await proposal.count(),0);
  assert.equal(await one.getAttribute('aria-pressed'),'true');
  await contextAlert.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await duplicateRowsError.waitFor({timeout:6000});
  assert.equal(await smart.isVisible(),true);
  assert.equal(await proposal.count(),0);
  await plannerPage.unroute(analysisPath,manualFailure);
  await duplicateRowsError.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await duplicateRowsError.waitFor({state:'hidden'});
  await manualCourse.getByText('اولویت ۱',{exact:true}).waitFor();
  assert.equal(await one.getAttribute('aria-pressed'),'true');
  assert.equal(manualReads,2);
  assert.deepEqual(relatedWrites,['PUT'],'Retrying analysis must not write the primary again.');
  plannerPage.off('request',onPlannerWrite);
  pass('Mismatched display context and duplicate groups block actions and recover without saving the primary twice');
  stage='timetable separates valid off-grid times from invalid or incomplete times';
  const offGridPlan=offGridCourses.map(course=>'off-'+course.id);
  const secondUnchanged=(await api(second.token,planPath)).selectedOfferingIds;
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:offGridPlan});
  await first.page.goto(origin+'/dashboard?tab=schedule');
  await first.page.locator('#tabPlannerTimetable').click();
  const offGrid=first.page.getByRole('region',{name:'کلاس‌های بدون زمان یا خارج از محدوده',exact:true});
  const getClass=name=>offGrid.getByText(name,{exact:true});
  for(const course of offGridCourses)await getClass(course.name).waitFor();
  const valid=await getClass(offGridCourses[0].name).locator('..').innerText();
  const invalid=await getClass(offGridCourses[1].name).locator('..').innerText();
  const missing=await getClass(offGridCourses[2].name).locator('..').innerText();
  assert.match(valid,/06:45–09:00/);
  assert.match(valid,/خارج از ساعت نمایش جدول/);
  assert.match(invalid,/بازهٔ ساعت معتبر نیست/);
  assert.doesNotMatch(invalid,/12:00|10:00/);
  assert.match(missing,/ساعت کلاس کامل نیست/);
  assert.doesNotMatch(missing,/15:45/);
  await first.page.emulateMedia({media:'print'});
  try{
    for(const course of offGridCourses)assert(await getClass(course.name).isVisible());
    assert.match(await getClass(offGridCourses[0].name).locator('..').innerText(),/06:45–09:00/);
  }finally{await first.page.emulateMedia({media:'screen'});}
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,offGridPlan);
  assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondUnchanged);
  pass('Timetable marks invalid and incomplete intervals, retains valid off-grid times, and preserves both saved plans on screen and print');
  stage='timetable retains readable plan while destructive actions wait for recovery';
  const timetablePage=first.page;
  const clearTimetable=timetablePage.locator('#btnClearSchedule');
  const removeRemaining=offGrid.getByRole('button',{name:`حذف ${offGridCourses[1].name} از برنامه`,exact:true});
  const printTimetable=timetablePage.locator('#btnPrintSchedule');
  const timetableAnalysis=timetablePage.getByRole('status').filter({hasText:'در حال به‌روزرسانی تحلیل برنامه'});
  const timetableFailure=timetablePage.getByRole('alert').filter({hasText:'Synthetic unavailable suggested-plan analysis'});
  const timetableWrites=[];
  const onTimetableWrite=request=>{if(new URL(request.url()).pathname===planPath+'/select'&&request.method()==='POST')timetableWrites.push(request.method());};
  timetablePage.on('request',onTimetableWrite);
  let releaseTimetableAnalysis=()=>{};
  const heldTimetableAnalysis=new Promise(resolve=>{releaseTimetableAnalysis=resolve;});
  let timetableReads=0;
  const failTimetableAnalysis=async route=>{timetableReads++;await heldTimetableAnalysis;await failAnalysis(route);};
  await timetablePage.route(analysisPath,failTimetableAnalysis);
  const remainingPlan=offGridPlan.slice(1);
  try {
    const savedRemoval=timetablePage.waitForResponse(r=>new URL(r.url()).pathname===planPath+'/select'&&r.request().method()==='POST');
    await offGrid.getByRole('button',{name:`حذف ${offGridCourses[0].name} از برنامه`,exact:true}).click();
    assert.equal((await savedRemoval).status(),200);
    await timetableAnalysis.waitFor();
    assert.equal(await removeRemaining.isDisabled(),true,'Retained groups cannot be removed while their confirmed analysis is pending.');
    assert.equal(await clearTimetable.isDisabled(),true,'The reset dialog cannot open while the confirmed plan is refreshing.');
    assert.equal(await printTimetable.isEnabled(),true,'Printing retained groups remains available.');
    await timetablePage.emulateMedia({media:'print'});
    try {
      const printNotice=timetablePage.locator('#schedule-planner-container').getByText(/تحلیل برنامه در حال به‌روزرسانی است؛ این برگه/);
      assert(await printNotice.isVisible(),'A printout made during refresh identifies the incomplete readback.');
      assert.equal(await timetablePage.getByText('داده‌های این نسخه نمونه‌اند و به ثبت‌نام واقعی مربوط نیستند.',{exact:true}).count(),0);
    } finally {await timetablePage.emulateMedia({media:'screen'});}
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,remainingPlan);
  } finally {releaseTimetableAnalysis();}
  await timetableFailure.waitFor();
  assert.equal(await removeRemaining.count(),0,'Failed analysis must not present stale timetable rows.');
  assert.equal(await clearTimetable.count(),0);
  assert.equal(await printTimetable.isDisabled(),true);
  await timetablePage.unroute(analysisPath,failTimetableAnalysis);
  await timetableFailure.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await timetableFailure.waitFor({state:'hidden'});
  await timetableAnalysis.waitFor({state:'hidden'});
  assert.equal(await removeRemaining.isEnabled(),true,'Successful read recovery restores removal.');
  assert.equal(await clearTimetable.isEnabled(),true,'Successful read recovery restores reset.');
  assert.equal(timetableReads,1);
  assert.deepEqual(timetableWrites,['POST'],'Retry reads the confirmed plan without repeating its write.');
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,remainingPlan);
  assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondUnchanged);
  timetablePage.off('request',onTimetableWrite);
  pass('Timetable removal and reset wait for verified analysis, while printing remains available and Retry never writes');
  stage='different-start overlapping exams are rejected; unverified ranges stay date-only';
  const firstExamPlan=['verified','reversed','equal'].map(examOfferingId);
  const secondPlanBeforeExam=(await api(second.token,'/api/student/plan')).selectedOfferingIds;
  await api(first.token,'/api/student/journey',200,'PUT',{step:6});
  await api(first.token,'/api/student/plan',200,'PUT',{selectedOfferingIds:firstExamPlan});
  await api(first.token,'/api/student/plan',409,'PUT',{selectedOfferingIds:[...firstExamPlan,examOfferingId('confirmed')]});
  assert.deepEqual((await api(first.token,'/api/student/plan')).selectedOfferingIds,firstExamPlan);
  assert.deepEqual((await api(second.token,'/api/student/plan')).selectedOfferingIds,secondPlanBeforeExam);
  await stop();
  await start();
  assert.deepEqual((await api(first.token,'/api/student/plan')).selectedOfferingIds,firstExamPlan);
  assert.deepEqual((await api(second.token,'/api/student/plan')).selectedOfferingIds,secondPlanBeforeExam);
  await first.page.goto(origin+'/dashboard?tab=schedule');
  await first.page.locator('#tabPlannerExams').click();
  await first.page.getByText('همزمانی تاریخ آزمون:',{exact:true}).first().waitFor();
  assert.equal(await first.page.getByText('تداخل دقیق آزمون:',{exact:true}).count(),0);
  assert.equal(await first.page.getByText(/مورد تداخل/,{exact:false}).count(),0,
    'Unverified exam times must not count as confirmed conflicts.');
  await first.page.getByText('تداخل قطعی پیدا نشد',{exact:true}).waitFor();
  const examTimeReview=first.page.getByRole('region',{name:'بررسی زمان امتحان',exact:true});
  await examTimeReview.waitFor();
  assert.equal(await examTimeReview.getByRole('listitem').count(),3);
  assert.equal(await first.page.locator('#tabPlannerExams').getByText('۳',{exact:true}).getAttribute('aria-label'),'۳ مورد نیازمند بررسی ساعت امتحان');
  assert.equal(await first.page.getByText('ساعت نامشخص',{exact:true}).count(),2);
  assert.equal(await first.page.getByText('۰۹:۰۰–۱۰:۳۰',{exact:true}).count(),1);
  const examDownload=first.page.waitForEvent('download');
  await first.page.locator('#btnExportICS').click();
  const examCalendar=await examDownload;
  assert.match(examCalendar.suggestedFilename(),/^darschyn-exams-\d+\.ics$/);
  const calendarText=(await readFile(await examCalendar.path(),'utf8')).replace(/\r\n[ \t]/g,'');
  const examEvents=calendarText.split('BEGIN:VEVENT').slice(1);
  assert.equal(examEvents.length,3);
  assert.match(examEvents.find(event=>event.includes('Verified start QA')), /^DTSTART:20260410T053000Z\r?$/m);
  assert.match(examEvents.find(event=>event.includes('Verified start QA')), /^DTEND:20260410T070000Z\r?$/m);
  for(const name of ['Reversed range QA','Equal range QA']){
    const event=examEvents.find(event=>event.includes(name));
    assert.match(event,/^DTSTART;VALUE=DATE:20260410\r?$/m);
    assert.match(event,/^TRANSP:TRANSPARENT\r?$/m);
    assert.doesNotMatch(event,/^DTSTART:/m);
  }
  pass('Verified exam ranges keep their end in downloads; uncertain clocks stay date-only without changing save rules');
  pass('The planner separates exam-time review from confirmed conflicts without changing the saved plan');
  stage='verified adjacent exam windows do not show an uncertainty advisory';
  const adjacentPlan=['verified','adjacent'].map(examOfferingId);
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:adjacentPlan});
  await first.page.goto(origin+'/dashboard?tab=schedule');
  await first.page.locator('#tabPlannerExams').click();
  await first.page.getByText('۱۰:۳۰–۱۱:۰۰',{exact:true}).waitFor();
  await first.page.getByText('۰۹:۰۰–۱۰:۳۰',{exact:true}).waitFor();
  assert.equal(await first.page.getByText('همزمانی تاریخ آزمون:',{exact:true}).count(),0);
  assert.equal(await first.page.getByText('تداخل دقیق آزمون:',{exact:true}).count(),0);
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,adjacentPlan);
  assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondPlanBeforeExam);
  assert.equal(await examTimeReview.count(),0);
  pass('Verified adjacent exams are shown without an uncertainty advisory and preserve each saved plan');
  stage='a partial offering report cannot certify the saved timetable as complete';
  const partialPlanPage=first.page;
  const partialCoverage=partialPlanPage.getByRole('region',{name:'پوشش گروه‌های برنامه',exact:true});
  const hiddenOffering=examOfferingId('adjacent');
  const lostOfferingReport=async route=>{
    const verified=await route.fetch();
    assert.equal(verified.status(),200);
    const payload=await verified.json();
    const rows=payload.data.report.results;
    assert.equal(rows.filter(row=>row.offeringId===hiddenOffering).length,1);
    payload.data.report.results=rows.filter(row=>row.offeringId!==hiddenOffering);
    await route.fulfill({response:verified,json:payload});
  };
  relatedWrites.length=0;
  partialPlanPage.on('request',onPlannerWrite);
  await partialPlanPage.route(analysisPath,lostOfferingReport);
  try{
    await partialPlanPage.goto(origin+'/dashboard?tab=schedule');
    await partialPlanPage.locator('#tabPlannerExams').click();
    await partialPlanPage.getByText('۰۹:۰۰–۱۰:۳۰',{exact:true}).waitFor();
    await partialCoverage.waitFor({timeout:3000});
    assert.match(await partialCoverage.innerText(),/۱ گروه/);
    assert.equal(await partialPlanPage.getByText('بدون تداخل',{exact:true}).count(),0);
    await partialPlanPage.getByText('بررسی تداخل کامل نیست',{exact:true}).waitFor();
    assert.equal(await partialPlanPage.getByText('۱۰:۳۰–۱۱:۰۰',{exact:true}).count(),0);
    assert.match(await partialPlanPage.locator('#btnExportICS').getAttribute('aria-describedby'),/saved-plan-coverage/);
    await partialPlanPage.getByText('واحد گروه‌های قابل مشاهده',{exact:true}).waitFor();
    await partialPlanPage.getByText('با گزارش ناقص مشخص نیست',{exact:true}).waitFor();
    const partialDownload=partialPlanPage.waitForEvent('download');
    await partialPlanPage.locator('#btnExportICS').click();
    const partialCalendar=(await readFile(await (await partialDownload).path(),'utf8')).replace(/\r\n[ \t]/g,'');
    assert.equal(partialCalendar.split('BEGIN:VEVENT').length-1,1);
    assert.match(partialCalendar,/Verified start QA/);
    await partialPlanPage.emulateMedia({media:'print'});
    try{assert(await partialCoverage.isVisible());}
    finally{await partialPlanPage.emulateMedia({media:'screen'});}
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,adjacentPlan);
    assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondPlanBeforeExam);
  }finally{await partialPlanPage.unroute(analysisPath,lostOfferingReport);}
  await partialPlanPage.goto(origin+'/dashboard?tab=schedule');
  await partialPlanPage.locator('#tabPlannerExams').click();
  await partialPlanPage.getByText('۱۰:۳۰–۱۱:۰۰',{exact:true}).waitFor();
  await partialPlanPage.getByText('بدون تداخل',{exact:true}).waitFor();
  assert.equal(await partialCoverage.count(),0);
  assert.deepEqual(relatedWrites,[]);
  partialPlanPage.off('request',onPlannerWrite);
  pass('Partial offering coverage limits timetable claims without modifying either saved plan');
  stage='confirmed plan reset preserves the open exam calendar and does not repeat the write';
  const resetPage=first.page,resetPlan=resetPage.locator('#btnClearSchedule');
  const plannerWorkspace=resetPage.getByRole('region',{name:'برنامه‌ریز و جدول زمانی',exact:true});
  const resetDialog=resetPage.getByRole('alertdialog',{name:'پاک‌کردن برنامهٔ انتخابی؟'});
  const confirmReset=resetDialog.getByRole('button',{name:'بله، پاک کن',exact:true});
  const emptyExams=resetPage.getByText('برای نمایش تقویم امتحانات، ابتدا گروه‌های موردنظر را به برنامه اضافه کن.',{exact:true});
  const beforeReset=await api(first.token,planPath);
  relatedWrites.length=0;
  resetPage.on('request',onPlannerWrite);
  await resetPlan.focus();
  await resetPlan.press('Enter');
  assert.equal(await resetDialog.getByRole('button',{name:'انصراف',exact:true}).evaluate(el=>document.activeElement===el),true);
  await resetPage.keyboard.press('Escape');
  await resetDialog.waitFor({state:'hidden'});
  assert.equal(await resetPlan.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(relatedWrites,[]);
  const resetWriteFailure=route=>route.request().method()==='PUT'
    ?route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable plan reset'}})
    :route.fallback();
  const resetPlanRoute=url=>url.origin===origin&&url.pathname===planPath;
  await resetPage.route(resetPlanRoute,resetWriteFailure);
  await resetPlan.click();
  await confirmReset.click();
  stage='reset recovery: uncertain response must disable confirmation';
  await resetDialog.getByRole('alert').waitFor();
  assert.equal(await confirmReset.isDisabled(),true,'An uncertain reset must block blind replay.');
  assert.deepEqual(await api(first.token,planPath),beforeReset);
  await resetPage.unroute(resetPlanRoute,resetWriteFailure);
  await resetDialog.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await resetDialog.waitFor({state:'hidden'});
  stage='reset recovery: missing receipt, read-only reconciliation and retained exam view';
  await resetPage.getByRole('status').filter({hasText:'رسید عملیات قبلی پیدا نشد'}).waitFor();
  await resetPage.waitForFunction(()=>document.querySelector('#tabPlannerExams')?.getAttribute('aria-pressed')==='true');
  assert.deepEqual(await api(first.token,planPath),beforeReset);
  assert.deepEqual(relatedWrites,['PUT'],'Recovery is read-only, even for an unobserved operation.');
  // A second authenticated session writes the same valid plan while the
  // first browser still holds its prior version. The browser must refuse
  // the stale reset even though the selected groups have not changed.
  stage='reset recovery: real competing session invalidates prior version';
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:beforeReset.selectedOfferingIds});
  const afterCompetingWrite=await api(first.token,planPath);
  assert.notEqual(afterCompetingWrite.writeVersion,beforeReset.writeVersion);
  await resetPlan.click();
  const staleReset=resetPage.waitForResponse(isSave);
  await confirmReset.click();
  assert.equal((await staleReset).status(),412);
  await resetDialog.getByRole('alert').waitFor();
  assert.equal(await confirmReset.isDisabled(),true);
  assert.deepEqual(await api(first.token,planPath),afterCompetingWrite);
  assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondPlanBeforeExam);
  stage='reset recovery: stale version reload never writes and retains exam view';
  await resetDialog.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await resetDialog.waitFor({state:'hidden'});
  await resetPage.getByRole('status').filter({hasText:'رسید عملیات قبلی پیدا نشد'}).waitFor();
  await resetPage.waitForFunction(()=>document.querySelector('#tabPlannerExams')?.getAttribute('aria-pressed')==='true');
  assert.deepEqual(relatedWrites,['PUT','PUT']);
  await resetPlan.click();
  await confirmReset.waitFor();
  stage='reset recovery: fresh explicit confirmation and retained workspace';
  let releaseResetAnalysis=()=>{};
  const heldResetAnalysis=new Promise(resolve=>{releaseResetAnalysis=resolve;});
  let resetReads=0;
  const resetAnalysis=async route=>{resetReads++;await heldResetAnalysis;await failAnalysis(route);};
  await resetPage.route(analysisPath,resetAnalysis);
  const resetSaved=resetPage.waitForResponse(isSave);
  const resetRead=resetPage.waitForRequest(isAnalysis);
  try{
    await confirmReset.click();
    assert.equal((await resetSaved).status(),200);
    await resetRead;
    stage='reset recovery: committed empty exam view';
    await emptyExams.waitFor({state:'visible'});
    assert.equal(await emptyExams.isVisible(),true,'A confirmed reset must keep the selected exam calendar mounted.');
    stage='reset recovery: accessible focus after removal of reset trigger';
    await resetPage.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='برنامه‌ریز و جدول زمانی');
    assert.equal(await plannerWorkspace.evaluate(el=>document.activeElement===el),true,'After its trigger disappears, move focus to the retained workspace.');
    stage='reset recovery: exact persisted empty plan and peer isolation';
    const saved=await api(first.token,planPath);
    assert.deepEqual(saved.selectedOfferingIds,[]);
    assert.deepEqual(saved.coursePriorities,[]);
    assert.deepEqual(saved.offeringPriorities,{});
    assert.deepEqual(saved.wishlistCourseIds,beforeReset.wishlistCourseIds);
    assert.deepEqual((await api(second.token,planPath)).selectedOfferingIds,secondPlanBeforeExam);
  }finally{releaseResetAnalysis();}
  stage='reset recovery: failed analysis and read-only retry';
  await failure.waitFor();
  assert.equal(await emptyExams.isVisible(),true);
  await resetPage.unroute(analysisPath,resetAnalysis);
  await failure.getByRole('button',{name:'دریافت دوباره اطلاعات',exact:true}).click();
  await failure.waitFor({state:'hidden'});
  await emptyExams.waitFor();
  assert.equal(resetReads,1);
  assert.deepEqual(relatedWrites,['PUT','PUT','PUT'],'Only the uncertain attempt, stale attempt and fresh explicit confirmation may send a write.');
  resetPage.off('request',onPlannerWrite);
  pass('Clearing the plan preserves the open exam calendar and focus; analysis retry never clears twice');
  stage='editing registration priorities never saves the corequisite-adjusted execution order';
  const [dependent,pending,independent,corequisite]=queueCourses;
  const preferred=queueCourses.map(course=>course.id);
  const selected=[dependent,independent,corequisite].map(course=>'off-'+course.id);
  // A student without a persisted plan receives a fresh default timestamp on GET.
  const planChoices=({selectedOfferingIds,coursePriorities,offeringPriorities,wishlistCourseIds})=>
    ({selectedOfferingIds,coursePriorities,offeringPriorities,wishlistCourseIds});
  const otherPlanBeforeReorder=planChoices(await api(second.token,planPath));
  await api(first.token,'/api/student/wishlist',200,'PUT',{courseIds:preferred});
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:selected,coursePriorities:preferred});
  // Start this independent queue scenario from the confirmed final guided step.
  await api(first.token,'/api/student/journey',200,'PUT',{step:6});
  const queuePage=first.page;
  const waitForGuidedQueue=async()=>{
    await queuePage.getByRole('region',{name:'مسیر گام‌به‌گام آماده‌سازی انتخاب واحد',exact:true})
      .locator('[aria-current="step"][aria-label^="مرحلهٔ ۶:"]').waitFor();
    assert.equal(await queuePage.getByRole('group',{name:'مراحل انتخاب واحد',exact:true}).count(),0);
  };
  await queuePage.goto(origin+'/dashboard?tab=registration');
  await waitForGuidedQueue();
  const queue=queuePage.getByRole('region',{name:'صف سریع ثبت دروس',exact:true});
  const list=queue.getByRole('list',{name:'ترتیب ثبت دروس',exact:true});
  const order=()=>list.locator(':scope > li strong').allTextContents();
  const next=queue.getByRole('button',{name:'کپی کد درس بعدی',exact:true});
  const ready=async()=>{
    await list.getByText(dependent.name,{exact:true}).waitFor();
    await queuePage.waitForFunction(()=>!document.querySelector('[aria-label="کپی کد درس بعدی"]')?.disabled);
  };
  await ready();
  assert.deepEqual(await order(),[independent.name,corequisite.name,dependent.name]);
  stage='registration clipboard never replays an older write after a newer code is copied';
  const afterCopyPlan=await api(first.token,planPath);
  const queueCopyWrites=[];
  const onCopyPlanWrite=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/student/plan')&&request.method()!=='GET')queueCopyWrites.push(request.method());
  };
  queuePage.on('request',onCopyPlanWrite);
  await queuePage.evaluate(()=>{
    window.qaQueueClipboard='';
    window.qaQueueWrites=[];
    window.qaQueueFallback=[];
    Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:text=>{
      window.qaQueueWrites.push(text);
      if(window.qaQueueWrites.length===1)return new Promise((_,reject)=>{
        window.qaDenyQueueOlder=()=>reject(new DOMException('Synthetic late queue clipboard denial','NotAllowedError'));
      });
      window.qaQueueClipboard=text;
      return Promise.resolve();
    }});
    document.execCommand=command=>{
      if(command!=='copy')return false;
      window.qaQueueFallback.push(document.activeElement?.value);
      window.qaQueueClipboard=document.activeElement?.value;
      return true;
    };
  });
  try {
    await next.click();
    await queuePage.waitForFunction(()=>typeof window.qaDenyQueueOlder==='function');
    await queue.getByRole('button',{name:'کپی کد '+corequisite.name,exact:true}).click();
    await queue.getByText('کد «'+corequisite.name+'» کپی شد.',{exact:true}).waitFor();
    await queuePage.evaluate(async()=>{
      window.qaDenyQueueOlder();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    assert.deepEqual(await queuePage.evaluate(()=>window.qaQueueWrites),['QAQUEUE3','QAQUEUE4']);
    assert.deepEqual(await queuePage.evaluate(()=>window.qaQueueFallback),[],'Do not overwrite a newer queue code with a superseded fallback');
    assert.equal(await queuePage.evaluate(()=>window.qaQueueClipboard),'QAQUEUE4');
    assert.equal(await queue.getByText('کد «'+corequisite.name+'» کپی شد.',{exact:true}).isVisible(),true);
    assert.deepEqual(await api(first.token,planPath),afterCopyPlan);
    assert.deepEqual(queueCopyWrites,[]);
  } finally {
    await queuePage.evaluate(()=>{delete navigator.clipboard.writeText;delete document.execCommand;});
    queuePage.off('request',onCopyPlanWrite);
  }
  pass('Registration queue preserves its latest copied code and status without changing the saved plan');
  stage='registration keeps a mark on a saved group temporarily missing from a partial report';
  const independentItem=list.getByRole('listitem').filter({hasText:independent.name});
  const independentMark=independentItem.getByRole('button',{name:new RegExp('^علامت ثبت '+independent.name+' گروه')});
  const independentUnmark=independentItem.getByRole('button',{name:new RegExp('^لغو علامت ثبت '+independent.name+' گروه')});
  await independentMark.click();
  await independentUnmark.waitFor();
  const readChecklist=()=>queuePage.evaluate(()=>{
    const key=Object.keys(sessionStorage).find(key=>key.startsWith('darschin-reg-progress-'));
    return key?JSON.parse(sessionStorage.getItem(key)):null;
  });
  const marked=await readChecklist();
  assert.equal(marked.length,1);
  let coverage='one missing';
  const queueReads=[];
  const onQueueRead=request=>{
    if(new URL(request.url()).pathname==='/api/eligibility/evaluate'&&request.method()==='POST')queueReads.push(request.postDataJSON());
  };
  const omitSavedGroup=async route=>{
    const verified=await route.fetch();
    const payload=await verified.json();
    assert.equal(payload.success,true);
    if(coverage==='one missing')payload.data.report.results=payload.data.report.results.filter(row=>row.offeringId!=='off-'+independent.id);
    if(coverage==='all missing')payload.data.report.results=[];
    await route.fulfill({response:verified,json:payload});
  };
  queuePage.on('request',onCopyPlanWrite);
  queuePage.on('request',onQueueRead);
  await queuePage.route(analysisPath,omitSavedGroup);
  try {
    await queuePage.reload();
    await waitForGuidedQueue();
    await ready();
    assert.equal(await independentItem.count(),0,'The missing group is not fabricated in the queue');
    assert.deepEqual(await readChecklist(),marked,'A partial report must not erase the existing mark');
    const incomplete=queue.locator('#registration-queue-coverage');
    const reevaluate=queue.getByRole('button',{name:'دریافت دوباره تحلیل گروه‌ها',exact:true});
    await incomplete.waitFor();
    assert.match(await incomplete.innerText(),/اطلاعات بعضی گروه‌های ذخیره‌شده/);
    const beforeRetry=queueReads.length;
    coverage='all missing';
    await reevaluate.click();
    await queue.locator('[data-copy-state="partial"]').waitFor();
    assert.equal(await list.getByRole('listitem').count(),0);
    assert.equal(await next.isDisabled(),true);
    assert.equal(await queue.getByText('درس‌ها را انتخاب کرده‌ای؛ حالا برای تشکیل صف ثبت، در مرحلهٔ استاد و ساعت، استاد و گروه اول هر درس را مشخص کن.',{exact:true}).count(),0);
    assert.deepEqual(await readChecklist(),marked);
    assert.equal(queueReads.length,beforeRetry+1);
    coverage='complete';
    await reevaluate.click();
    await ready();
    await independentUnmark.waitFor();
    await incomplete.waitFor({state:'hidden'});
    assert.equal(queueReads.length,beforeRetry+2);
    for(const read of queueReads.slice(beforeRetry))assert.deepEqual(read.plannedCourseIds,afterCopyPlan.selectedOfferingIds);
  } finally {await queuePage.unroute(analysisPath,omitSavedGroup); queuePage.off('request',onQueueRead);}
  assert.deepEqual(await readChecklist(),marked);
  assert.deepEqual(await api(first.token,planPath),afterCopyPlan);
  assert.deepEqual(queueCopyWrites,[]);
  await independentUnmark.click();
  await independentMark.waitFor();
  queuePage.off('request',onCopyPlanWrite);
  pass('Registration discloses partial and all-missing group coverage, retries read-only, and preserves the exact mark and plan');
  stage='registration priorities preserve the saved order across a guided reload';
  const dependentCopy=queue.getByRole('button',{name:'کپی کد '+dependent.name,exact:true});
  assert.equal(await dependentCopy.isDisabled(),true,'An unmarked corequisite must still lock its dependent.');
  await queue.getByRole('button',{name:'چیدمان',exact:true}).click();
  assert.deepEqual(await order(),[dependent.name,independent.name,corequisite.name],
    'Editing must start from the saved preferences, not the adjusted registration order.');
  assert.equal(await next.isDisabled(),true,'Quick copy must not imply that the preference view is a runnable order.');
  const saves=[];
  const onQueueWrite=request=>{
    if(new URL(request.url()).pathname===planPath&&request.method()==='PUT')saves.push(request.postDataJSON());
  };
  queuePage.on('request',onQueueWrite);
  const down=queue.getByRole('button',{name:'انتقال '+dependent.name+' به پایین',exact:true});
  const planned=[independent.id,pending.id,dependent.id,corequisite.id];
  const savedReorder=queuePage.waitForResponse(isSave);
  await down.click();
  assert.equal((await savedReorder).status(),200);
  await queue.getByText('ترتیب دلخواه ذخیره شد؛ تقدم همنیازها در صورت نیاز رعایت می‌شود.',{exact:true}).waitFor();
  queuePage.off('request',onQueueWrite);
  assert.deepEqual(saves,[{coursePriorities:planned}]);
  assert.deepEqual(await order(),[independent.name,dependent.name,corequisite.name]);
  await queue.getByRole('button',{name:'اتمام چیدمان',exact:true}).click();
  assert.deepEqual(await order(),[independent.name,corequisite.name,dependent.name]);
  assert.equal(await dependentCopy.isDisabled(),true);
  assert.equal(await next.isEnabled(),true);
  const reorderedPlan=await api(first.token,planPath);
  assert.deepEqual(reorderedPlan.coursePriorities,planned);
  assert.deepEqual(reorderedPlan.selectedOfferingIds,selected);
  assert.deepEqual(reorderedPlan.wishlistCourseIds,preferred);
  assert.deepEqual(planChoices(await api(second.token,planPath)),otherPlanBeforeReorder);
  await queuePage.reload();
  await waitForGuidedQueue();
  await ready();
  await queue.getByRole('button',{name:'چیدمان',exact:true}).click();
  assert.deepEqual(await order(),[independent.name,dependent.name,corequisite.name]);
  pass('Registration sorts saved preferences separately from corequisite order and preserves courses without a group');
  stage='weekly review preserves confirmed groups before opening the manual queue';
  await api(first.token,journeyPath,200,'PUT',{step:5});
  const weeklyUrl=origin+'/dashboard?tab=registration';
  const reviewRegionName='جدول هفتگی گروه‌های ذخیره‌شده';
  const weekly=queuePage.getByRole('region',{name:reviewRegionName,exact:true});
  const reviewWeek=stepper.getByRole('button',{name:'مرور جدول هفتگی',exact:true});
  const continueQueue=stepper.getByRole('button',{name:'رفتن به صف ثبت',exact:true});
  const weeklyWrites=[];
  const onWeeklyWrite=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/student/')&&request.method()!=='GET'){
      weeklyWrites.push([new URL(request.url()).pathname,request.postDataJSON()]);
    }
  };
  queuePage.on('request',onWeeklyWrite);
  try{
    await queuePage.goto(weeklyUrl);
    await reviewWeek.waitFor();
    assert.equal(await queue.count(),0,'The teacher workspace must not expose the manual queue');
    await reviewWeek.focus();
    await queuePage.keyboard.press('Enter');
    await weekly.waitFor();
    assert.equal(await queue.count(),0,'Week review must not expose queue controls');
    assert.equal(await weekly.getByRole('button',{name:/حذف .* از برنامه/}).count(),0);
    await queuePage.waitForFunction(()=>document.activeElement?.matches('.dc-stepper h2')&&
      document.activeElement.textContent?.includes('مرور جدول هفتگی'));
    assert.equal(new URL(queuePage.url()).searchParams.get('review'),'week');
    assert.match(await weekly.innerText(),/۰۷:۰۰ تا ۲۰:۰۰/);
    if(mode==='mobile'){
      await weekly.getByRole('tab',{name:/یکشنبه/}).click();
      const actualClass=weekly.getByRole('tabpanel').getByRole('listitem').filter({hasText:independent.name});
      assert.equal(await actualClass.isVisible(),true);
      assert.deepEqual(await actualClass.locator('time').allTextContents(),['11:00','12:00']);
    }else{
      const actualClass=weekly.getByText(independent.name,{exact:true}).filter({visible:true}).first();
      assert.equal(await actualClass.isVisible(),true);
      assert.match(await actualClass.locator('..').getAttribute('title'),/11:00.*12:00/);
      assert.equal(await weekly.getByText(pending.name,{exact:true}).count(),0);
    }
    const examToggle=weekly.locator('summary').filter({hasText:'مرور امتحان‌ها'});
    const examReview=weekly.getByRole('heading',{name:'تقویم و تجمعات امتحانات پایان‌ترم',exact:true});
    await examToggle.waitFor();
    assert.equal(await examReview.isVisible(),false,'Exam detail should not crowd the initial weekly view');
    await examToggle.focus();
    await queuePage.keyboard.press('Enter');
    await examReview.waitFor();
    const exams=examToggle.locator('..');
    const exactExam=exams.getByText(independent.name,{exact:true}).and(exams.locator('span')).locator('..');
    assert.match(await exactExam.innerText(),/۰۹:۰۰–۱۰:۰۰/);
    assert.equal(await exams.getByText(corequisite.name,{exact:true}).isVisible(),true);
    assert.equal(await exams.getByText('دروس بدون تاریخ امتحان مشخص:',{exact:true}).isVisible(),true);
    assert.equal(await exams.getByText(pending.name,{exact:true}).count(),0);
    const examReviewNotice=exams.getByTestId('exam-calendar-time-review');
    await examReviewNotice.waitFor();
    assert.match(await examReviewNotice.innerText(),/تداخل قطعی نیست/);
    assert.ok((await examReviewNotice.innerText()).includes(independent.name));
    assert.ok((await examReviewNotice.innerText()).includes(dependent.name));
    assert.ok(!(await examReviewNotice.innerText()).includes(corequisite.name));
    await queuePage.keyboard.press('Enter');
    assert.equal(await examReview.isVisible(),false);
    const savedWeek=await api(first.token,planPath);
    assert.deepEqual(planChoices(savedWeek),planChoices(reorderedPlan));
    assert.equal(savedWeek.journeyStep,5);
    await queuePage.reload();
    await weekly.waitFor();
    assert.equal(await queue.count(),0);
    await stepper.getByRole('button',{name:'بازگشت به استاد و ساعت',exact:true}).click();
    await reviewWeek.waitFor();
    assert.equal(await weekly.count(),0);
    assert.equal(new URL(queuePage.url()).searchParams.has('review'),false);
    await queuePage.goBack();
    await weekly.waitFor();
    assert.deepEqual(weeklyWrites,[],'Opening, reloading and leaving weekly review must be read-only');
    let releaseFinal=()=>{};
    const holdFinal=new Promise(resolve=>{releaseFinal=resolve;});
    const heldFinalRoute=async route=>{await holdFinal;await route.continue();};
    await queuePage.route(stepPattern,heldFinalRoute);
    try{
      const started=queuePage.waitForRequest(request=>new URL(request.url()).pathname===journeyPath&&request.method()==='PUT');
      await continueQueue.click();
      await started;
      assert.equal(await weekly.isVisible(),true,'Keep the week on screen until the save receipt arrives');
      assert.equal(await queue.count(),0);
      assert.equal(await stepper.getByRole('button',{name:'در حال ذخیره…',exact:true}).isDisabled(),true);
    }finally{
      releaseFinal();
    }
    await ready();
    await queuePage.unroute(stepPattern,heldFinalRoute);
    assert.equal(await weekly.count(),0);
    assert.equal(new URL(queuePage.url()).searchParams.has('review'),false);
    assert.deepEqual(weeklyWrites,[[journeyPath,{step:6}]]);
    assert.deepEqual(planChoices(await api(first.token,planPath)),planChoices(reorderedPlan));
    assert.deepEqual(await order(),[independent.name,corequisite.name,dependent.name]);
    const quickCopyState=queue.locator('#registration-queue-copy-state');
    assert.equal(await quickCopyState.getAttribute('data-copy-state'),'ready');
    assert.equal(await next.getAttribute('aria-describedby'),'registration-queue-copy-state');
    const queueSort=queue.getByRole('button',{name:'چیدمان',exact:true});
    await queueSort.click();
    assert.equal(await next.isDisabled(),true);
    assert.equal(await quickCopyState.getAttribute('data-copy-state'),'sorting');
    await queue.getByRole('button',{name:'اتمام چیدمان',exact:true}).click();
    assert.equal(await next.isEnabled(),true);
    assert.equal(await quickCopyState.getAttribute('data-copy-state'),'ready');
    const confirmedWeek=stepper.getByRole('button',{name:'بازبینی جدول هفتگی',exact:true});
    assert.equal(await confirmedWeek.isVisible(),true,'The final queue should provide its own read-only timetable review');
    await confirmedWeek.focus();
    await queuePage.keyboard.press('Enter');
    await weekly.waitFor();
    assert.equal(new URL(queuePage.url()).searchParams.get('review'),'confirmed-week');
    assert.equal(await stepSeven.getAttribute('aria-current'),'step');
    assert.equal(await queue.count(),0);
    await weekly.locator('summary').filter({hasText:'مرور امتحان‌ها'}).click();
    await weekly.getByTestId('exam-calendar-time-review').waitFor();
    await queuePage.reload();
    await weekly.waitFor();
    assert.equal(await queue.count(),0);
    const returnToQueue=stepper.getByRole('button',{name:'بازگشت به صف ثبت',exact:true});
    await returnToQueue.focus();
    await queuePage.keyboard.press('Enter');
    await ready();
    await queuePage.waitForFunction(()=>document.activeElement?.id==='registration-queue-list');
    assert.equal(await quickCopyState.getAttribute('data-copy-state'),'ready');
    assert.equal(new URL(queuePage.url()).searchParams.has('review'),false);
    assert.deepEqual(await order(),[independent.name,corequisite.name,dependent.name]);
    await queuePage.goBack();
    await weekly.waitFor();
    await stepSeven.click();
    await ready();
    assert.equal((await api(first.token,planPath)).journeyStep,6);
    assert.deepEqual(planChoices(await api(first.token,planPath)),planChoices(reorderedPlan));
    assert.deepEqual(weeklyWrites,[[journeyPath,{step:6}]],'The post-confirmation review must not resubmit progress or modify the plan');
    await queuePage.goto(weeklyUrl+'&review=week');
    await waitForGuidedQueue();
    await ready();
    assert.equal(await weekly.count(),0,'A stale review link must not override confirmed final progress');
    await queuePage.goto(origin+'/dashboard?tab=schedule');
    await queuePage.getByRole('heading',{name:'جدول پیوسته هفتگی',exact:true}).waitFor();
    assert.equal(await weekly.count(),0,'The standalone schedule link remains independent');
  } finally { queuePage.off('request',onWeeklyWrite); }
  pass('Guided weekly review is read-only, survives reload and browser Back, and carries the same plan to the manual queue');

  stage='editing courses from the final queue returns to the confirmed teacher step';
  await queuePage.goto(origin+'/dashboard?tab=registration');
  await waitForGuidedQueue();
  await ready();
  const beforeTeacherReturn=await api(first.token,planPath);
  const continueTeachers=queuePage.getByRole('button',{name:'مرحله بعد: اولویت استاد',exact:true});
  const teacherCards=queuePage.getByLabel('استادهای اولویت‌دار',{exact:true});
  const editJourneyWrites=[];
  const onEditJourneyWrite=request=>{
    const route=new URL(request.url()).pathname;
    if(route.startsWith('/api/student/')&&request.method()!=='GET')editJourneyWrites.push([route,request.postDataJSON()]);
  };
  let releaseTeacherReturn=()=>{};
  const teacherReturnSlot=new Promise(resolve=>{releaseTeacherReturn=resolve;});
  const holdTeacherReturn=async route=>{await teacherReturnSlot;await route.continue();};
  queuePage.on('request',onEditJourneyWrite);
  await queuePage.route(stepPattern,holdTeacherReturn);
  try{
    await queue.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).click();
    await continueTeachers.waitFor();
    await queuePage.reload();
    await stepper.locator('[aria-current="step"][aria-label^="مرحلهٔ ۶:"]').waitFor();
    assert.equal(await continueTeachers.isVisible(),true,'Reload must reopen the course editor without rewinding saved progress');
    assert.equal(new URL(queuePage.url()).searchParams.get('edit'),'courses');
    await queuePage.goBack();
    await ready();
    assert.equal(await continueTeachers.count(),0,'Back returns to the saved queue, not a second editor');
    await queuePage.goForward();
    await continueTeachers.waitFor();
    assert.equal(await queue.count(),0,'Forward returns to the editor without opening the queue');
    assert.equal(beforeTeacherReturn.journeyStep,6);
    assert.deepEqual(await api(first.token,planPath),beforeTeacherReturn,'Opening the editor must not change progress or choices.');
    assert.deepEqual(editJourneyWrites,[]);
    const teacherRequest=queuePage.waitForRequest(request=>new URL(request.url()).pathname===journeyPath&&request.method()==='PUT',{timeout:6000});
    await continueTeachers.focus();
    await queuePage.keyboard.press('Enter');
    await teacherRequest;
    assert.equal(await continueTeachers.isVisible(),true,'Keep the editor until the teacher step is confirmed.');
    assert.equal(await teacherCards.count(),0);
    assert.equal(await queue.count(),0);
    releaseTeacherReturn();
    await teacherCards.waitFor();
    assert.equal(new URL(queuePage.url()).searchParams.has('edit'),false);
    await queuePage.waitForFunction(()=>document.activeElement?.matches('.dc-stepper h2')&&
      document.activeElement.textContent?.includes('اولویت استاد'));
    assert.equal(await queue.count(),0);
    const returned=await api(first.token,planPath);
    assert.equal(returned.journeyStep,5);
    assert.deepEqual(planChoices(returned),planChoices(beforeTeacherReturn));
    assert.deepEqual(editJourneyWrites,[[journeyPath,{step:5}]]);
    await queuePage.reload();
    await teacherCards.waitFor();
    assert.equal(await queue.count(),0);
    await stepper.getByRole('button',{name:'مرور جدول هفتگی',exact:true}).waitFor();
    const flow=queuePage.getByRole('region',{name:'انتخاب درس و صف ثبت یکپارچه',exact:true});
    await flow.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).click();
    await continueTeachers.waitFor();
    assert.equal(new URL(queuePage.url()).searchParams.get('edit'),'courses');
    await queuePage.reload();
    await continueTeachers.waitFor();
    await continueTeachers.focus();
    await queuePage.keyboard.press('Enter');
    await teacherCards.waitFor();
    assert.equal(new URL(queuePage.url()).searchParams.has('edit'),false);
    assert.deepEqual(await api(first.token,planPath),returned);
    assert.deepEqual(editJourneyWrites,[[journeyPath,{step:5}]],'Reload and returning to the already confirmed teacher step must not resubmit progress.');
  }finally{
    releaseTeacherReturn();
    await queuePage.unroute(stepPattern,holdTeacherReturn);
    queuePage.off('request',onEditJourneyWrite);
  }
  pass('Course editing survives reload and history; the teacher workspace opens only after the required receipt');

  stage='completing a saved step does not pull the student out of another workspace';
  await reviewWeek.click();
  await weekly.waitFor();
  let releaseNavigationSave=()=>{};
  const navigationSlot=new Promise(resolve=>{releaseNavigationSave=resolve;});
  const holdNavigation=async route=>{await navigationSlot;await route.continue();};
  await queuePage.route(stepPattern,holdNavigation);
  try{
    const pending=queuePage.waitForRequest(request=>new URL(request.url()).pathname===journeyPath&&request.method()==='PUT');
    await continueQueue.click();
    await pending;
    const scheduleNav=mode==='mobile'
      ? queuePage.getByRole('button',{name:'مشاهدهٔ برنامهٔ انتخابی',exact:true})
      : queuePage.getByRole('button',{name:'برنامه من',exact:true});
    await scheduleNav.click();
    const standaloneWeek=queuePage.getByRole('heading',{name:'جدول پیوسته هفتگی',exact:true});
    await standaloneWeek.waitFor();
    assert.equal(new URL(queuePage.url()).searchParams.get('tab'),'schedule');
    const confirmed=queuePage.waitForResponse(response=>new URL(response.url()).pathname===journeyPath&&response.request().method()==='PUT');
    releaseNavigationSave();
    assert.equal((await confirmed).status(),200);
    await stepper.getByRole('button',{name:'مرحلهٔ قبل',exact:true}).waitFor();
    // The enabled previous-step action signals the matching response has been handled.
    await queuePage.waitForFunction(()=>[...document.querySelectorAll('.dc-stepper button')].some(
      button=>button.textContent?.trim()==='مرحلهٔ قبل'&&!button.disabled));
    assert.equal(new URL(queuePage.url()).searchParams.get('tab'),'schedule',
      'A confirmed progress write must not override a newer chosen workspace.');
    assert.equal(await standaloneWeek.isVisible(),true);
    assert.equal(await queue.count(),0);
    const confirmedPlan=await api(first.token,planPath);
    assert.equal(confirmedPlan.journeyStep,6);
    assert.deepEqual(planChoices(confirmedPlan),planChoices(beforeTeacherReturn));
    await queuePage.goto(weeklyUrl);
    await waitForGuidedQueue();
    await ready();
  }finally{
    releaseNavigationSave();
    await queuePage.unroute(stepPattern,holdNavigation);
  }
  pass('A confirmed journey write preserves explicit workspace navigation and resumes the final queue on request');


  stage='reopening a confirmed step does not rewrite it';
  await queuePage.goto(origin+'/dashboard?tab=schedule');
  await queuePage.getByRole('heading',{name:'جدول پیوسته هفتگی',exact:true}).waitFor();
  const confirmedQueueStep=stepper.getByRole('button',{name:'مرحلهٔ ۶: صف ثبت مشترک',exact:true});
  const reopenedWrites=[];
  const onReopenWrite=request=>{
    if(new URL(request.url()).pathname.startsWith('/api/student/')&&request.method()!=='GET'){
      reopenedWrites.push(new URL(request.url()).pathname);
    }
  };
  const savedBeforeReopen=await api(first.token,planPath);
  queuePage.on('request',onReopenWrite);
  try{
    await confirmedQueueStep.focus();
    await queuePage.keyboard.press('Enter');
    await waitForGuidedQueue();
    await ready();
    assert.deepEqual(reopenedWrites,[],'Reopening the confirmed queue must not save the same progress again');
    assert.equal(new URL(queuePage.url()).searchParams.get('tab'),'registration');
    await queuePage.waitForFunction(()=>document.activeElement?.id==='registration-queue-list');
    const historyLength=await queuePage.evaluate(()=>history.length);
    await confirmedQueueStep.focus();
    await queuePage.keyboard.press('Enter');
    assert.equal(await confirmedQueueStep.evaluate(el=>document.activeElement===el),true);
    assert.equal(await queuePage.evaluate(()=>history.length),historyLength);
    await queue.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).click();
    await continueTeachers.waitFor();
    await confirmedQueueStep.click();
    await waitForGuidedQueue();
    await ready();
    assert.equal(await continueTeachers.count(),0);
    await queuePage.reload();
    await waitForGuidedQueue();
    await ready();
    assert.deepEqual(await api(first.token,planPath),savedBeforeReopen);
    assert.deepEqual(reopenedWrites,[],'Opening, reselecting and reloading the saved queue are read-only');
    // Simulate the same account deliberately changing steps in another tab.
    await api(first.token,journeyPath,200,'PUT',{step:5});
    assert.equal(await confirmedQueueStep.getAttribute('aria-current'),'step');
    await confirmedQueueStep.click();
    assert.equal((await api(first.token,planPath)).journeyStep,5,'An older tab must not overwrite progress just by reselecting its open step');
    assert.deepEqual(reopenedWrites,[]);
    await queuePage.reload();
    await reviewWeek.waitFor();
    assert.deepEqual(planChoices(await api(first.token,planPath)),planChoices(savedBeforeReopen));
  }finally{queuePage.off('request',onReopenWrite);}
  pass('Reopening the saved queue preserves focus, history, plan choices and progress changed in another tab');

  stage='smart schedule previews a complete co-requisite pair before saving';
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:[]});
  await api(first.token,wishlistUrl,200,'PUT',{courseIds:coReqCourses.map(course=>course.id)});
  await api(first.token,'/api/student/journey',200,'PUT',{step:5});
  await plannerPage.goto(origin+'/dashboard?tab=registration');
  await smart.or(stepToPreferences).waitFor();
  if(await stepToPreferences.isVisible())await stepToPreferences.click();
  const possibleReads=[];
  const onCandidateRead=request=>{
    if(new URL(request.url()).pathname==='/api/eligibility/evaluate')possibleReads.push(request.postDataJSON().plannedCourseIds);
  };
  const writesBefore=relatedWrites.length;
  plannerPage.on('request',onPlannerWrite);
  plannerPage.on('request',onCandidateRead);
  const coReqIds=coReqCourses.map(course=>course.id);
  const simulateUnavailablePreview=route=>route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable co-requisite preview'}});
  await plannerPage.route('**/api/eligibility/evaluate',simulateUnavailablePreview);
  await generate.click();
  await smart.getByRole('alert').filter({hasText:'بررسی شرایط آموزشی انجام نشد'}).waitFor({timeout:6000});
  assert.equal(await proposal.count(),0);
  assert.equal(relatedWrites.length,writesBefore);
  await plannerPage.unroute('**/api/eligibility/evaluate',simulateUnavailablePreview);
  await generate.click();
  await proposal.waitFor({timeout:6000});
  assert.deepEqual(possibleReads,[coReqIds,coReqIds]);
  for(const course of coReqCourses)await smart.locator('article > ol').getByRole('listitem').filter({hasText:course.name}).waitFor();
  assert.equal(relatedWrites.length,writesBefore,'Preview must not save any groups');
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,[]);
  const acceptedPair=plannerPage.waitForResponse(response=>new URL(response.url()).pathname===planPath&&response.request().method()==='PUT');
  await proposal.click();
  assert.equal((await acceptedPair).status(),200);
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds.sort(),coReqCourses.map(course=>'off-'+course.id).sort());
  assert.deepEqual(relatedWrites.slice(writesBefore),['PUT']);
  plannerPage.off('request',onPlannerWrite);
  plannerPage.off('request',onCandidateRead);
  pass('Co-requisite pair is previewed from the current academic rules and saved only by an explicit atomic apply');

  stage='smart schedule rechecks retake eligibility without assuming same-term prerequisites';
  const retakeIds=retakeCourses.map(course=>course.id);
  const retakeGroups=retakeIds.map(id=>'off-'+id);
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:[]});
  await api(first.token,wishlistUrl,200,'PUT',{courseIds:retakeIds});
  const openRetakePlanner=async()=>{
    await plannerPage.goto(origin+'/dashboard?tab=registration');
    await smart.or(stepToPreferences).waitFor();
    if(await stepToPreferences.isVisible())await stepToPreferences.click();
    await generate.waitFor();
  };
  await openRetakePlanner();
  await generate.click();
  await smart.getByRole('button',{name:'بررسی گروه‌ها: '+retakeCourses[0].name,exact:true}).waitFor({timeout:6000});
  assert.equal(await proposal.count(),0,'An ordinary unpassed prerequisite may not be planned concurrently.');
  assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,[]);

  const retakeRecord=await api(first.token,'/api/student/passed-courses',200,'POST',{
    courseId:retakeIds[1],status:'FAILED',grade:7,
  });
  const retakeWritesStart=relatedWrites.length;
  plannerPage.on('request',onPlannerWrite);
  try{
    await openRetakePlanner();
    await generate.click();
    await proposal.waitFor({timeout:6000});
    assert.equal(relatedWrites.length,retakeWritesStart);
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,[]);
    const receipt=plannerPage.waitForResponse(response=>new URL(response.url()).pathname===planPath&&response.request().method()==='PUT');
    await proposal.click();
    assert.equal((await receipt).status(),200);
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds.sort(),retakeGroups.sort());
    assert.deepEqual(relatedWrites.slice(retakeWritesStart),['PUT']);
  }finally{
    plannerPage.off('request',onPlannerWrite);
    await api(first.token,planPath,200,'PUT',{selectedOfferingIds:[]});
    await api(first.token,wishlistUrl,200,'PUT',{courseIds:coReqIds});
    await api(first.token,'/api/student/passed-courses/'+retakeRecord.id,200,'DELETE');
  }
  pass('A server-confirmed concurrent retake becomes a proposal; an ordinary prerequisite stays blocked');

  stage='a pending schedule preview does not lock or open a changed saved plan';
  await api(first.token,planPath,200,'PUT',{selectedOfferingIds:[]});
  await plannerPage.goto(origin+'/dashboard?tab=registration');
  await smart.or(stepToPreferences).waitFor();
  if(await stepToPreferences.isVisible())await stepToPreferences.click();
  const activeTheoryId='off-'+coReqCourses[1].id;
  const theoryTeachers=plannerPage.locator('#course-teachers-'+coReqCourses[1].id);
  const theoryPrimary=theoryTeachers.getByRole('button',{name:'استاد اول',exact:true});
  await theoryPrimary.waitFor();
  const pendingPattern='**/api/eligibility/evaluate';
  let releasePrevious=()=>{};
  const previousResponseHeld=new Promise(resolve=>{releasePrevious=resolve;});
  let previousResponseReady=()=>{};
  const previousResponseFetched=new Promise(resolve=>{previousResponseReady=resolve;});
  let previousRouteDone=Promise.resolve();
  const holdPreviousCandidate=route=>{
    if(JSON.stringify(route.request().postDataJSON().plannedCourseIds)!==JSON.stringify(coReqIds))return route.fallback();
    previousRouteDone=(async()=>{
      const response=await route.fetch();
      assert.equal(response.status(),200);
      previousResponseReady();
      await previousResponseHeld;
      await route.fulfill({response});
    })();
    return previousRouteDone;
  };
  const writesBeforeChange=relatedWrites.length;
  plannerPage.on('request',onPlannerWrite);
  await plannerPage.route(pendingPattern,holdPreviousCandidate);
  try{
    await generate.click();
    let previousResponseTimeout;
    try{
      await Promise.race([previousResponseFetched,new Promise((_,reject)=>{
        previousResponseTimeout=setTimeout(()=>reject(Error('Old preview was not received by the isolated server')),6000);
      })]);
    }finally{clearTimeout(previousResponseTimeout);}
    assert.equal(await generate.isDisabled(),true);
    const primarySaved=plannerPage.waitForResponse(isSave);
    const newAnalysis=plannerPage.waitForResponse(response=>
      new URL(response.url()).pathname==='/api/eligibility/evaluate'&&
      JSON.stringify(response.request().postDataJSON().plannedCourseIds)===JSON.stringify([activeTheoryId]));
    await theoryPrimary.click();
    assert.equal((await primarySaved).status(),200);
    assert.equal((await newAnalysis).status(),200);
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,[activeTheoryId]);
    await plannerPage.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>
      button.textContent?.trim()==='پیشنهاد برنامه‌ها'&&!button.disabled),{},{timeout:6000});
    assert.equal(await proposal.count(),0,'A saved-plan change must not generate a preview by itself.');
    const receivedPrevious=plannerPage.waitForResponse(response=>
      new URL(response.url()).pathname==='/api/eligibility/evaluate'&&
      JSON.stringify(response.request().postDataJSON().plannedCourseIds)===JSON.stringify(coReqIds));
    releasePrevious();
    const obsolete=await receivedPrevious;
    assert.equal(obsolete.status(),200);
    assert.equal(await obsolete.finished(),null);
    await plannerPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await proposal.count(),0,'A late preview from the previous plan must not open the new plan.');
    await generate.click();
    await proposal.waitFor();
    assert.deepEqual((await api(first.token,planPath)).selectedOfferingIds,[activeTheoryId]);
    assert.deepEqual(relatedWrites.slice(writesBeforeChange),['PUT'],'Only the explicit teacher selection can write.');
  }finally{
    releasePrevious();
    await previousRouteDone;
    await plannerPage.unroute(pendingPattern,holdPreviousCandidate);
    plannerPage.off('request',onPlannerWrite);
  }
  pass('Late co-requisite previews never block, open, or save a changed student plan');

  stage='academic chart manager retries the same chart without stale details or writes';
  const chartAdmin=await login(chartAdminFixture,'/admin?tab=curricula');
  const chartPage=chartAdmin.page;
  await chartPage.goto(origin+'/admin?tab=curricula');
  const chartSelect=chartPage.locator('#chart-selection');
  const publish=chartPage.getByRole('region',{name:'وضعیت انتشار چارت',exact:true});
  await chartSelect.locator('option[value="'+chart.id+'"]').waitFor({state:'attached'});
  await chartSelect.selectOption(chart.id);
  await publish.getByText(chart.name,{exact:false}).first().waitFor();
  const nextPath='/api/curriculum/'+encodeURIComponent(preflightChart.id)+'/full';
  const wrongPath='/api/curriculum/'+encodeURIComponent(chart.id)+'/full';
  const transitionRequests=[];
  const onChartRequest=request=>{
    const route=new URL(request.url()).pathname;
    if(route.startsWith('/api/curriculum'))transitionRequests.push([route,request.method()]);
  };
  chartPage.on('request',onChartRequest);
  const nextChartRoute=url=>url.origin===origin&&url.pathname===nextPath;
  await chartPage.route(nextChartRoute,async route=>{
    const valid=await route.fetch();
    assert.equal(valid.status(),200);
    const payload=await valid.json();
    assert.equal(payload.data.curriculum.id,preflightChart.id);
    await route.fulfill({response:valid,json:{...payload,data:{...payload.data,curriculum:{...payload.data.curriculum,id:chart.id}}}});
  },{times:1});
  await chartSelect.selectOption(preflightChart.id);
  const retryBuilderChart=chartPage.getByRole('button',{name:'دریافت دوبارهٔ جزئیات چارت',exact:true});
  await retryBuilderChart.waitFor({timeout:5000});
  assert.equal(await publish.count(),0,'A foreign success must not render old chart details.');
  assert.equal(await chartSelect.inputValue(),preflightChart.id);
  await chartPage.route(nextChartRoute,route=>route.fulfill({status:503,json:{success:false,error:'Synthetic unavailable chart details'}}),{times:1});
  await retryBuilderChart.click();
  await chartPage.getByRole('alert').filter({hasText:'Synthetic unavailable chart details'}).waitFor();
  assert.equal(await publish.count(),0);
  assert.equal(await chartSelect.inputValue(),preflightChart.id);
  const verifiedChart=chartPage.waitForResponse(r=>new URL(r.url()).pathname===nextPath&&r.ok());
  await retryBuilderChart.click();
  assert.equal((await (await verifiedChart).json()).data.curriculum.id,preflightChart.id);
  await publish.getByText(preflightChart.name,{exact:false}).first().waitFor();
  assert.equal(await chartSelect.inputValue(),preflightChart.id);
  assert.equal(await retryBuilderChart.count(),0);
  assert.deepEqual(transitionRequests,[[nextPath,'GET'],[nextPath,'GET'],[nextPath,'GET']]);
  assert.equal(transitionRequests.some(([path])=>path===wrongPath),false);
  chartPage.off('request',onChartRequest);
  pass('Chart details retry keeps the same selection and never exposes a foreign chart or performs a write');
  stage='late chart course assignment preserves an unrelated draft';
  const createAssignmentDraft=name=>api(chartAdmin.token,'/api/curriculum',200,'POST',{
    ...scope,version:name,name,
  });
  const chartA=await createAssignmentDraft('Synthetic assignment A');
  const chartB=await createAssignmentDraft('Synthetic assignment B');
  await chartPage.reload();
  await chartSelect.locator('option[value="'+chartA.id+'"]').waitFor({state:'attached'});
  const courseForm=chartPage.getByRole('heading',{name:'افزودن درس به چارت',exact:true}).locator('..');
  const coursePicker=courseForm.locator('select').first();
  const semester=courseForm.getByRole('spinbutton',{name:'نیمسال پیشنهادی درس',exact:true});
  const add=courseForm.getByRole('button',{name:'افزودن',exact:true});
  const addAPath='/api/curriculum/'+encodeURIComponent(chartA.id)+'/courses';
  const addARoute=url=>url.origin===origin&&url.pathname===addAPath;
  let continueAdd,receipt;
  const reportSaved=new Promise(resolve=>{receipt=resolve;});
  let adds=0;
  await chartPage.route(addARoute,async route=>{
    assert.equal(route.request().method(),'POST');
    adds++;
    const data=await route.fetch();
    receipt(data);
    await new Promise(resolve=>{continueAdd=resolve;});
    await route.fulfill({response:data});
  });
  await chartSelect.selectOption(chartA.id);
  await coursePicker.selectOption(courseId);
  await add.click();
  const storedA=await reportSaved;
  assert.equal(storedA.status(),200);
  assert.equal((await storedA.json()).data.curriculumId,chartA.id);
  assert.equal(await courseForm.getByRole('button',{name:'در حال افزودن…',exact:true}).isDisabled(),true);
  await chartSelect.selectOption(chartB.id);
  await coursePicker.selectOption(electiveId);
  await semester.fill('6');
  assert.equal(await add.isEnabled(),true,'Saving chart A does not block preparing or adding a course in chart B.');
  const responseA=chartPage.waitForResponse(r=>new URL(r.url()).pathname===addAPath&&r.request().method()==='POST');
  continueAdd();
  assert.equal((await responseA).status(),200);
  await chartPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await chartSelect.inputValue(),chartB.id);
  assert.equal(await coursePicker.inputValue(),electiveId,'A completed assignment must not clear the new chart course.');
  assert.equal(await semester.inputValue(),'6','A completed assignment must not reset the new chart semester.');
  assert.equal(adds,1);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+chartA.id+'/full')).courses.map(x=>x.courseId),[courseId]);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+chartB.id+'/full')).courses,[]);
  await chartPage.unroute(addARoute);
  pass('Late assignment saves only its chart and preserves the next chart draft');
  stage='late chart removal preserves next chart rule editor';
  await api(chartAdmin.token,'/api/curriculum/'+chartB.id+'/courses',200,'POST',{
    courseId,classification:'MAJOR_REQUIRED',suggestedSemester:2,
  });
  const removeAPath=addAPath+'/'+encodeURIComponent(courseId);
  let deliverRemoval, storedRemoval;
  const removalOnServer=new Promise(resolve=>{storedRemoval=resolve;});
  let removals=0;
  await chartPage.route(url=>url.origin===origin&&url.pathname===removeAPath,async route=>{
    assert.equal(route.request().method(),'DELETE');
    removals++;
    const response=await route.fetch();
    storedRemoval(response);
    await new Promise(resolve=>{deliverRemoval=resolve;});
    await route.fulfill({response});
  });
  const chooseCourse=()=>chartPage.getByRole('button',{name:mode==='mobile'
    ? 'تنظیم پیش‌نیاز و هم‌نیاز' : /^تنظیم پیش‌نیاز و هم‌نیاز،/}).first();
  const ruleEditor=chartPage.getByRole('region',{name:'قوانین درس',exact:true});
  await chartSelect.selectOption(chartA.id);
  await chooseCourse().click();
  await ruleEditor.waitFor();
  chartPage.once('dialog',dialog=>dialog.accept());
  await chartPage.getByRole('button',{name:mode==='mobile'?/^حذف درس .* از چارت$/: 'حذف انتساب درس'}).click();
  assert.equal((await removalOnServer).status(),200);
  await chartSelect.selectOption(chartB.id);
  await chooseCourse().click();
  await ruleEditor.waitFor();
  const deletion=chartPage.waitForResponse(r=>new URL(r.url()).pathname===removeAPath&&r.request().method()==='DELETE');
  deliverRemoval();
  assert.equal((await deletion).status(),200);
  await chartPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await chartSelect.inputValue(),chartB.id);
  assert.equal(await ruleEditor.isVisible(),true,'Deletion in chart A must not close the editor in chart B for the same course.');
  assert.equal(removals,1);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+chartA.id+'/full')).courses,[]);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+chartB.id+'/full')).courses.map(x=>x.courseId),[courseId]);
  pass('Late course removal affects only its original chart and preserves the active rule editor');
  stage='delayed chart clone is available without replacing a newer selection';
  const cloneSection=chartPage.getByRole('region',{name:'تکثیر چارت یا ایجاد نسخه جدید',exact:true});
  await cloneSection.getByRole('button',{name:'ساخت پیش‌نویس جدید',exact:true}).click();
  await cloneSection.getByRole('combobox').selectOption(preflightYear.id);
  await cloneSection.getByLabel('نسخه چارت جدید',{exact:true}).fill('qa-late-copy');
  const clonedName='Synthetic delayed chart clone';
  await cloneSection.getByLabel('عنوان مستقل چارت مقصد',{exact:true}).fill(clonedName);
  const clonePath='/api/curriculum/'+encodeURIComponent(chartB.id)+'/clone';
  let releaseClone,recordClone;
  const cloneOnServer=new Promise(resolve=>{recordClone=resolve;});
  let clonePosts=0;
  await chartPage.route(url=>url.origin===origin&&url.pathname===clonePath,async route=>{
    assert.equal(route.request().method(),'POST');
    clonePosts++;
    const response=await route.fetch();
    recordClone(response);
    await new Promise(resolve=>{releaseClone=resolve;});
    await route.fulfill({response});
  });
  chartPage.once('dialog',dialog=>dialog.accept());
  await cloneSection.getByRole('button',{name:'کپی چارت و بازکردن پیش‌نویس جدید',exact:true}).click();
  const cloneReceipt=await cloneOnServer;
  assert.equal(cloneReceipt.status(),201);
  const newChart=(await cloneReceipt.json()).data.curriculum;
  assert.equal(newChart.status,'draft');
  assert.equal(newChart.entryYearId,preflightYear.id);
  await chartSelect.selectOption(chartA.id);
  await publish.getByText(chartA.name,{exact:false}).first().waitFor();
  await coursePicker.selectOption(electiveId);
  await semester.fill('6');
  const cloneReply=chartPage.waitForResponse(r=>new URL(r.url()).pathname===clonePath&&r.request().method()==='POST');
  releaseClone();
  assert.equal((await cloneReply).status(),201);
  await chartSelect.locator('option[value="'+newChart.id+'"]').waitFor({state:'attached'});
  assert.equal(await chartSelect.inputValue(),chartA.id,'Late clone must not replace the chart chosen during the request.');
  assert.equal(await coursePicker.inputValue(),electiveId);
  assert.equal(await semester.inputValue(),'6');
  await chartPage.getByRole('button',{name:'بازکردن پیش‌نویس کپی‌شده',exact:true}).click();
  assert.equal(await chartSelect.inputValue(),newChart.id);
  await publish.getByText(clonedName,{exact:false}).first().waitFor();
  assert.equal(clonePosts,1);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+newChart.id+'/full')).courses.map(x=>x.courseId),[courseId]);
  assert.deepEqual((await api(chartAdmin.token,'/api/curriculum/'+chartA.id+'/full')).courses,[]);
  pass('Delayed cloning keeps the current chart and opens the new draft only on request');
  stage='late chart publication is credited to the chart actually activated';
  const years=await api(chartAdmin.token,'/api/academic/entry-years');
  const publicationYear=await api(chartAdmin.token,'/api/academic/entry-years',200,'POST',{
    year:Math.max(...years.map(year=>year.year))+1,
  });
  const activationName='Synthetic chart to activate';
  const activateChart=await api(chartAdmin.token,'/api/curriculum',200,'POST',{
    ...scope,entryYearId:publicationYear.id,name:activationName,version:'qa-activation',
  });
  await api(chartAdmin.token,'/api/curriculum/'+activateChart.id+'/courses',200,'POST',{
    courseId,classification:'MAJOR_REQUIRED',suggestedSemester:2,
  });
  await chartPage.reload();
  await chartSelect.locator('option[value="'+activateChart.id+'"]').waitFor({state:'attached'});
  await chartSelect.selectOption(activateChart.id);
  const activatePath='/api/curriculum/'+encodeURIComponent(activateChart.id);
  let deliverActivation, confirmStoredActivation;
  const activationOnServer=new Promise(resolve=>{confirmStoredActivation=resolve;});
  let activationWrites=0;
  await chartPage.route(url=>url.origin===origin&&url.pathname===activatePath,async route=>{
    assert.equal(route.request().method(),'PUT');
    activationWrites++;
    const response=await route.fetch();
    confirmStoredActivation(response);
    await new Promise(resolve=>{deliverActivation=resolve;});
    await route.fulfill({response});
  });
  chartPage.once('dialog',dialog=>dialog.accept());
  await publish.getByRole('button',{name:'فعال‌کردن چارت پس از بررسی',exact:true}).click();
  const activeReceipt=await activationOnServer;
  assert.equal(activeReceipt.status(),200);
  assert.equal((await activeReceipt.json()).data.status,'active');
  await chartSelect.selectOption(chartA.id);
  await publish.getByText(chartA.name,{exact:false}).first().waitFor();
  await coursePicker.selectOption(electiveId);
  await semester.fill('6');
  const activationReply=chartPage.waitForResponse(r=>new URL(r.url()).pathname===activatePath&&r.request().method()==='PUT');
  deliverActivation();
  assert.equal((await activationReply).status(),200);
  await chartSelect.locator('option[value="'+activateChart.id+'"]').filter({hasText:'فعال (qa-activation)'}).waitFor({state:'attached'});
  assert.equal(await publish.getByRole('status').filter({hasText:'چارت با موفقیت فعال شد.'}).count(),0,
    'An activation confirmation must not appear inside a different chart.');
  await chartPage.getByRole('status').filter({hasText:activationName}).filter({hasText:'فعال شد'}).waitFor();
  assert.equal(await chartSelect.inputValue(),chartA.id);
  assert.equal(await coursePicker.inputValue(),electiveId);
  assert.equal(await semester.inputValue(),'6');
  assert.equal(activationWrites,1);
  assert.equal((await api(chartAdmin.token,'/api/curriculum/'+activateChart.id+'/full')).curriculum.status,'active');
  assert.equal((await api(chartAdmin.token,'/api/curriculum/'+chartA.id+'/full')).curriculum.status,'draft');
  pass('Late publication identifies the chart actually activated and preserves the current draft');

  stage='draft rule deletion asks about the exact chart and scope';
  const ruleBase='/api/curriculum/rules';
  const chartBFull='/api/curriculum/'+encodeURIComponent(chartB.id)+'/full';
  const addBCourse=(extra)=>api(chartAdmin.token,'/api/curriculum/'+chartB.id+'/courses',200,'POST',extra);
  await addBCourse({courseId:plannerCourseId,classification:'MAJOR_REQUIRED',suggestedSemester:3});
  await addBCourse({courseId:requiredId,classification:'TRACK_REQUIRED',trackId,suggestedSemester:4});
  const sharedRule=await api(chartAdmin.token,ruleBase,200,'POST',{
    curriculumId:chartB.id,targetCourseId:courseId,relationshipType:'PREREQUISITE',
    expression:{type:'COURSE',courseId:plannerCourseId},
  });
  const scopedRule=await api(chartAdmin.token,ruleBase,200,'POST',{
    curriculumId:chartB.id,targetCourseId:courseId,relationshipType:'COREQUISITE',trackId,
    expression:{type:'COURSE',courseId:requiredId},
  });
  stage='chart-only managers can read rules without edit controls';
  const chartOnly=await login(chartOnlyFixture,'/admin?tab=curricula');
  const chartOnlyPage=chartOnly.page;
  await chartOnlyPage.goto(origin+'/admin?tab=curricula');
  await chartOnlyPage.locator('#chart-selection').selectOption(chartB.id);
  await chartOnlyPage.getByRole('heading',{name:'افزودن درس به چارت',exact:true}).waitFor();
  await chartOnlyPage.getByRole('button',{name:mode==='mobile'
    ? 'نمایش پیش‌نیاز و هم‌نیاز' : /^نمایش پیش‌نیاز و هم‌نیاز،/}).first().click({timeout:5000});
  const readOnlyRules=chartOnlyPage.getByRole('region',{name:'قوانین درس',exact:true});
  await readOnlyRules.getByText('برای ویرایش پیش‌نیازها و هم‌نیازها دسترسی جداگانه لازم است.',{exact:true}).waitFor();
  await readOnlyRules.getByText(plannerCourseName,{exact:true}).waitFor();
  await readOnlyRules.getByText('فقط گرایش: Synthetic survey track',{exact:true}).waitFor();
  assert.equal(await readOnlyRules.getByRole('button',{name:/حذف|ثبت قانون/}).count(),0);
  assert.equal(await readOnlyRules.getByRole('heading',{name:'افزودن قانون جدید'}).count(),0);
  await chartOnlyPage.context().close();
  pass('Chart-only managers can read both rule scopes and keep course assignment controls');

  stage='draft rule deletion asks about the exact chart and scope';
  await chartSelect.selectOption(chartB.id);
  await chooseCourse().click();
  const deleteShared=ruleEditor.getByRole('button',{name:/حذف .*مشترک برای همهٔ گرایش‌ها/});
  const keepScoped=ruleEditor.getByRole('button',{name:/حذف .*فقط گرایش: Synthetic survey track/});
  const ruleDeletes=[];
  const onRuleDelete=request=>{
    if(request.method()==='DELETE'&&new URL(request.url()).pathname.startsWith(ruleBase+'/'))
      ruleDeletes.push(new URL(request.url()).pathname);
  };
  chartPage.on('request',onRuleDelete);
  const dialogCheck=async accept=>{
    const opens=chartPage.waitForEvent('dialog',{timeout:3500});
    const clicked=deleteShared.click();
    const dialog=await opens;
    const message=dialog.message();
    await (accept?dialog.accept():dialog.dismiss());
    await clicked;
    assert.equal(dialog.type(),'confirm');
    assert(message.includes(chartB.name));
    assert(message.includes(plannerCourseName));
    assert(message.includes('مشترک برای همهٔ گرایش‌ها'));
  };
  await dialogCheck(false);
  assert.deepEqual(ruleDeletes,[]);
  let storedRules=await api(chartAdmin.token,chartBFull);
  assert(storedRules.prerequisites.some(rule=>rule.id===sharedRule.id));
  assert(storedRules.corequisites.some(rule=>rule.id===scopedRule.id));
  const finishedDelete=chartPage.waitForResponse(r=>new URL(r.url()).pathname===ruleBase+'/'+sharedRule.id&&r.request().method()==='DELETE');
  await dialogCheck(true);
  assert.equal((await finishedDelete).status(),200);
  await deleteShared.waitFor({state:'hidden'});
  await keepScoped.waitFor();
  assert.equal(await deleteShared.count(),0);
  assert.deepEqual(ruleDeletes,[ruleBase+'/'+sharedRule.id]);
  storedRules=await api(chartAdmin.token,chartBFull);
  assert(!storedRules.prerequisites.some(rule=>rule.id===sharedRule.id));
  assert(storedRules.corequisites.some(rule=>rule.id===scopedRule.id));
  chartPage.off('request',onRuleDelete);
  pass('Cancel leaves all draft rules intact; confirmation deletes only the named chart and scope');

  stage='workspace readers see active charts without lifecycle actions';
  const reader=await login(chartReaderFixture,'/admin?tab=curricula');
  await reader.page.goto(origin+'/admin?tab=curricula');
  const readerSelect=reader.page.locator('#chart-selection');
  await readerSelect.selectOption(activateChart.id);
  const readerStatus=reader.page.getByRole('region',{name:'وضعیت انتشار چارت',exact:true});
  await readerStatus.getByText(activateChart.name,{exact:false}).first().waitFor();
  assert.equal(await readerSelect.locator('option[value="'+chartB.id+'"]').count(),0);
  assert.equal(await reader.page.getByRole('button',{name:'چارت جدید',exact:true}).count(),0);
  assert.equal(await reader.page.getByRole('region',{name:'تکثیر چارت یا ایجاد نسخه جدید',exact:true}).count(),0);
  assert.equal(await reader.page.getByRole('region',{name:'مدیریت نسخه چارت',exact:true}).count(),0);
  await reader.page.getByText('برای ساخت یا تغییر چارت دسترسی جداگانه لازم است.',{exact:false}).waitFor();
  await reader.page.getByRole('button',{name:mode==='mobile'
    ? 'نمایش پیش‌نیاز و هم‌نیاز' : /^نمایش پیش‌نیاز و هم‌نیاز،/}).first().click();
  await reader.page.getByRole('region',{name:'قوانین درس',exact:true}).waitFor();
  assert.equal(await readerStatus.getByRole('button',{name:/فعال‌کردن|جایگزینی/}).count(),0);
  assert.equal(await chartPage.getByRole('button',{name:'چارت جدید',exact:true}).count(),1);
  assert.equal(await chartPage.getByRole('region',{name:'تکثیر چارت یا ایجاد نسخه جدید',exact:true}).count(),1);
  pass('Workspace readers can inspect active charts without exposing draft or lifecycle controls');

  {
    stage='ambiguous draft creation preserves the form and recovers by reading';
    await chartPage.getByRole('button',{name:'چارت جدید',exact:true}).click();
    const createForm=chartPage.locator('form').filter({has:chartPage.getByRole('button',{name:'ساخت پیش‌نویس برای این رشته و ورودی',exact:true})});
    const scopes=createForm.locator('fieldset').first().getByRole('combobox');
    for(const [index,value] of [chart.universityId,chart.campusId,chart.degreeLevelId,chart.majorId,chart.entryYearId].entries())
      await scopes.nth(index).selectOption(value);
    const title=createForm.getByPlaceholder('مثلاً کارشناسی مهندسی برق ـ ورودی ۱۴۰۳',{exact:true});
    const version=createForm.getByPlaceholder('مثلاً 1403-v1',{exact:true});
    const notes=createForm.getByPlaceholder('شماره مصوبه و توضیح تغییر نسخه',{exact:true});
    await title.fill('Synthetic exact draft receipt');
    await version.fill('qa-exact-draft-receipt');
    await notes.fill('Synthetic receipt recovery note');
    const saveDraft=createForm.getByRole('button',{name:'ساخت پیش‌نویس برای این رشته و ورودی',exact:true});
    const listPath='/api/curriculum';
    const creationRoute=url=>url.origin===origin&&url.pathname===listPath;
    let storedDraftId,creationWrites=0,verificationReads=0;
    await chartPage.route(creationRoute,async route=>{
      if(route.request().method()==='GET'){
        verificationReads++;
        if(verificationReads===1)return route.fulfill({status:200,json:{success:true,data:{}}});
        return route.continue();
      }
      assert.equal(route.request().method(),'POST');
      creationWrites++;
      const response=await route.fetch();
      assert.equal(response.status(),200);
      const payload=await response.json();
      storedDraftId=payload.data.id;
      await route.fulfill({response,json:{...payload,data:{...payload.data,id:chart.id,status:'active'}}});
    });
    const selectedBefore=await chartSelect.inputValue();
    await saveDraft.click();
    const recover=createForm.getByRole('button',{name:'بررسی فهرست چارت‌ها',exact:true});
    await recover.waitFor({timeout:5000});
    assert.equal(await title.inputValue(),'Synthetic exact draft receipt');
    assert.equal(await version.inputValue(),'qa-exact-draft-receipt');
    assert.equal(await notes.inputValue(),'Synthetic receipt recovery note');
    assert.equal(await chartSelect.inputValue(),selectedBefore);
    assert.equal(await saveDraft.isDisabled(),true);
    assert.equal(creationWrites,1);
    assert.equal(verificationReads,0);
    await recover.click();
    await createForm.getByText('فهرست معتبر دریافت نشد؛ فرم بدون تغییر مانده است.',{exact:true}).waitFor();
    assert.equal(await title.inputValue(),'Synthetic exact draft receipt');
    assert.equal(await chartSelect.inputValue(),selectedBefore);
    assert.equal(creationWrites,1);
    assert.equal(verificationReads,1);
    await recover.click();
    await chartPage.getByRole('region',{name:'وضعیت انتشار چارت',exact:true})
      .getByText('Synthetic exact draft receipt',{exact:false}).first().waitFor();
    assert.equal(await chartSelect.inputValue(),storedDraftId);
    assert.equal(creationWrites,1);
    assert(verificationReads>=2);
    assert.equal((await api(chartAdmin.token,listPath+'/'+storedDraftId+'/full')).curriculum.status,'draft');
    await chartPage.unroute(creationRoute);
    pass('An incorrect creation receipt preserves all inputs until a read confirms the exact draft; it never replays creation');
  }

  {
    stage='a mismatched clone receipt cannot switch charts or cause a second copy';
    await chartSelect.selectOption(chartB.id);
    await publish.getByText(chartB.name,{exact:false}).first().waitFor();
    const cloneSection=chartPage.getByRole('region',{name:'تکثیر چارت یا ایجاد نسخه جدید',exact:true});
    await cloneSection.getByRole('button',{name:'ساخت پیش‌نویس جدید',exact:true}).click();
    await cloneSection.getByRole('combobox').selectOption(preflightYear.id);
    const title=cloneSection.getByLabel('عنوان مستقل چارت مقصد',{exact:true});
    const version=cloneSection.getByLabel('نسخه چارت جدید',{exact:true});
    await title.fill('Synthetic exact destination copy');
    await version.fill('qa-exact-copy-receipt');
    await cloneSection.getByRole('checkbox').uncheck();
    let destinationId,copyWrites=0,listReads=0;
    const cloneRoute=url=>url.origin===origin&&url.pathname===clonePath;
    const listRoute=url=>url.origin===origin&&url.pathname==='/api/curriculum';
    await chartPage.route(cloneRoute,async route=>{
      copyWrites++;
      const response=await route.fetch();
      assert.equal(response.status(),201);
      const payload=await response.json();
      destinationId=payload.data.curriculum.id;
      await route.fulfill({response,json:{...payload,data:{...payload.data,curriculum:activateChart}}});
    });
    await chartPage.route(listRoute,async route=>{assert.equal(route.request().method(),'GET');listReads++;await route.continue();});
    chartPage.once('dialog',dialog=>dialog.accept());
    const copy=cloneSection.getByRole('button',{name:'کپی چارت و بازکردن پیش‌نویس جدید',exact:true});
    await copy.click();
    const lookup=cloneSection.getByRole('button',{name:'بررسی پیش‌نویس مقصد',exact:true});
    await lookup.waitFor({timeout:5000});
    assert.equal(await title.inputValue(),'Synthetic exact destination copy');
    assert.equal(await version.inputValue(),'qa-exact-copy-receipt');
    assert.equal(await chartSelect.inputValue(),chartB.id);
    assert.equal(await copy.isDisabled(),true);
    assert.equal(listReads,0);
    await lookup.click();
    const open=chartPage.getByRole('button',{name:'بازکردن پیش‌نویس مطابق',exact:true});
    await open.waitFor();
    assert.equal(await chartSelect.inputValue(),chartB.id);
    assert.equal(copyWrites,1);
    assert.equal(listReads,1);
    await open.click();
    await publish.getByText('Synthetic exact destination copy',{exact:false}).first().waitFor();
    assert.equal(await chartSelect.inputValue(),destinationId);
    const stored=await api(chartAdmin.token,'/api/curriculum/'+destinationId+'/full');
    assert.equal(stored.curriculum.status,'draft');
    assert.equal(stored.curriculum.entryYearId,preflightYear.id);
    assert.equal(stored.corequisites.length+stored.prerequisites.length,0);
    assert.equal(copyWrites,1);
    await chartPage.unroute(cloneRoute);
    await chartPage.unroute(listRoute);
    pass('An incorrect clone receipt preserves the source and offers the exact destination draft without replaying the copy');
  }

  {
    stage='a failed curriculum list retries without inventing an empty result or replaying writes';
    const listRoute=url=>url.origin===origin&&url.pathname==='/api/curriculum';
    let listReads=0,listWrites=0;
    await chartPage.route(listRoute,async route=>{
      if(route.request().method()!=='GET'){listWrites++;return route.abort();}
      listReads++;
      if(listReads===1)return route.fulfill({status:503,json:{success:false,error:'Synthetic chart list unavailable'}});
      if(listReads===2)return route.fulfill({status:200,json:{success:true,data:{notAChartList:true}}});
      return route.continue();
    });
    await chartPage.goto(origin+'/admin?tab=curricula');
    const chartFilter=chartPage.locator('#chart-filter');
    const reloadCharts=chartPage.getByRole('button',{name:'دریافت دوبارهٔ فهرست چارت‌ها',exact:true});
    await reloadCharts.waitFor({timeout:5000});
    assert.equal(await chartPage.getByText('نتیجه‌ای برای جستجوی فعلی نبود؛ عبارت را تغییر بده.',{exact:true}).count(),0);
    await chartFilter.fill(chartB.name);
    await reloadCharts.click();
    await chartPage.getByText('پاسخ فهرست چارت‌ها کامل یا معتبر نیست.',{exact:true}).waitFor();
    assert.equal(await chartFilter.inputValue(),chartB.name);
    assert.equal(await chartPage.locator('#chart-selection').locator('option[value="'+chartB.id+'"]').count(),0);
    await reloadCharts.click();
    await chartPage.locator('#chart-selection').selectOption(chartB.id);
    await chartPage.getByRole('region',{name:'وضعیت انتشار چارت',exact:true})
      .getByText(chartB.name,{exact:false}).first().waitFor();
    assert.equal(await chartFilter.inputValue(),chartB.name);
    assert.equal(listReads,3);
    assert.equal(listWrites,0);
    await chartPage.unroute(listRoute);
    pass('Failed and malformed curriculum lists offer read-only retry while preserving the manager search and exact chart selection');
  }

  assert.equal(report.pageErrorCount,0);
  report.success=true;
  console.log('PASS: '+report.checks.length+' isolated multi-user demand browser checks.');
}catch(error){
  // Emit only the assertion class and short message from synthetic QA data.
  report.failedStage=stage;
  report.failure=error instanceof Error?{name:error.name,message:error.message.slice(0,240)}:{name:'UnknownError'};
  console.error('Demand browser check failed at: '+stage+' ('+report.failure.name+')');process.exitCode=1;
}finally{
  for(const context of contexts)await context.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  await stop().catch(()=>{process.exitCode=1;});
  await rm(temporary,{recursive:true,force:true});
  await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
}
