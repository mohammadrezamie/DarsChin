export const CLASS_BLOCK_LABEL_HEIGHT = 35;
const MIN_PADDED_BLOCK_HEIGHT = 16;

/** Never paint outside the allotted minute interval, even below one pixel. */
export function timetableBlock({ top, height }: { top: number; height: number }) {
  const padded = height >= MIN_PADDED_BLOCK_HEIGHT;
  const inset = padded ? 1 : 0;
  return { className: padded ? 'border p-1.5' : 'border-0 p-0', top: top + inset, height: height - 2 * inset };
}
