type RankedEntry<T> = { value: T; order: number };

/** Keep the same stable prefix as sorting every candidate, without retaining a full layer. */
export function createRankedFrontier<T>(capacity: number, compareValue: (a: T, b: T) => number) {
  const best: RankedEntry<T>[] = [];
  let seen = 0;
  let heap = false;
  const compare = (a: RankedEntry<T>, b: RankedEntry<T>) => compareValue(a.value, b.value) || a.order - b.order;
  function siftDown(from: number) {
    for (let parent = from; ; ) {
      const left = parent * 2 + 1;
      if (left >= best.length) return;
      const right = left + 1;
      const worst = right < best.length && compare(best[right], best[left]) > 0 ? right : left;
      if (compare(best[worst], best[parent]) <= 0) return;
      [best[parent], best[worst]] = [best[worst], best[parent]];
      parent = worst;
    }
  }
  return {
    add(value: T) {
      const order = seen++;
      if (capacity === 0) return;
      if (best.length < capacity) {
        best.push({ value, order });
        return;
      }
      // Pay for a heap only when the layer actually needs pruning.
      if (!heap) {
        for (let i = (best.length >> 1) - 1; i >= 0; i--) siftDown(i);
        heap = true;
      }
      if (compareValue(value, best[0].value) >= 0) return;
      best[0] = { value, order };
      siftDown(0);
    },
    finish() {
      return { values: best.sort(compare).map(entry => entry.value), pruned: seen > capacity };
    },
  };
}
