import assert from 'node:assert/strict';

/** Isolated browser-only coverage for the real manager comparison route. */
export async function assertCurriculumVersionReflow(page,base,viewport,fit){
  const key='darschin_browser_mock_pilot_v4';
  const baseId='demo-curriculum', nextId='synthetic-current-version';
  const previous=await page.evaluate(key=>localStorage.getItem(key),key);
  assert(previous,'The existing synthetic student journey must materialize the fixture');
  try {
  const exact=await page.evaluate(({key,baseId,nextId})=>{
    const s=JSON.parse(localStorage.getItem(key));
    if(s.profile?.userId!=='demo-student')throw Error('Expected only the isolated synthetic workspace');
    const charts=s.collections['/api/curriculum'];
    const current=charts.find(c=>c.id===baseId);
    if(!current)throw Error('Expected the synthetic current cohort');
    charts.push({...current,id:nextId,name:'VERSION-CURRENT-SYNTHETIC',version:'synthetic-next',status:'draft'});
    const assignments=s.collections['/api/curriculum-courses'];
    const original=assignments.filter(x=>x.curriculumId===baseId);
    const removed=original.find(x=>x.courseId==='physics');
    const changed=original.find(x=>x.courseId==='math2');
    const addition=original.find(x=>x.courseId==='logic');
    if(!removed||!changed||!addition)throw Error('Expected the named synthetic course assignments');
    assignments.push(...original.filter(x=>x!==removed).map(x=>({...x,curriculumId:nextId,id:nextId+'-'+x.id, ...(x===changed?{suggestedSemester:x.suggestedSemester+1}:{})})));
    const tracks=s.collections['/api/academic/tracks'];
    const track=tracks.find(t=>t.active&&t.majorId===current.majorId);
    if(!track)throw Error('Expected a synthetic track');
    assignments.push({...addition,id:nextId+'-test-track',curriculumId:nextId,trackId:track.id,classification:'TRACK_REQUIRED'});
    const rules=s.collections['/api/curriculum/rules'];
    const clause=(operator,curriculumId)=>({id:curriculumId+'-test-condition',curriculumId,relationshipType:'PREREQUISITE',
      targetCourseId:'logic',expression:{type:'GROUP',operator,operands:[{type:'COURSE',courseId:'math2'},{type:'COURSE',courseId:'circuits'}]}});
    rules.push(clause('AND',baseId));
    rules.push(...rules.filter(r=>r.curriculumId===baseId&&!r.id.endsWith('-test-condition')).map(r=>({...r,id:nextId+'-'+r.id,curriculumId:nextId})));
    rules.push(clause('OR',nextId));
    const serialized=JSON.stringify(s);
    localStorage.setItem(key,serialized);
    return serialized;
  },{key,baseId,nextId});
  await page.goto(base+'?versionProof=1#/demo/admin?tab=curricula',{waitUntil:'domcontentloaded'});
  const selected=page.locator('#chart-selection');
  await selected.locator('option[value="'+nextId+'"]').waitFor({state:'attached'});
  await selected.selectOption(nextId);
  const review=page.getByRole('region',{name:'مقایسه نسخه‌های چارت',exact:true});
  await review.waitFor();
  const candidates=review.getByRole('combobox',{name:'نسخه مبنای مقایسه',exact:true});
  assert.deepEqual(await candidates.locator('option').evaluateAll(items=>items.map(o=>o.value)),['',baseId],'Foreign entry year must not be a comparison choice');
  await candidates.selectOption(baseId);
  const compare=review.getByRole('button',{name:'دریافت و مقایسه دو نسخه',exact:true});
  await compare.press('Enter');
  const result=review.locator('[data-version-diff-result]');
  await result.waitFor();
  const observed=await result.locator('.vh-curriculum-review-metrics strong').allTextContents();
  assert.deepEqual(observed,['۱','۱','۱','۲'], 'One added, one removed, one changed assignment; old AND/new OR are two structural rows');
  for(const name of [/^افزوده‌شده/,/^حذف‌شده/,/^تغییر نیمسال/,/^روابط افزوده/,/^روابط حذف‌شده/])await result.getByText(name).filter({visible:true}).first().press('Enter');
  assert.match(await result.innerText(),/قبل:.*نیمسال/);
  assert.match(await result.innerText(),/بعد:.*نیمسال/);
  assert.match(await result.innerText(),/ریاضی عمومی ۲/);
  for(const width of [320,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    await fit('scoped version comparison '+width);
    const selectBox=await candidates.boundingBox();
    assert(selectBox&&selectBox.x>=0&&selectBox.x+selectBox.width<=width+1,'Native control must remain in the viewport at '+width);
  }
  await page.setViewportSize(viewport);
  assert.match(await review.locator('.vh-chart-version-choice').innerText(),/1403-demo/);

  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),exact,'Comparison and disclosure must not mutate any synthetic record');
  // A malformed duplicate must show a real unverified state, not zero differences.
  await page.evaluate(({key,nextId})=>{
    const s=JSON.parse(localStorage.getItem(key));
    const a=s.collections['/api/curriculum-courses'];
    a.push({...a.find(row=>row.curriculumId===nextId&&row.active),id:'synthetic-duplicate'});
    localStorage.setItem(key,JSON.stringify(s));
  },{key,nextId});
  await compare.press('Enter');
  await review.getByRole('status').filter({hasText:'نسخه یا اطلاعات مقایسه کامل و معتبر نیست'}).waitFor();
  assert.equal(await result.count(),0,'An invalid refresh must not present the old comparison or zero results');
  await page.evaluate(({key,exact})=>localStorage.setItem(key,exact),{key,exact});
  await compare.press('Enter');
  await result.waitFor();
  assert.deepEqual(await result.locator('.vh-curriculum-review-metrics strong').allTextContents(),observed);
  await candidates.selectOption('');
  assert.equal(await result.count(),0,'Removing the baseline clears the prior comparison');
  await selected.selectOption('demo-curriculum-1402');
  await review.waitFor({state:'detached'});
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),exact,'Chart navigation must not mutate the fixture');
  } finally {
    await page.evaluate(({key,previous})=>localStorage.setItem(key,previous),{key,previous});
    await page.setViewportSize(viewport);
    // Return to the existing management journey with its unchanged synthetic fixture.
    await page.goto(base+'#/demo/admin',{waitUntil:'domcontentloaded'});
  }
}
