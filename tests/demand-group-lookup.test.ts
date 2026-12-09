import {describe, expect, it} from 'vitest';
import {createDemandGroupLookup, matchingDemandGroup, matchesDemandGroupRead, type DemandGroupSummary} from '../src/utils/demand-group-lookup';

describe('the selected multi-cohort group owns its lifecycle controls', () => {
  it('only accepts a summary for the exact saved group identity', () => {
    expect(matchingDemandGroup(undefined, {id:'group-A'})).toBeUndefined();
    expect(matchingDemandGroup('group-B', {id:'group-A'})).toBeUndefined();
    expect(matchingDemandGroup('group-B', {id:'group-B'})).toEqual({id:'group-B'});
  });

  it('ignores a delayed response even when transport delivers it after abort', async () => {
    const lookup = createDemandGroupLookup();
    let finish!: (group: {id:string}) => void;
    let firstSignal!: AbortSignal;
    const first = lookup.read('group-A', signal => {
      firstSignal = signal;
      return new Promise<{id:string}>(resolve => { finish = resolve; });
    });
    const latest = lookup.read('group-B', async () => ({id:'group-B'}));
    expect(firstSignal.aborted).toBe(true);
    expect(await latest).toEqual({group:{id:'group-B'}});
    finish({id:'group-A'});
    expect(await first).toBeUndefined();
  });

  it('distinguishes cancel or unmount from an active failed or misdirected read', async () => {
    const lookup = createDemandGroupLookup();
    const inFlight = lookup.read('group-A', async () => ({id:'group-A'}));
    lookup.cancel();
    expect(await inFlight).toBeUndefined();
    expect(await lookup.read('group-B', async () => ({id:'group-A'}))).toEqual({group:undefined});
    expect(await lookup.read('group-B', async () => { throw Error('offline'); })).toEqual({group:undefined});
  });
});

describe('a lifecycle write needs a fresh read of the same cohort forms',()=>{
  const draft:DemandGroupSummary={
    id:'group-A',title:'Synthetic group',status:'DRAFT',surveys:[
      {id:'survey-A',entryYearId:'cohort-A',status:'DRAFT',title:'Cohort A',courseCount:2},
      {id:'survey-B',entryYearId:'cohort-B',status:'DRAFT',title:'Cohort B',courseCount:1},
    ],
  };
  const open:DemandGroupSummary={...draft,status:'OPEN',surveys:draft.surveys.map(s=>({...s,status:'OPEN'}))};

  it('accepts a coherent fresh outcome regardless of membership display order',()=>{
    expect(matchesDemandGroupRead(draft,draft)).toBe(true);
    expect(matchesDemandGroupRead(draft,{...open,surveys:[...open.surveys].reverse()})).toBe(true);
  });

  it('rejects different groups, missing, duplicate or replaced members and changes of cohort',()=>{
    for(const observed of [
      undefined,{...open,id:'group-B'},{...open,surveys:[open.surveys[0]]},
      {...open,surveys:[open.surveys[0],open.surveys[0]]},
      {...open,surveys:[open.surveys[0],{...open.surveys[1],id:'survey-C'}]},
      {...open,surveys:[open.surveys[0],{...open.surveys[1],entryYearId:'cohort-C'}]},
    ])expect(matchesDemandGroupRead(draft,observed)).toBe(false);
  });

  it('rejects altered names or course counts during a status-only change',()=>{
    for(const observed of [
      {...open,title:'Different group name'},
      {...open,surveys:[open.surveys[0],{...open.surveys[1],title:'Different cohort title'}]},
      {...open,surveys:[open.surveys[0],{...open.surveys[1],courseCount:2}]},
    ])expect(matchesDemandGroupRead(draft,observed)).toBe(false);
  });

  it('only accepts an aggregate state that agrees with all the member statuses',()=>{
    const split=[open.surveys[0],draft.surveys[1]];
    expect(matchesDemandGroupRead(draft,{...open,surveys:split})).toBe(false);
    expect(matchesDemandGroupRead(draft,{...open,status:'MIXED',surveys:split})).toBe(true);
    expect(matchesDemandGroupRead(draft,{...open,status:'MIXED'})).toBe(false);
  });
});
