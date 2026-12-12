// reelkit/look/subject_rules.mjs — thresholds and verdicts for the subject check (browser: look/subject.js, node: subject_check.mjs)
export const DEFAULTS = {
  share: [0.0015, 0.006], // [fail below, warn below] (a 60 px button at 1080x1920 is 0.14%)
  occl: [0.45, 0.2], // [fail above, warn above]
  off: [0.6, 0.3],
  closeup: 0.08, // above this frame share a cropped subject is a close-up: no out-of-frame problem
  contrast: 10, // warn below (dE)
  caption: 0.5 // warn above
};

/** Verdict for one measured subject: {level: 'pass'|'warn'|'fail', problems: [{level, what, fix}]}. Shared by the CLI. */
export function judge(s) {
  const t = {...DEFAULTS, ...s.opts},
    two = v => (Array.isArray(v) ? v : [v, v]),
    P = [],
    pct = v => (v * 100).toFixed(v > 0 && v < 0.01 ? 2 : 0) + '%',
    behind = () => s.blockers.map(b => `${b.name} (${pct(b.part)})`).join(', '),
    add = (level, what, fix) => P.push({level, what, fix});
  if (!s.share) {
    if (s.occluded === null) add('fail', 'not in frame', 'aim the camera at it');
    else add('fail', 'completely hidden' + (behind() ? ` behind ${behind()}` : ''), 'move/shrink the blocker or orbit the camera');
  } else {
    const [sf, sw] = two(t.share),
      [of, ow] = two(t.occl),
      [ff, fw] = two(t.off);
    if (s.share < sw)
      add(
        s.share < sf ? 'fail' : 'warn',
        `small: ${pct(s.share)} of the frame`,
        'cut to an insert close-up, push in, or scale the prop up'
      );
    if (s.occluded > ow) {
      const b = behind();
      add(
        s.occluded > of ? 'fail' : 'warn',
        `${pct(s.occluded)} hidden` + (b ? ` behind ${b}` : ''),
        'move/shrink the blocker or orbit the camera'
      );
    }
    if (s.off !== null && s.off > fw && s.share < t.closeup && !(s.occluded > of))
      add(s.off > ff ? 'fail' : 'warn', `${pct(s.off)} of its box is out of frame`, 're-aim or pull back');
    if (s.contrast !== null && s.contrast < t.contrast)
      add(
        'warn',
        `blends into the background (edge dE ${s.contrast})`,
        'E.outline(it) at build time, a rim light, or a contrasting backdrop'
      );
    if (s.caption > t.caption) add('warn', `${pct(s.caption)} under the caption`, 'frame it above or below the caption line');
  }
  return {level: P.some(p => p.level === 'fail') ? 'fail' : P.length ? 'warn' : 'pass', problems: P};
}
