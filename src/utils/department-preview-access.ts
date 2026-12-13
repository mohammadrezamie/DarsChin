/** Presentation gate only. No live planner permissions or API are granted. */
export function canShowDepartmentPlanningPreview(input:{
 productPreview:boolean;pathname:string;userId:string|undefined;hasFullPanel:boolean;
}):boolean{
 return input.productPreview&&input.pathname==='/demo/admin'&&input.userId==='demo-student'&&input.hasFullPanel;
}
