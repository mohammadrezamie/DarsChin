import {describe, expect, it} from 'vitest';
import {createDemandGroupLookup, matchingDemandGroup} from '../src/utils/demand-group-lookup';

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
