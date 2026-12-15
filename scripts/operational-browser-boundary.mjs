const fixtureModule=/^src\/(?:demo\/|pages\/(?:PlannerDemo|DemoWorkspace|StudentDemoWorkspace|AdminDemoWorkspace)\.tsx$|components\/(?:DemoFeedback|DepartmentPlanningDemo|CohortAllocationDemo)\.tsx$)/;

// Labeled public timetable illustrations use these two pure sample models.
// They do not provide a demo workspace, records store, or API handler.
const publicExamples=new Set(['src/demo/course-planner.ts','src/demo/vahedchi-plan-studio.ts']);

export function operationalDemoModules(outputs,root){
 const prefix=root.replaceAll('\\','/').replace(/\/+$/,'')+'/';
 const fixtures=new Set();
 for(const output of outputs){
  if(output.type!=='chunk')continue;
  for(const id of Object.keys(output.modules)){
   const source=id.replaceAll('\\','/').split('?')[0];
   if(!source.startsWith(prefix))continue;
   const relative=source.slice(prefix.length);
   if(fixtureModule.test(relative)&&!publicExamples.has(relative))fixtures.add(relative);
  }
 }
 return [...fixtures].sort();
}
