// reelkit/timing.mjs — the one definition of reel timing, shared by the engine (browser) and the node tools.
// A reel's timing.json: {total, lines: [{shot, text, start, end}]} (start/end = when the line is spoken).
// A shot is on screen from its CUT to the next cut. The cut leads the line by CUT_LEAD so the picture changes just
// before the word lands; the first shot starts at 0. Python mirror: reelkit/timing.py (same rule, same names).
export const CUT_LEAD = 0.08;
export const cutTime = (lines, i) => (i === 0 ? 0 : lines[i].start - CUT_LEAD);
export const cutTimes = lines => lines.map((_, i) => cutTime(lines, i));
/** Index of the shot on screen at time T. */
export function shotIndex(lines, T) {
  let idx = 0;
  for (let i = 0; i < lines.length; i++) if (T >= cutTime(lines, i)) idx = i;
  return idx;
}
/** {idx, ln, lt (seconds since the cut), f (0..1 through the shot), end (next cut)} at time T. */
export function shotAt(timing, T) {
  const L = timing.lines,
    idx = shotIndex(L, T),
    ln = L[idx],
    c = cutTime(L, idx),
    end = idx + 1 < L.length ? cutTime(L, idx + 1) : timing.total,
    lt = T - c;
  return {idx, ln, lt, f: Math.min(1, lt / (end - c)), end};
}
