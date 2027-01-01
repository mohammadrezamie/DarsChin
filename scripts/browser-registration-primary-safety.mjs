import assert from 'node:assert/strict';

const key='darschin_browser_mock_pilot_v4';
const queueName='صف سریع ثبت دروس';

/** Exercise a legacy ambiguous plan only in the isolated signed-out fixture. */
export async function verifyAmbiguousRegistration(page, base) {
  await page.goto(base+"#/demo/student");await page.locator(".dc-stepper").waitFor();
  await page.getByRole("button",{name:"پرونده‌ام را بررسی و تأیید کردم",exact:true}).click();
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.profile?.userId==="demo-student",key);
  await page.evaluate(key=>{
   const data=JSON.parse(localStorage.getItem(key));if(data?.profile?.userId!=="demo-student")throw Error("Not the isolated synthetic account");
   const offerings=data.collections["/api/offerings"], a=offerings.find(x=>x.id==="off-math2"), b=offerings.find(x=>x.id==="off-physics");
   Object.assign(a,{groupCode:"01",instructor:"Fixture Math One",rawCourseCode:"FIXTURE-5101"});
   Object.assign(b,{groupCode:"03",rawCourseCode:"FIXTURE-6103"});
   Object.assign(offerings.find(x=>x.id==="off-math2-alt"),{groupCode:"02",instructor:"Fixture Math Two",rawCourseCode:"FIXTURE-5102"});
   Object.assign(data.plan,{journeyStep:6,wishlistCourseIds:["math2","physics"],selectedOfferingIds:["off-math2","off-physics","off-math2-alt"],coursePriorities:["math2","physics"],offeringPriorities:{math2:["off-math2","off-math2-alt"],physics:["off-physics"]}});
   localStorage.setItem(key,JSON.stringify(data));
  },key);
  await page.goto(base+"?ambiguousRegistration=fixture#/demo/student?tab=registration");
  const queue=page.getByRole("region",{name:queueName,exact:true});
  await queue.waitFor();
  const math=queue.getByRole("listitem").filter({has:page.getByText("ریاضی عمومی ۲",{exact:true})}).first();
  const physics=queue.getByRole("listitem").filter({has:page.getByText("فیزیک ۲",{exact:true})}).first();
  const plan=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
  const old=await plan();
  await math.getByText("چند گروه در برنامهٔ این درس ذخیره شده است؛ هنوز گروه اول مشخص نیست.",{exact:true}).waitFor();
  assert.equal(await math.getByRole("button",{name:"کپی کد ریاضی عمومی ۲",exact:true}).isDisabled(),true);
  assert.equal(await math.getByRole("button",{name:/علامت ثبت ریاضی عمومی ۲/}).isDisabled(),true);
  assert.doesNotMatch(await math.innerText(),/FIXTURE-510[12]|Fixture Math/);
  assert.equal(await physics.isVisible(),true);
  assert.deepEqual(await plan(),old);
  await page.reload();await math.getByRole("button",{name:"مشخص‌کردن گروه اول",exact:true}).waitFor();
  assert.deepEqual(await plan(),old);
  const resolve=math.getByRole("button",{name:"مشخص‌کردن گروه اول",exact:true});
  await resolve.focus();await page.keyboard.press("Enter");
  await page.getByText("چند گروه ذخیره شده؛ گروه اول را مشخص کن",{exact:true}).waitFor();
  assert.deepEqual((await plan()).selectedOfferingIds,old.selectedOfferingIds);
  const section=page.getByText("Fixture Math Two · گروه 02",{exact:true}).locator("xpath=ancestor::div[contains(@class,'dc-flow-choice')][1]");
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
  await page.getByText("Fixture Math Two",{exact:true}).waitFor();
  assert.deepEqual(await plan(),changed);
  const originalViewport=page.viewportSize()||{width:390,height:844};
  for(const width of [320,390,430,1440]){
    await page.setViewportSize({width,height:originalViewport.height});
    const metrics=await page.evaluate(()=>({
      innerWidth,clientWidth:document.documentElement.clientWidth,
      documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,
      visualWidth:window.visualViewport?.width??null,
      candidates:[...document.querySelectorAll('body *')].flatMap(el=>{
        const rect=el.getBoundingClientRect();
        if(!rect.width||!rect.height)return [];
        const style=getComputedStyle(el);
        const outside=Math.max(0,-rect.left,rect.right-innerWidth);
        const extra=style.overflowX==='visible'?el.scrollWidth-el.clientWidth:0;
        const score=Math.max(outside,extra);
        if(score<=2)return [];
        return [{tag:el.tagName,id:el.id,classes:[...el.classList].slice(0,10),
          left:Math.round(rect.left),right:Math.round(rect.right),width:Math.round(rect.width),
          clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,overflowX:style.overflowX,
          score:Math.round(score)}];
      }).sort((a,b)=>b.score-a.score).slice(0,20),
    }));
    if(metrics.documentWidth>metrics.innerWidth+1){
      await page.screenshot({path:'browser-artifacts/registration-ambiguous-'+width+'px-overflow.png',fullPage:true}).catch(()=>{});
      assert.fail("Ambiguous registration recovery must fit "+width+"px: "+JSON.stringify(metrics));
    }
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
  await page.setViewportSize(originalViewport);
  for(const dark of [false,true]){
    await page.evaluate(value=>document.documentElement.classList.toggle("dark",value),dark);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,
      "Ambiguous registration recovery must fit in "+(dark?"dark":"light")+" theme");
  }
  await page.evaluate(()=>document.documentElement.classList.remove("dark"));
}
