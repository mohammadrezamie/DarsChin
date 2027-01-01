import assert from 'node:assert/strict';

/** Called on the open, real student-workspace sheet in the mobile browser gate. */
export async function assertStudentDockFocusIsolation(page,sheet){
  const close=sheet.getByRole('button',{name:'بستن فهرست بخش‌ها',exact:true});
  await close.waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='بستن');
  const background=page.locator('.dc-student-dock button').first();
  await background.evaluate(element=>element.focus());
  assert.equal(await close.evaluate(element=>document.activeElement===element),true,'Open sheet must reject focus sent to the background workspace');
  const last=sheet.getByRole('link',{name:/راهنمای استفاده/});
  await page.keyboard.press('Shift+Tab');
  assert.equal(await last.evaluate(element=>document.activeElement===element),true,'Shift+Tab wraps inside the sheet');
  await page.keyboard.press('Tab');
  assert.equal(await close.evaluate(element=>document.activeElement===element),true,'Tab wraps back to the close button');
}
