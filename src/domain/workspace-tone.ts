export type WorkspaceTone='blue'|'violet'|'aqua'|'amber'|'rose';
const tones:Record<string,WorkspaceTone>={
  offerings:'blue',courses:'blue',overview:'blue',users:'blue',campuses:'blue',
  schedule:'violet',curricula:'violet',tracks:'violet','academic-rules':'violet',recommendations:'violet',
  demand:'aqua',passed:'aqua',majors:'aqua',degrees:'aqua',
  registration:'amber',terms:'amber','entry-years':'amber',imports:'amber',
  support:'rose','sms-center':'rose',diagnostics:'rose',logs:'rose',
};
export function workspaceTone(id:string):WorkspaceTone{return Object.prototype.hasOwnProperty.call(tones,id)?tones[id]:'blue';}
