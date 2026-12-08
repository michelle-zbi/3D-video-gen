// reelkit/shots.js — shot grammar shared by reels (first harvest: reels/thermo + foodcoma, 2026-11-25).
//   import {makeShotKit} from '/reelkit/shots.js';  const SK = makeShotKit(E);
// Timing (from timing.json + whisper words in E.WORDS):
//   SK.cutOf(shot)                 cut time of a shot (global s)          SK.lineEnd(shot)   line end, relative to its cut
//   SK.wordT(shot, /^WORD$/i, def, nth)  time of a spoken word, relative to the shot's cut (def if whisper missed it)
//   SK.sub(lt, [t1, t2..])         sub-cuts inside one line -> [n, lt since sub-cut]; also settles camfx (E.FX.sub)
//   SK.sm(x) smoothstep 0..1, SK.cl01(x)
//   SK.scriptCaptions(HI, {map})   caption words = the script's own words where whisper heard the same count (keeps spelling,
//                                  numbers through map, e.g. {'SEVENTY-TWO': '72°'}); sets w.y = HI.test(w) and FX.kicks
// Camera grammar (all pure functions of the arguments):
//   SK.insert(p, {dist, yaw, up, f, push, fov, look})  prop insert: camera dist from world point p at yaw (0 = from +z), pushing in by push*f
//   SK.topDown(c, {h, f, push, rot, fov})              straight-down overhead on world point c (couples in bed, floor plans), slow push
//   SK.twoShot(a, b, {dist, yaw, up, f, push, fov})    frame two characters' heads side by side from the front
//   SK.orbit(c, {r, h, a0, a1, f, fov, look})          slow orbit around a world point from angle a0 to a1
import {cutTime} from './timing.mjs';
export function makeShotKit(E) {
  const {V, cam, hp, FX} = E;
  const cl01 = x => Math.min(1, Math.max(0, x));
  const sm = x => {
    x = cl01(x);
    return x * x * (3 - 2 * x);
  };
  const cutOf = n => {
    const l = E.SH[n];
    return l ? cutTime(E.timing.lines, l.i) : 0;
  };
  const lineEnd = n => {
    const l = E.SH[n];
    return l.end - cutOf(n);
  };
  const wordT = (shot, re, def = 0.5, nth = 0) => {
    const l = E.SH[shot];
    if (!l) return def;
    const ws = E.WORDS.filter(w => w.s >= l.start - 0.2 && w.s <= l.end + 0.05 && re.test(w.w));
    return ws[nth] ? ws[nth].s - cutOf(shot) : def;
  };
  const sub = (lt, ts) => {
    let n = 0;
    for (const t of ts) if (lt >= t) n++;
    const t0 = n ? ts[n - 1] : 0;
    if (n) FX.sub(lt - t0);
    return [n, lt - t0];
  };
  function scriptCaptions(HI, {map = {}} = {}) {
    const Wd = E.WORDS;
    for (const l of E.timing.lines) {
      const toks = l.text.replace(/["“”]/g, '').split(/\s+/).filter(Boolean);
      const ix = [];
      Wd.forEach((w, i) => {
        if (w.s >= l.start - 0.12 && w.s < l.end + 0.05) ix.push(i);
      });
      if (ix.length === toks.length)
        ix.forEach((wi, k) => {
          Wd[wi].w = toks[k].replace(/[.,!?;:]+$/, '').toUpperCase();
        });
    }
    for (const w of Wd) {
      w.w = w.w
        .replace(/^["“]|["”]$/g, '')
        .replace(/[.,!?;:]+$/, '')
        .toUpperCase();
      if (map[w.w] !== undefined) w.w = map[w.w];
      w.y = HI.test(w.w);
    }
    FX.kicks = Wd.filter(w => w.y).map(w => w.s - E.LEAD);
    return Wd;
  }
  function insert(p, {dist = 3, yaw = 0, up = 0.4, f = 0, push = 0.25, fov = 50, look = null} = {}) {
    const d = dist * (1 - push * sm(f));
    cam(V(p.x + Math.sin(yaw) * d, p.y + up, p.z + Math.cos(yaw) * d), look || p, fov);
  }
  function topDown(c, {h = 14, f = 0, push = 0.15, rot = 0, fov = 55} = {}) {
    const y = c.y + h * (1 - push * sm(f));
    E.camera.up.set(Math.sin(rot), 0, -Math.cos(rot));
    cam(V(c.x, y, c.z + 0.001), c, fov);
  }
  function twoShot(a, b, {dist = 9, yaw = 0, up = 0.3, f = 0, push = 0.15, fov = 55, dy = 0} = {}) {
    const m = hp(a).add(hp(b)).multiplyScalar(0.5);
    m.y += dy;
    const d = dist * (1 - push * sm(f));
    cam(V(m.x + Math.sin(yaw) * d, m.y + up, m.z + Math.cos(yaw) * d), m, fov);
  }
  function orbit(c, {r = 10, h = 3, a0 = -0.3, a1 = 0.3, f = 0, fov = 55, look = null} = {}) {
    const a = a0 + (a1 - a0) * sm(f);
    cam(V(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r), look || c, fov);
  }
  return {cl01, sm, cutOf, lineEnd, wordT, sub, scriptCaptions, insert, topDown, twoShot, orbit};
}
