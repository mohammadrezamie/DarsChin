/** One ordered public section map for both navigation presentations. */
export const landingSections = [
  {id:'workspaces',label:'امکانات سامانه',tone:'blue'},
  {id:'eligibility',label:'قوانین آموزشی',tone:'aqua'},
  {id:'recommendations',label:'پیشنهاد درس',tone:'violet'},
  {id:'schedule',label:'برنامه هفتگی',tone:'blue'},
  {id:'data-flow',label:'ورود داده',tone:'violet'},
  {id:'demand-showcase',label:'نیازسنجی',tone:'aqua'},
] as const;

export function landingSectionId(hash: string): (typeof landingSections)[number]['id'] | undefined {
  return landingSections.find(item => '#'+item.id===hash)?.id;
}
