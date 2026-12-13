import assert from 'node:assert/strict';

const key='darschin_browser_mock_pilot_v4';
const queueName='صف سریع ثبت دروس';

/** Exercise a legacy ambiguous plan only in the isolated signed-out fixture. */
export async function verifyAmbiguousRegistration(page, base) {
  await page.goto(base+"?ambiguousRegistration=seed#/demo/student",{waitUntil:"domcontentloaded"});
  await page.locator(".dc-stepper").waitFor();
  await page.getByRole("button",{name:"پرونده‌ام را بررسی و تأیید کردم",exact:true}).click();
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.profile?.userId==="demo-student",key);
  await page.evaluate(key=>{
    const data=JSON.parse(localStorage.getItem(key));
    if(data?.profile?.userId!=="demo-student")throw Error("Not the isolated synthetic account");
    const offerings=data.collections["/api/offerings"];
    const a=offerings.find(x=>x.id==="off-math2"),b=offerings.find(x=>x.id==="off-physics");
    Object.assign(a,{groupCode:"01",instructor:"Fixture Math One",rawCourseCode:"FIXTURE-5101"});
    Object.assign(b,{groupCode:"03",rawCourseCode:"FIXTURE-6103"});
    Object.assign(offerings.find(x=>x.id==="off-math2-alt"),{groupCode:"02",instructor:"Fixture Math Two",rawCourseCode:"FIXTURE-5102"});
    Object.assign(data.plan,{journeyStep:6,wishlistCourseIds:["math2","physics"],
      selectedOfferingIds:["off-math2","off-physics","off-math2-alt"],coursePriorities:["math2","physics"],
      offeringPriorities:{math2:["off-math2","off-math2-alt"],physics:["off-physics"]}});
    localStorage.setItem(key,JSON.stringify(data));
  },key);
  await page.goto(base+"?ambiguousRegistration=fixture#/demo/student?tab=registration",{waitUntil:"domcontentloaded"});
  await page.waitForURL(url=>url.hash==="#/demo/student?tab=registration");
  const queue=page.getByRole("region",{name:queueName,exact:true});
  await queue.waitFor();
  const math=queue.getByRole("listitem").filter({has:page.getByText("ریاضی عمومی ۲",{exact:true})}).first();
  const physics=queue.getByRole("listitem").filter({has:page.getByText("فیزیک ۲",{exact:true})}).first();
  const plan=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
  const old=await plan();
  await math.getByText("چند گروه برای این درس ذخیره شده است؛ کد یا گروه اول تا زمان انتخاب صریح نمایش داده نمی‌شود.",{exact:true}).waitFor();
  assert.equal(await math.getByRole("button",{name:"کپی کد ریاضی عمومی ۲",exact:true}).isDisabled(),true);
  assert.equal(await math.getByRole("button",{name:/علامت ثبت ریاضی عمومی ۲/}).isDisabled(),true);
  assert.doesNotMatch(await math.innerText(),/FIXTURE-510[12]|Fixture Math/);
  assert.equal(await physics.isVisible(),true);
  assert.deepEqual(await plan(),old);
  await page.reload();
  await math.getByRole("button",{name:"مشخص‌کردن گروه اول",exact:true}).waitFor();
  assert.deepEqual(await plan(),old);
  const resolve=math.getByRole("button",{name:"مشخص‌کردن گروه اول",exact:true});
  await resolve.focus();await page.keyboard.press("Enter");
  await page.getByText("چند گروه ذخیره شده؛ گروه اول را مشخص کن",{exact:true}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-controls")==="course-teachers-math2"&&document.activeElement?.getAttribute("aria-expanded")==="true");
  assert.deepEqual((await plan()).selectedOfferingIds,old.selectedOfferingIds);
  const section=page.locator('[data-teacher-offering="off-math2-alt"]');
  await section.waitFor();
  await section.getByRole("button",{name:"استاد اول",exact:true}).click();
  await page.waitForFunction(k=>{
    const p=JSON.parse(localStorage.getItem(k)).plan;
    return p.selectedOfferingIds.includes("off-math2-alt")&&!p.selectedOfferingIds.includes("off-math2");
  },key);
  const changed=await plan();
  assert.deepEqual(changed.selectedOfferingIds,["off-physics","off-math2-alt"]);
  assert.deepEqual(changed.offeringPriorities.math2,["off-math2-alt","off-math2"]);
  assert.deepEqual(changed.offeringPriorities.physics,["off-physics"]);
  assert.deepEqual(changed.wishlistCourseIds,old.wishlistCourseIds);
  assert.deepEqual(changed.coursePriorities,old.coursePriorities);
  await page.reload();
  await page.locator('[data-teacher-offering="off-math2-alt"]').waitFor();
  assert.deepEqual(await plan(),changed);
  const original=page.viewportSize()??{width:390,height:844};
  for(const width of [320,360,390,430,768,1024,1280,1440]){
    await page.setViewportSize({width,height:width<768?844:900});
    const layout=await page.evaluate(()=>{
      const width=window.innerWidth;
      const offenders=[...document.querySelectorAll('body *')].map(el=>{
        const rect=el.getBoundingClientRect();
        return {tag:el.tagName,id:el.id,className:typeof el.className==='string'?el.className.slice(0,90):'',left:Math.round(rect.left),right:Math.round(rect.right),width:Math.round(rect.width),scrollWidth:el.scrollWidth,clientWidth:el.clientWidth};
      }).filter(item=>item.right>width+1||item.left< -1).sort((a,b)=>Math.max(b.right-width,-b.left)-Math.max(a.right-width,-a.left)).slice(0,12);
      return {viewportWidth:width,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,offenders};
    });
    assert.equal(layout.documentWidth<=layout.viewportWidth+1,true,'Ambiguous repair overflows at '+width+'px: '+JSON.stringify(layout));
  }
  // Reflow is not enough: both controls must remain reachable and functional.
  await page.setViewportSize({width:320,height:844});
  const criterion=page.getByRole('combobox',{name:'شیوهٔ اولویت‌بندی',exact:true});
  await criterion.waitFor({state:'visible'});
  const originalCriterion=await criterion.inputValue();
  const reset=page.getByRole('button',{name:'بازنشانی دمو',exact:true});
  await reset.waitFor({state:'visible'});
  const themePicker=page.getByRole('combobox',{name:'انتخاب حالت نمایش',exact:true});
  await themePicker.waitFor({state:'visible'});
  const originalTheme=await themePicker.inputValue();
  const assertNarrowControl=async(control,name,theme)=>{
    const sample=()=>control.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left,right:rect.right,width:rect.width,viewport:innerWidth,
        scrollX:window.scrollX,documentWidth:document.documentElement.scrollWidth,
        dark:document.documentElement.classList.contains('dark')};
    });
    try{
      // Wait for painted layout after actual theme and native focus changes.
      // No forced style, repeated action, or larger tolerance.
      await control.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const element=await control.elementHandle();
      if(!element)throw Error('Control missing: '+name);
      try{
        await page.waitForFunction(({el,dark})=>{
          const rect=el.getBoundingClientRect();
          return el.isConnected&&document.documentElement.classList.contains('dark')===dark&&rect.width>0&&rect.left>=-1&&rect.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;
        },{el:element,dark:theme==='dark'},{timeout:5000});
      }finally{await element.dispose();}
      const m=await sample();
      assert.ok(m.width>0&&m.left>=-1&&m.right<=m.viewport+1&&m.documentWidth<=m.viewport+1,JSON.stringify(m));
    }catch(error){
      const metrics=await sample().catch(()=>null);
      await page.screenshot({path:'browser-artifacts/registration-narrow-'+name+'-'+theme+'-failure.png',fullPage:true}).catch(()=>{});
      throw Error('Narrow control '+name+' '+theme+': '+JSON.stringify(metrics),{cause:error});
    }
  };
  try{
    for(const theme of ['light','dark']){
      await themePicker.selectOption(theme);
      await page.waitForFunction(dark=>document.documentElement.classList.contains('dark')===dark,theme==='dark');
      await assertNarrowControl(criterion,'criterion',theme);
      await assertNarrowControl(reset,'reset',theme);
      await criterion.selectOption('my-teachers');
      assert.equal(await criterion.inputValue(),'my-teachers');
      await criterion.selectOption('fewest-days');
      assert.equal(await criterion.inputValue(),'fewest-days');
      await reset.click();
      const confirmation=page.getByRole('alertdialog',{name:'تأیید بازنشانی',exact:true});
      await confirmation.waitFor();
      await confirmation.getByRole('button',{name:'انصراف',exact:true}).click();
      await confirmation.waitFor({state:'hidden'});
      assert.deepEqual(await plan(),changed,'Criterion changes and cancelling reset cannot alter the saved plan');
    }
  }finally{
    await criterion.selectOption(originalCriterion);
    await themePicker.selectOption(originalTheme);
  }
  await page.setViewportSize(original);
  // A partial report must not erase a saved alternative when visible groups move.
  // This is the disposable demo store, not evidence that the real server accepts stale IDs.
  await page.evaluate(k=>{
    const data=JSON.parse(localStorage.getItem(k));
    if(data?.profile?.userId!=='demo-student')throw Error('Not the isolated synthetic account');
    const offerings=data.collections['/api/offerings'];
    const source=offerings.find(x=>x.id==='off-math2');
    offerings.push({...source,id:'off-math2-third-fixture',groupCode:'04',instructor:'Fixture Math Three'});
    data.plan.offeringPriorities.math2=['off-math2-alt','off-math2','off-math2-missing-fixture','off-math2-third-fixture'];
    localStorage.setItem(k,JSON.stringify(data));
  },key);
  await page.reload();
  const missing=page.getByRole('region',{name:'اولویت‌های بدون اطلاعات فعلی',exact:true});
  await missing.waitFor({state:'visible'});
  const beforeReorder=await plan();
  const third=page.locator('[data-teacher-offering="off-math2-third-fixture"]');
  await third.getByRole('button',{name:/اولویت بالاتر/}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).plan.offeringPriorities.math2[1]==='off-math2-third-fixture',key);
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-controls')),'course-teachers-math2');
  const reordered=await plan();
  assert.deepEqual(reordered.offeringPriorities.math2,['off-math2-alt','off-math2-third-fixture','off-math2-missing-fixture','off-math2']);
  assert.deepEqual(reordered.selectedOfferingIds,beforeReorder.selectedOfferingIds);
  assert.deepEqual(reordered.offeringPriorities.physics,beforeReorder.offeringPriorities.physics);
  await page.reload();
  const remove=missing.getByRole('button',{name:'حذف اولویت بدون اطلاعات off-math2-missing-fixture',exact:true});
  await remove.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).plan.offeringPriorities.math2.includes('off-math2-missing-fixture'),key);
  await missing.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-controls')),'course-teachers-math2');
  const removed=await plan();
  assert.deepEqual(removed.offeringPriorities.math2,['off-math2-alt','off-math2-third-fixture','off-math2']);
  assert.deepEqual(removed.selectedOfferingIds,reordered.selectedOfferingIds);
  assert.deepEqual(removed.offeringPriorities.physics,reordered.offeringPriorities.physics);
  await page.reload();
  await third.waitFor();
  assert.deepEqual(await plan(),removed);
  const assertTeacherFocus = async () => {
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-controls')),'course-teachers-math2');
  };
  await third.getByRole('button',{name:/اولویت پایین‌تر/}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).plan.offeringPriorities.math2[2]==='off-math2-third-fixture',key);
  await assertTeacherFocus();
  await third.getByRole('button',{name:'حذف',exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).plan.offeringPriorities.math2.includes('off-math2-third-fixture'),key);
  await assertTeacherFocus();
  assert.deepEqual((await plan()).offeringPriorities.math2,['off-math2-alt','off-math2']);
  assert.deepEqual((await plan()).selectedOfferingIds,beforeReorder.selectedOfferingIds);
  assert.deepEqual((await plan()).offeringPriorities.physics,beforeReorder.offeringPriorities.physics);
}
