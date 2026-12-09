export type DemandGroupStatus = 'DRAFT'|'OPEN'|'CLOSED'|'ARCHIVED';
export type DemandGroupSummary = {
  id:string;title:string;status:DemandGroupStatus|'MIXED';
  surveys:{id:string;title:string;status:DemandGroupStatus;entryYearId:string;courseCount:number}[];
};

const isState=(value:unknown):value is DemandGroupStatus=>
  value==='DRAFT'||value==='OPEN'||value==='CLOSED'||value==='ARCHIVED';

/** A transition can change state, not replace or omit a cohort form. */
export function matchesDemandGroupRead(previous:DemandGroupSummary, observed:DemandGroupSummary|undefined):boolean {
  if(!observed||observed.id!==previous.id||typeof observed.title!=='string'||observed.title!==previous.title||
    !Array.isArray(observed.surveys)||observed.surveys.length<2||
    observed.surveys.length!==previous.surveys.length)return false;
  const prior=new Map(previous.surveys.map(s=>[s.id,s]));
  if(prior.size!==previous.surveys.length)return false;
  const seen=new Set<string>(),cohorts=new Set<string>(),states=new Set<DemandGroupStatus>();
  for(const survey of observed.surveys){
    const original=survey&&prior.get(survey.id);
    if(!survey||!original||typeof survey.id!=='string'||!survey.id||seen.has(survey.id)||
      typeof survey.entryYearId!=='string'||!survey.entryYearId||cohorts.has(survey.entryYearId)||
      original.entryYearId!==survey.entryYearId||original.courseCount!==survey.courseCount||
      original.title!==survey.title||!isState(survey.status)||
      typeof survey.title!=='string'||!Number.isInteger(survey.courseCount)||survey.courseCount<1)return false;
    seen.add(survey.id);cohorts.add(survey.entryYearId);states.add(survey.status);
  }
  return observed.status==='MIXED'?states.size>1:states.size===1&&states.has(observed.status);
}

/** Never use a group summary unless it belongs to the selected saved plan. */
export function matchingDemandGroup<T extends { id: string }>(
  groupId: string | undefined, group: T | undefined,
): T | undefined {
  return groupId && group?.id === groupId ? group : undefined;
}

export function createDemandGroupLookup() {
  let active: AbortController | undefined;
  const cancel = () => {
    active?.abort();
    active = undefined;
  };
  return {
    cancel,
    async read<T extends { id: string }>(
      groupId: string, fetchGroup: (signal: AbortSignal) => Promise<T | undefined>,
    ): Promise<{ group: T | undefined } | undefined> {
      cancel();
      const controller = new AbortController();
      active = controller;
      let group: T | undefined;
      try { group = await fetchGroup(controller.signal); }
      catch { /* Surface a failed read only if this selection is still current. */ }
      if (active !== controller || controller.signal.aborted) return undefined;
      active = undefined;
      return { group: matchingDemandGroup(groupId, group) };
    },
  };
}
