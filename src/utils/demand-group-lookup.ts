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
