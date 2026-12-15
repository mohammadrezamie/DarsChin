import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';

const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set BROWSER_QA_ROOT to isolated browser tooling.');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const jwt=createRequire(import.meta.url)('jsonwebtoken');
const mode=process.env.BROWSER_VIEWPORT||'desktop';
assert(['desktop','mobile'].includes(mode),'Unsupported viewport');
const mobile=mode==='mobile';
const phaseOne=process.env.BROWSER_VAHEDCHI_PHASE_ONE==='true';
const adminHeading=phaseOne?'مرکز مدیریت واحدچی':'مرکز مدیریت درس‌چین';
const temporary=await mkdtemp(path.join(tmpdir(),'darschin-auth-browser-'));
const dataDir=path.join(temporary,'data');
const output=path.resolve('browser-auth-artifacts');
await mkdir(output,{recursive:true});
const report={viewport:mode,checks:[],pageErrorCount:0,blockedExternalRequestCount:0,success:false};
const rootMobile='09999999999';
const password=randomBytes(32).toString('hex');
const env={...process.env,NODE_ENV:'production',HOST:'127.0.0.1',
  DARSCHYN_DATA_DIR:dataDir,DARSCHYN_REQUIRE_EXISTING_DB:'false',DARSCHYN_ACCESS_MODE:'multiuser',
  DARSCHYN_REGISTRATION_OTP_REQUIRED:'false',SMS_PROVIDER:'log',TURNSTILE_ENABLED:'false',
  JWT_SECRET:randomBytes(32).toString('hex'),ROOT_OWNER_MOBILE:rootMobile,
  ROOT_OWNER_PASSWORD:password,ROOT_OWNER_RECOVERY_KEY:randomBytes(32).toString('hex')};
delete env.NIAZPARDAZ_API_KEY;
delete env.MOCK_OTP_CODE;
let server,browser,context,page,stage='startup';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function pass(label){report.checks.push(label);console.log('PASS: '+label);}
async function freePort(){
  const listener=createServer();
  await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  return port;
}
const fixture=async()=>JSON.parse(await readFile(path.join(dataDir,'darschyn-db.json'),'utf8'));
// Test-only expiry signed with the randomly generated disposable server key.
// Never log or persist the raw token outside the isolated browser storage.
const expiredAccessFor=user=>jwt.sign({id:user.id,sv:user.sessionVersion??0,mobile:user.mobile,name:user.name,roles:user.roles,permissions:user.permissions||[]},env.JWT_SECRET,{expiresIn:-1});
try{
  const port=await freePort(),origin='http://127.0.0.1:'+port;
  server=spawn(process.execPath,['dist/server.cjs'],{env:{...env,PORT:String(port)},stdio:'ignore'});
  let ready=false;
  for(let i=0;i<80;i++){
    if(server.exitCode!==null)throw Error('Isolated server stopped.');
    try{const response=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000)});if(response.ok){ready=true;break;}}catch{}
    await delay(150);
  }
  assert(ready,'Isolated server unavailable');
  browser=await chromium.launch({headless:true});
  context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==origin){report.blockedExternalRequestCount++;return route.abort();}
    return route.continue();
  });
  page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror',()=>{report.pageErrorCount++;});
  const tokenPresent=()=>page.evaluate(()=>!!localStorage.getItem('darschyn_auth_token'));
  const checkNoToken=async()=>{if(await tokenPresent())throw Error('Unexpected browser session.');};
  const image=()=>page.getByRole('img',{name:/تصویر کد امنیتی/});
  const answer=()=>page.getByPlaceholder('کد امنیتی',{exact:true});
  const submit=()=>page.locator('form').getByRole('button',{name:'ورود',exact:true});
  async function challengeFrom(response,action){
    assert.equal(response.status(),200);
    const payload=await response.json();
    if(typeof payload.data?.id!=='string'||typeof payload.data?.svg!=='string'||
      'answer' in payload.data||'value' in payload.data)throw Error('Unsafe challenge response');
    const entry=(await fixture()).captchaChallenges.find(row=>row.id===payload.data.id&&row.action===action);
    // Only the disposable test fixture is read. No challenge values are logged,
    // uploaded, retrieved from live systems or exposed via a debug endpoint.
    if(!entry||typeof entry.value!=='string')throw Error('Disposable challenge missing');
    await image().waitFor({state:'visible'});
    await page.waitForFunction(()=>Array.from(document.images).some(img=>img.alt.startsWith('تصویر کد امنیتی')&&img.complete&&img.naturalWidth>0));
    return {id:entry.id,value:entry.value};
  }
  const nextCaptcha=(action)=>page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/otp/captcha/generate'&&
    new URL(r.url()).searchParams.get('action')===action);
  const postResponse=(endpoint)=>page.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.request().method()==='POST');
  stage='anonymous admin protection';
  await page.goto(origin+'/admin');
  await page.waitForURL(origin+'/login');
  await checkNoToken();
  pass('Anonymous admin route requires login');
  if(phaseOne){
    stage='operational branded landing and real route boundary';
    await page.goto(origin+'/');
    await page.locator('[data-product-design=vahedchi]').waitFor();
    assert.equal(await page.locator('[data-planner-presentation=workflow]').count(),1);
    assert.equal(await page.locator('[data-landing-sample-choice], [data-vachi-product-portrait]').count(),0);
    assert.equal(await page.locator('a[href^="/demo"]').count(),0);
    assert.match(await page.title(),/واحدچی/);
    const manifest=await (await fetch(origin+'/manifest.webmanifest')).json();
    assert.equal(manifest.id,'/');assert.equal(manifest.short_name,'واحدچی');
    assert.equal(manifest.icons[0].src,'/vahedchi-icon.svg');
    await page.goto(origin+'/demo/student');await page.waitForURL(origin+'/');
    assert.equal(await page.locator('[data-product-workspace=student]').count(),0);
    await page.goto(origin+'/login');await page.locator('[data-product-auth]').waitFor();
    pass('Operational phase-one brand, installed identity, no synthetic routes or records');
  }
  stage='local field validation and accessible feedback';
  const mobileField=page.locator('#login-mobile');
  await mobileField.fill('123');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  await page.locator('#auth-form-error').waitFor();
  assert.equal(await mobileField.getAttribute('aria-invalid'),'true');
  assert.equal(await mobileField.getAttribute('aria-describedby'),'auth-form-error');
  await page.waitForFunction(()=>document.activeElement?.id==='login-mobile');
  await mobileField.fill('');
  assert.equal(await mobileField.getAttribute('aria-invalid'),null);
  await checkNoToken();
  pass('Local invalid input focuses and describes the affected field; editing clears feedback');
  stage='render real login challenge';
  await page.getByPlaceholder('09123456789',{exact:true}).fill(rootMobile.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]));
  assert.equal(await page.getByPlaceholder('09123456789',{exact:true}).inputValue(),rootMobile);
  let upcoming=nextCaptcha('login');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  let captcha=await challengeFrom(await upcoming,'login');
  pass('Real local SVG challenge renders without public answer');
  stage='password visibility and account correction';
  const pwd=page.locator('#login-password');
  await pwd.fill('123');
  await submit().click();
  await page.locator('#auth-form-error').waitFor();
  assert.equal(await pwd.getAttribute('aria-invalid'),'true');
  await page.waitForFunction(()=>document.activeElement?.id==='login-password');
  await pwd.fill('synthetic-unsent');
  assert.equal(await pwd.getAttribute('aria-invalid'),null);
  await page.getByRole('button',{name:'نمایش رمز عبور',exact:true}).click();
  assert.equal(await pwd.getAttribute('type'),'text');
  await page.getByRole('button',{name:'پنهان کردن رمز عبور',exact:true}).click();
  assert.equal(await pwd.getAttribute('type'),'password');
  await page.getByRole('button',{name:'تغییر شماره',exact:true}).click();
  assert.equal(await page.locator('#login-mobile').inputValue(),rootMobile);
  upcoming=nextCaptcha('login');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  captcha=await challengeFrom(await upcoming,'login');
  assert.equal(await pwd.inputValue(),'');
  assert.equal(await pwd.getAttribute('type'),'password');
  assert.equal(await answer().inputValue(),'');
  pass('Normalized mobile, reversible password visibility and account correction clear unsent credentials');
  stage='challenge refresh';
  const previousId=captcha.id;
  await answer().fill('invalid');
  upcoming=nextCaptcha('login');
  await page.getByRole('button',{name:'تصویر جدید',exact:true}).click();
  captcha=await challengeFrom(await upcoming,'login');
  if(captcha.id===previousId)throw Error('Challenge did not rotate');
  await page.waitForFunction(()=>document.querySelector('input[placeholder="کد امنیتی"]')?.value==='');
  pass('Refresh rotates CAPTCHA and clears input');
  stage='missing challenge rejection';
  await page.locator('input[type="password"]').fill(password);
  upcoming=nextCaptcha('login');
  let posted=postResponse('/api/auth/login');
  await submit().click();
  assert.equal((await posted).status(),403);
  captcha=await challengeFrom(await upcoming,'login');
  await checkNoToken();
  pass('Missing CAPTCHA is rejected by backend');
  stage='incorrect challenge rejection';
  const wrong=captcha.value==='invalid'?'different':'invalid';
  await answer().fill(wrong);
  upcoming=nextCaptcha('login');posted=postResponse('/api/auth/login');
  await submit().click();
  assert.equal((await posted).status(),403);
  captcha=await challengeFrom(await upcoming,'login');
  await checkNoToken();
  pass('Incorrect CAPTCHA is rejected and refreshed');
  stage='incorrect password rejection';
  await page.locator('input[type="password"]').fill('synthetic-wrong-password');
  await answer().fill(captcha.value);
  const used=captcha.id;
  upcoming=nextCaptcha('login');posted=postResponse('/api/auth/login');
  let releaseLogin,observeLogin,loginRequests=0;
  const heldLogin=new Promise(resolve=>{releaseLogin=resolve;});
  const observedLogin=new Promise(resolve=>{observeLogin=resolve;});
  let observationTimer;
  const observationTimeout=new Promise((_,reject)=>{observationTimer=setTimeout(()=>reject(Error('Pending login request was not observed')),10000);});
  const delayLogin=async route=>{loginRequests++;observeLogin();await heldLogin;await route.continue();};
  await page.route('**/api/auth/login',delayLogin);
  try{
    await submit().click();await Promise.race([observedLogin,observationTimeout]);
    await page.waitForFunction(()=>document.querySelector('#login-password')?.disabled===true);
    assert(await page.getByRole('button',{name:'تغییر شماره',exact:true}).isDisabled());
    await page.locator('form').evaluate(form=>{
      form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    });
  }finally{clearTimeout(observationTimer);releaseLogin();}
  assert.equal((await posted).status(),401);
  await page.unroute('**/api/auth/login',delayLogin);
  assert.equal(loginRequests,1);
  pass('Pending login rejects duplicate submit events and blocks account correction');
  captcha=await challengeFrom(await upcoming,'login');
  if(captcha.id===used)throw Error('Consumed challenge reused');
  await checkNoToken();
  pass('Wrong password consumes challenge and does not create session');
  stage='valid root login';
  await page.locator('input[type="password"]').fill(password);
  await answer().fill(captcha.value);
  posted=postResponse('/api/auth/login');
  await submit().click();
  assert.equal((await posted).status(),200);
  await page.waitForURL(origin+'/admin');
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  assert.equal(await tokenPresent(),true);
  pass('Valid CAPTCHA and password open protected administrator workspace');
  stage='session refresh';
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  assert.equal(await tokenPresent(),true);
  pass('Authenticated workspace survives reload');
  stage='persistent cookie and browser reopen';
  const refreshCookie=(await context.cookies()).find(c=>c.name==='vahedchi_refresh');
  assert(refreshCookie&&refreshCookie.httpOnly&&refreshCookie.secure&&refreshCookie.sameSite==='Strict');
  assert(refreshCookie.expires>Date.now()/1000+86400);
  assert((await fixture()).refreshSessions.some(s=>s.expiresAt>Date.now()));
  // Restore only the disposable browser context in memory. Never save its
  // storage state, cookies or token values as a QA artifact.
  const browserState=await context.storageState();
  await context.close();
  context=await browser.newContext({storageState:browserState,viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==origin){report.blockedExternalRequestCount++;return route.abort();}
    return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(20000);
  page.on('pageerror',()=>{report.pageErrorCount++;});
  await page.goto(origin+'/admin');
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  assert.equal(await tokenPresent(),true);
  pass('Reopened browser context retains verified session and secure persistent cookie');
  stage='transient identity probe failure';
  await page.route('**/api/auth/me',route=>route.abort());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('ارتباط برای بررسی نشست برقرار نشد.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await tokenPresent(),true);
  assert.equal(await page.getByRole('heading',{name:adminHeading}).count(),0);
  await page.unroute('**/api/auth/me');
  const reconnected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/me'&&r.status()===200);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await reconnected;
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  pass('Transient session-check failure retains browser session and recovers on reconnect');
  stage='real expired access and temporarily unavailable renewal';
  const rootBeforeRenew=(await fixture()).users.find(user=>user.id==='usr-super');
  assert(rootBeforeRenew);
  const expired=expiredAccessFor(rootBeforeRenew);
  const beforeRenew=(await fixture()).refreshSessions.map(s=>s.digest);
  await page.evaluate(token=>localStorage.setItem('darschyn_auth_token',token),expired);
  await page.route('**/api/auth/refresh',route=>route.abort(),{times:1});
  const expiredRejected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/me'&&r.status()===401);
  await page.reload({waitUntil:'domcontentloaded'});
  await expiredRejected;
  await page.getByText('ارتباط برای بررسی نشست برقرار نشد.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await page.evaluate(token=>localStorage.getItem('darschyn_auth_token')===token,expired),true);
  assert.equal(await page.getByRole('heading',{name:adminHeading}).count(),0);
  assert.deepEqual((await fixture()).refreshSessions.map(s=>s.digest),beforeRenew);
  pass('Actual expired bearer and interrupted renewal retain local identity without displaying protected data');
  stage='recover expired access through actual rotating refresh endpoint';
  const renewed=postResponse('/api/auth/refresh');
  await page.getByRole('button',{name:'تلاش مجدد',exact:true}).click();
  const renewedResponse=await renewed;
  assert.equal(renewedResponse.status(),200);
  assert.equal((await renewedResponse.json()).data.user.id,rootBeforeRenew.id);
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  assert((await fixture()).refreshSessions.some(s=>!beforeRenew.includes(s.digest)));
  assert.equal(await page.evaluate(token=>localStorage.getItem('darschyn_auth_token')!==token,expired),true);
  pass('Retry renews a genuinely expired access token through the real refresh endpoint');
  stage='draft chart rule respects common and track assignments';
  const adminToken=await page.evaluate(()=>localStorage.getItem('darschyn_auth_token'));
  const api=async(endpoint,body)=>{
    const res=await fetch(origin+endpoint,{method:body?'POST':'GET',signal:AbortSignal.timeout(6000),
      headers:{Authorization:'Bearer '+adminToken,'Content-Type':'application/json'},
      ...(body?{body:JSON.stringify(body)}:{})});
    const result=await res.json();
    assert.equal(result.success,true,endpoint+': '+(result.error||res.status));
    return result.data;
  };
  const data=await fixture();
  const baseChart=data.curricula.find(chart=>chart.status==='active');
  assert(baseChart);
  const [common,sharedTarget,trackTarget,otherSource]=data.courses.filter(course=>course.active).slice(0,4);
  const {universityId,campusId,degreeLevelId,majorId,entryYearId}=baseChart;
  const chart=await api('/api/curriculum',{universityId,campusId,degreeLevelId,majorId,entryYearId,
    name:'Synthetic scoped rule chart',version:'auth-scope-qa'});
  const trackA=await api('/api/academic/tracks',{majorId,name:'Synthetic first track',code:'AUTH-QA-A'});
  const trackB=await api('/api/academic/tracks',{majorId,name:'Synthetic second track',code:'AUTH-QA-B'});
  for(const [course,track] of [[common,null],[sharedTarget,null],[trackTarget,trackA],[otherSource,trackB]]){
    await api('/api/curriculum/'+chart.id+'/courses',{courseId:course.id,trackId:track?.id,
      classification:track?'TRACK_REQUIRED':'MAJOR_REQUIRED'});
  }
  stage='select synthetic curriculum and track-only target';
  await page.goto(origin+'/admin?tab=curricula');
  await page.locator('select').filter({has:page.locator('option[value="'+chart.id+'"]')}).selectOption(chart.id);
  const openRules=async course=>{
    if(mobile){
      const card=page.getByRole('article').filter({has:page.getByText(course.name,{exact:true})});
      await card.getByRole('button',{name:'تنظیم پیش‌نیاز و هم‌نیاز',exact:true}).click();
    }else{
      await page.getByRole('row').filter({has:page.getByText(course.name,{exact:true})})
        .getByRole('button',{name:/^تنظیم پیش‌نیاز و هم‌نیاز،/}).press('Enter');
    }
  };
  await openRules(trackTarget);
  const scopes=page.getByRole('combobox',{name:'دامنهٔ قانون',exact:true});
  stage='track-only rule offers its own scope';
  await scopes.waitFor({timeout:5000});
  assert.equal(await scopes.inputValue(),trackA.id);
  const options=box=>box.locator('option').evaluateAll(nodes=>nodes.map(node=>node.value));
  assert.deepEqual(await options(scopes),[trackA.id],'Track-only target must not offer a common or unrelated rule');
  const sources=page.getByRole('combobox',{name:'درس مرتبط',exact:true});
  assert((await options(sources)).includes(common.id));
  assert(!(await options(sources)).includes(otherSource.id));
  const saveRule=page.getByRole('button',{name:'ثبت قانون',exact:true});
  await sources.selectOption(common.id);
  const ruleWritten=postResponse('/api/curriculum/rules');
  await saveRule.click();
  const ruleResponse=await ruleWritten;
  assert.equal(ruleResponse.status(),200);
  assert.equal((await ruleResponse.json()).data.trackId,trackA.id);
  const ruleRegion=page.getByRole('region',{name:'قوانین درس',exact:true});
  await ruleRegion.getByText('فقط گرایش: '+trackA.name,{exact:true}).waitFor();
  stage='switch to shared target and clear stale track source';
  await openRules(sharedTarget);
  assert.equal(await scopes.inputValue(),'');
  assert(!(await options(sources)).includes(otherSource.id));
  await scopes.selectOption(trackB.id);
  await sources.selectOption(otherSource.id);
  await scopes.selectOption('');
  assert.equal(await sources.inputValue(),'');
  assert(await saveRule.isDisabled());
  await sources.selectOption(common.id);
  const commonWritten=postResponse('/api/curriculum/rules');
  await saveRule.click();
  const commonResponse=await commonWritten;
  assert.equal(commonResponse.status(),200);
  assert.equal((await commonResponse.json()).data.trackId,null);
  await ruleRegion.locator('span').filter({hasText:/^مشترک برای همهٔ گرایش‌ها$/}).waitFor();
  await scopes.selectOption(trackB.id);
  await sources.selectOption(otherSource.id);
  await page.getByRole('combobox',{name:'نوع رابطه',exact:true}).selectOption('COREQUISITE');
  const coreqWritten=postResponse('/api/curriculum/rules');
  await saveRule.click();
  const coreqResponse=await coreqWritten;
  assert.equal(coreqResponse.status(),200);
  assert.equal((await coreqResponse.json()).data.trackId,trackB.id);
  const details=await api('/api/curriculum/'+chart.id+'/full');
  assert.deepEqual(details.prerequisites.map(r=>[r.targetCourseId,r.trackId,r.expression.courseId]),
    [[trackTarget.id,trackA.id,common.id],[sharedTarget.id,null,common.id]]);
  assert.deepEqual(details.corequisites.map(r=>[r.targetCourseId,r.trackId,r.expression.courseId]),
    [[sharedTarget.id,trackB.id,otherSource.id]]);
  stage='persisted rule shows its track after reload';
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('select').filter({has:page.locator('option[value="'+chart.id+'"]')}).selectOption(chart.id);
  await openRules(sharedTarget);
  await page.getByRole('region',{name:'قوانین درس',exact:true})
    .getByText('فقط گرایش: '+trackB.name,{exact:true}).waitFor();
  pass('Chart rules persist common and track identities without offering unrelated courses');
  stage='Root provisions a dedicated staff account in the actual user-management UI';
  const rootPage=page;
  const staffMobile='09999999993',staffName='Synthetic staff browser';
  const directory=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/users'&&r.request().method()==='GET');
  await page.goto(origin+'/admin?tab=users');
  stage='Root directory API response';
  assert.equal((await directory).status(),200);
  stage='Root provisioning form visibility';
  const provisionButton=page.getByRole('button',{name:'ایجاد حساب و رمز موقت',exact:true});
  await provisionButton.waitFor({state:'visible'});
  const provisionForm=page.getByRole('form',{name:'ایجاد حساب غیردانشجویی',exact:true});
  stage='Root provisioning name and mobile';
  await provisionForm.getByLabel('نام و نام خانوادگی',{exact:true}).fill(staffName);
  await provisionForm.getByLabel('شماره همراه',{exact:true}).fill(staffMobile);
  stage='Root provisioning title and explicit access';
  await provisionForm.getByLabel('سمت',{exact:true}).selectOption('faculty');
  await provisionForm.getByLabel('دسترسی',{exact:true}).selectOption('panel');
  stage='Root provisioning HTTP create';
  const provisioned=postResponse('/api/admin-management/provision-staff');
  await provisionButton.click();
  const provisionResponse=await provisioned;
  assert.equal(provisionResponse.status(),201);
  const staff=(await provisionResponse.json()).data;
  assert(typeof staff?.temporaryPassword==='string'&&staff.temporaryPassword.length>=12);
  stage='Root provisioning one-time disclosure';
  await page.getByText('حساب ایجاد شد. این رمز فقط یک‌بار نمایش داده می‌شود.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'اطلاعات را تحویل گرفتم؛ بستن',exact:true}).click();
  assert.equal(await page.getByText(staff.temporaryPassword,{exact:true}).count(),0);
  stage='Root provisioning persistence';
  const initialStaff=(await fixture()).users.find(u=>u.id===staff.id);
  assert(initialStaff?.mustChangePassword&&initialStaff.name===staffName&&initialStaff.mobile===staffMobile);
  assert.deepEqual(initialStaff.roles,['admin']);
  assert.deepEqual(initialStaff.permissions,['admin.panel.access']);
  pass('Root provisions a dedicated staff identity with a one-time temporary password');
  stage='Root reissues a pending staff invitation';
  await page.getByLabel('انتخاب حساب غیردانشجویی',{exact:true}).selectOption(staff.id);
  page.once('dialog',dialog=>dialog.accept());
  const reissueResponse=postResponse('/api/admin-management/'+staff.id+'/reissue-staff-password');
  await page.getByRole('button',{name:'صدور مجدد رمز موقت',exact:true}).click();
  const reissue=await reissueResponse;assert.equal(reissue.status(),200);
  const replacement=(await reissue.json()).data;
  assert(typeof replacement?.temporaryPassword==='string'&&replacement.temporaryPassword!==staff.temporaryPassword);
  staff.temporaryPassword=replacement.temporaryPassword;
  await page.getByText('رمز موقت جدید صادر شد. رمز قبلی دیگر معتبر نیست.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'اطلاعات را تحویل گرفتم؛ بستن',exact:true}).click();
  pass('Root reissues pending staff credentials without duplicating the account');
  stage='staff first login requires password setup before workspace';
  const staffContext=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',serviceWorkers:'block',reducedMotion:'reduce'});
  await staffContext.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==origin){report.blockedExternalRequestCount++;return route.abort();}
    return route.continue();
  });
  page=await staffContext.newPage();page.setDefaultTimeout(20000);
  page.on('pageerror',()=>{report.pageErrorCount++;});
  await page.goto(origin+'/login');
  await page.getByPlaceholder('09123456789',{exact:true}).fill(staffMobile);
  upcoming=nextCaptcha('login');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  captcha=await challengeFrom(await upcoming,'login');
  await page.locator('input[type="password"]').fill(staff.temporaryPassword);
  await answer().fill(captcha.value);
  posted=postResponse('/api/auth/login');await submit().click();
  assert.equal((await posted).status(),200);
  await page.waitForURL(origin+'/first-login');
  await page.getByRole('heading',{name:'رمز عبور شخصی خود را تعیین کنید',exact:true}).waitFor();
  await page.goto(origin+'/admin');await page.waitForURL(origin+'/first-login');
  await page.getByRole('heading',{name:'رمز عبور شخصی خود را تعیین کنید',exact:true}).waitFor();
  stage='first-login setup survives temporary connection failure';
  await page.route('**/api/auth/me',route=>route.abort());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('ارتباط برای بررسی نشست برقرار نشد.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await tokenPresent(),true);
  await page.unroute('**/api/auth/me');
  await page.getByRole('button',{name:'تلاش مجدد',exact:true}).click();
  await page.getByRole('heading',{name:'رمز عبور شخصی خود را تعیین کنید',exact:true}).waitFor();
  stage='staff chooses new password without changing identity or grants';
  const personalPassword=randomBytes(24).toString('hex');
  await page.locator('input[autocomplete="current-password"]').fill(staff.temporaryPassword);
  const newPasswordFields=page.locator('input[autocomplete="new-password"]');
  await newPasswordFields.nth(0).fill(personalPassword);
  await newPasswordFields.nth(1).fill(personalPassword);
  const changed=postResponse('/api/auth/change-password');
  await page.getByRole('button',{name:'ذخیره رمز و ورود',exact:true}).click();
  assert.equal((await changed).status(),200);
  await page.waitForURL(origin+'/admin');
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  const finalStaff=(await fixture()).users.find(u=>u.id===staff.id);
  assert.equal(finalStaff.mustChangePassword,false);
  for(const key of ['name','mobile','roles','permissions','staffTitle','demandScopes'])assert.deepEqual(finalStaff[key],initialStaff[key]);
  assert.notEqual(finalStaff.password,initialStaff.password);
  await page.goto(origin+'/admin?tab=users');
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  assert.equal(await page.getByRole('button',{name:'ایجاد حساب و رمز موقت',exact:true}).count(),0);
  pass('First-login password setup survives reconnect, preserves identity, and opens only granted workspace');
  stage='explicit logout with genuinely expired staff bearer';
  const staffBearer=await page.evaluate(()=>localStorage.getItem('darschyn_auth_token'));
  const expiredStaff=expiredAccessFor(finalStaff);
  await page.evaluate(token=>localStorage.setItem('darschyn_auth_token',token),expiredStaff);
  // Keep the genuine expiry in place instead of immediately renewing it.
  await page.route('**/api/auth/me',route=>route.abort());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('ارتباط برای بررسی نشست برقرار نشد.',{exact:false}).waitFor({state:'visible'});
  const staffLogout=postResponse('/api/auth/logout');
  await page.getByRole('button',{name:'خروج',exact:true}).click();
  const staffLogoutResult=await staffLogout;
  assert.equal(staffLogoutResult.status(),200);
  assert.equal((await staffLogoutResult.json()).data?.token,undefined);
  await page.waitForURL(origin+'/login');await checkNoToken();
  const afterStaffLogout=await fixture();
  assert.equal(afterStaffLogout.users.find(user=>user.id===staff.id).sessionVersion,(finalStaff.sessionVersion??0)+1);
  assert(!afterStaffLogout.refreshSessions.some(row=>row.userId===staff.id));
  assert(afterStaffLogout.refreshSessions.some(row=>row.userId==='usr-super'));
  const staffRevoked=await fetch(origin+'/api/auth/me',{headers:{Authorization:'Bearer '+staffBearer},signal:AbortSignal.timeout(3000)});
  assert.equal(staffRevoked.status,401);
  const rootStillValid=await fetch(origin+'/api/auth/me',{headers:{Authorization:'Bearer '+adminToken},signal:AbortSignal.timeout(3000)});
  assert.equal(rootStillValid.status,200);
  pass('Expired staff logout removes its server sessions without changing the Root session');
  await staffContext.close();page=rootPage;
  stage='second tab and logout';
  const secondTab=await context.newPage();
  secondTab.on('pageerror',()=>{report.pageErrorCount++;});
  await secondTab.goto(origin+'/admin');
  await secondTab.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  const previousToken=await page.evaluate(()=>localStorage.getItem('darschyn_auth_token'));
  if(!previousToken)throw Error('Missing test session');
  const logoutResponse=postResponse('/api/auth/logout');
  if(mobile){
    await page.getByRole('button',{name:'بازکردن منوی اصلی',exact:true}).click();
    await page.getByRole('dialog',{name:'منوی اصلی موبایل'}).getByRole('button',{name:'خروج از حساب',exact:true}).click();
  }else await page.getByRole('button',{name:'خروج از حساب',exact:true}).click();
  assert.equal((await logoutResponse).status(),200);
  await page.waitForURL(origin+'/login');
  await checkNoToken();
  const revoked=await fetch(origin+'/api/auth/me',{headers:{Authorization:'Bearer '+previousToken},signal:AbortSignal.timeout(3000)});
  assert.equal(revoked.status,401);
  pass('Logout revokes the previous server-side token');
  await secondTab.waitForURL(origin+'/login');
  assert.equal(await secondTab.evaluate(()=>!!localStorage.getItem('darschyn_auth_token')),false);
  await secondTab.close();
  pass('Explicit logout also closes the protected workspace in another tab');
  await page.goto(origin+'/admin');
  await page.waitForURL(origin+'/login');
  pass('Logout clears browser session and protects direct admin navigation');
  stage='offline logout fallback';
  await page.getByPlaceholder('09123456789',{exact:true}).fill(rootMobile);
  upcoming=nextCaptcha('login');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  captcha=await challengeFrom(await upcoming,'login');
  await page.locator('input[type="password"]').fill(password);
  await answer().fill(captcha.value);
  posted=postResponse('/api/auth/login');
  await submit().click();
  assert.equal((await posted).status(),200);
  await page.waitForURL(origin+'/admin');
  await page.getByRole('heading',{name:adminHeading}).waitFor({state:'visible'});
  await page.route('**/api/auth/logout',route=>route.abort());
  if(mobile){
    await page.getByRole('button',{name:'بازکردن منوی اصلی',exact:true}).click();
    await page.getByRole('dialog',{name:'منوی اصلی موبایل'}).getByRole('button',{name:'خروج از حساب',exact:true}).click();
  }else await page.getByRole('button',{name:'خروج از حساب',exact:true}).click();
  await page.waitForURL(origin+'/login');
  await checkNoToken();
  await page.getByRole('alert').filter({hasText:'ابطال نشست‌های قبلی روی سرور تأیید نشد'}).waitFor({state:'visible'});
  await page.unroute('**/api/auth/logout');
  pass('Failed revocation clears local session and displays honest warning');
  stage='production registration fail-closed';
  await page.route('**/api/security/challenge',route=>route.abort(),{times:1});
  await page.goto(origin+'/register',{waitUntil:'domcontentloaded'});
  const configRetry=page.getByRole('button',{name:'دریافت دوباره تنظیمات امنیتی',exact:true});
  await configRetry.waitFor();
  assert(await page.getByRole('button',{name:'ثبت‌نام',exact:true}).isDisabled());
  await page.locator('#register-name').fill('Synthetic registration');
  upcoming=nextCaptcha('register');
  await configRetry.click();
  captcha=await challengeFrom(await upcoming,'register');
  assert.equal(await page.locator('#register-name').inputValue(),'Synthetic registration');
  pass('Registration configuration retry remains fail closed and retains draft name');
  stage='registration local field correction';
  const registrationName=page.locator('#register-name');
  await registrationName.fill('');
  await page.locator('form').getByRole('button',{name:'ثبت‌نام',exact:true}).click();
  await page.locator('#auth-form-error').waitFor();
  assert.equal(await registrationName.getAttribute('aria-invalid'),'true');
  await page.waitForFunction(()=>document.activeElement?.id==='register-name');
  await registrationName.fill('Synthetic registration');
  assert.equal(await registrationName.getAttribute('aria-invalid'),null);
  await checkNoToken();
  pass('Registration field errors are associated and corrected without account creation');
  await page.getByPlaceholder('09123456789',{exact:true}).fill('09999999991');
  await page.locator('input[type="password"]').fill(password);
  await answer().fill(captcha.value);
  posted=postResponse('/api/auth/register');
  await page.locator('form').getByRole('button',{name:'ثبت‌نام',exact:true}).click();
  assert.equal((await posted).status(),503);
  await checkNoToken();
  if((await fixture()).users.some(user=>user.mobile==='09999999991'))throw Error('Unverified registration created account');
  pass('Production registration stays closed without verified phone configuration');
  stage='password recovery challenge';
  upcoming=nextCaptcha('otp');
  await page.goto(origin+'/forgot-password',{waitUntil:'domcontentloaded'});
  captcha=await challengeFrom(await upcoming,'otp');
  await page.getByPlaceholder('09123456789',{exact:true}).fill(rootMobile);
  await answer().fill(captcha.value);
  const failedOtp=postResponse('/api/auth/otp/send');
  upcoming=nextCaptcha('otp');
  await page.getByRole('button',{name:'دریافت کد تایید',exact:true}).click();
  assert.equal((await failedOtp).status(),503);
  captcha=await challengeFrom(await upcoming,'otp');
  await page.getByRole('alert').filter({hasText:'ارسال پیامک در دسترس نیست'}).waitFor({state:'visible'});
  assert.equal(await page.getByPlaceholder('------',{exact:true}).count(),0);
  assert.equal((await fixture()).otpChallenges.filter(row=>row.mobile===rootMobile&&row.purpose==='password_recovery').length,0);
  pass('Unavailable SMS delivery leaves recovery closed and rotates CAPTCHA');
  stage='synthetic recovery restart';
  // A deliberately unknown synthetic account receives only a decoy challenge.
  await page.getByPlaceholder('09123456789',{exact:true}).fill('09999999992');
  await answer().fill(captcha.value);
  const decoy=postResponse('/api/auth/otp/send');
  await page.getByRole('button',{name:'دریافت کد تایید',exact:true}).click();
  assert.equal((await decoy).status(),200);
  await page.getByPlaceholder('------',{exact:true}).waitFor({state:'visible'});
  await page.locator('#recover-otp').fill('۱۲۳');
  await page.getByRole('button',{name:'تایید کد',exact:true}).click();
  await page.locator('#auth-form-error').waitFor();
  assert.equal(await page.locator('#recover-otp').getAttribute('aria-invalid'),'true');
  await page.waitForFunction(()=>document.activeElement?.id==='recover-otp');
  await page.locator('#recover-otp').fill('۱۲۳۴۵۶');
  assert.equal(await page.locator('#recover-otp').getAttribute('aria-invalid'),null);
  assert.equal(await page.locator('#recover-otp').inputValue(),'123456');
  upcoming=nextCaptcha('otp');
  await page.getByRole('button',{name:'شروع دوباره بازیابی',exact:true}).click();
  await challengeFrom(await upcoming,'otp');
  assert.equal(await page.getByPlaceholder('------',{exact:true}).count(),0);
  assert.equal(await page.locator('input[type="password"]').count(),0);
  await checkNoToken();
  pass('Recovery restart discards prior OTP and password input state');
  assert.equal(report.pageErrorCount,0,'Browser errors occurred');
  report.success=true;
  console.log('PASS: '+report.checks.length+' isolated browser authentication checks.');
}catch{
  // Never publish Playwright errors, traces or screenshots containing credentials,
  // submitted CAPTCHA values, authentication tokens or synthetic account details.
  report.failedStage=stage;
  console.error('Authentication browser check failed at: '+stage);
  process.exitCode=1;
}finally{
  await context?.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  if(server&&server.exitCode===null){
    server.kill('SIGTERM');
    for(let i=0;i<30&&server.exitCode===null;i++)await delay(100);
    if(server.exitCode===null)server.kill('SIGKILL');
  }
  await rm(temporary,{recursive:true,force:true});
  await writeFile(path.join(output,phaseOne?'report-phase-one.json':'report.json'),JSON.stringify(report,null,2)+'\n');
}
