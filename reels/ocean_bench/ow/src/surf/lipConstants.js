// The breaker lips' sizes, ranges and small helpers.
import { float, clamp, max, sqrt } from 'three/tsl';

export const TAU = Math.PI * 2;
export const NMAX = 4096;      // slots (crest points, ~1 m apart)
export const M = 22;           // vertices across the lip
export const MC = M - 1;       // and back along the sheet's inner face (the roof of the tube), tip to root
export const K = M + MC;       // vertices per column
export const DS = 1.0;         // crest point spacing (m)
export const RANGE = 150;      // lips within this distance of the camera, fading out over its last 40 m
export const FADE0 = 110;
// the lip is thrown once the crest's breaking intensity (shoreWaves.js) passes this: early,
// while the face is still clear (the surface's whitewater builds up from ~0.5)
export const ONSET = 0.1;
// Where the lips are drawn (BreakerLips.cover): each lip point marks the map nodes within
// COVER_R nodes of it (~4 m: the throw ahead of the crest, the roller behind it); the mark
// fades over COVER_TAU s once the lip is gone. The surface's whitewater on the main
// train's crests waits for the lip to land only where it is marked, and the surf bursts
// give way to the lips' own there: elsewhere (no lip traced, or beyond the lips' range)
// the breakers keep their bores and bursts. The window round the camera that the GPU
// sees: COVER_W x COVER_W nodes (~340 m at the island's 2.15 m cell, past RANGE).
export const COVER_R = 2;
export const COVER_TAU = 0.5;
export const COVER_W = 160;

export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Unpolarised Fresnel reflectance of water seen from air (as Ocean.js).
export const fresnelWater = (cosI) => {
  const n = 1.333;
  const c = clamp(cosI, 0.0, 1.0);
  const cosT = sqrt(max(float(1).sub(float(1).sub(c.mul(c)).div(n * n)), 0.0)).toVar();
  const rs = c.sub(cosT.mul(n)).div(c.add(cosT.mul(n)));
  const rp = c.mul(n).sub(cosT).div(c.mul(n).add(cosT));
  return rs.mul(rs).add(rp.mul(rp)).mul(0.5);
};
