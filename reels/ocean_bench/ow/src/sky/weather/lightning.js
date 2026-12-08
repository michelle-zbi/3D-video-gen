import * as THREE from 'three/webgpu';
import { length } from 'three/tsl';

// Lightning: a strike and its bolt's geometry (Weather.strikeNow, buildBolt), called with
// `this` the Weather.

// A cloud-to-ground flash 1.5-8 km away (uniform in area), half of them in front of
// the camera so their channel shows.
export function strikeNow(camera) {
  const p = this.params, rand = this.rand;
  const n = 2 + Math.floor(rand() * 3);
  const pulses = [];
  let t = 0;
  for (let i = 0; i < n; i++) { pulses.push([t, i === 0 ? 1 : 0.3 + rand() * 0.4]); t += 0.04 + rand() * 0.11; }
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  const az = rand() < 0.5 ? Math.atan2(fwd.z, fwd.x) + (rand() - 0.5) * 1.2 : rand() * Math.PI * 2;
  const dist = Math.sqrt(1500 ** 2 + rand() * (8000 ** 2 - 1500 ** 2));
  const x = camera.position.x + Math.cos(az) * dist, z = camera.position.z + Math.sin(az) * dist;
  const length = this.buildBolt(x, z, this.sky.uniforms.uCloudBase.value);
  this.strike = { t: 0, pulses, x, z, length };
  this.nextStrike = (4 + rand() * 10) / p.lightning;
}

// A stepped-leader channel from the cloud base to the sea: a random walk of ~30 m steps
// with a downward drift, plus a few branches that die out.
export function buildBolt(x, z, base) {
  const rand = this.rand, pts = [];
  let total = 0;
  const walk = (x0, y0, z0, yEnd, steps, spread) => {
    let px = x0, py = y0, pz = z0;
    for (let i = 0; i < steps && py > yEnd; i++) {
      const nx = px + (rand() - 0.5) * spread, nz = pz + (rand() - 0.5) * spread;
      const ny = py - (base / steps) * (0.5 + rand());
      const y1 = Math.max(ny, yEnd);
      pts.push(px, py, pz, nx, y1, nz);
      total += Math.hypot(nx - px, y1 - py, nz - pz);
      if (rand() < 0.08 && y1 > base * 0.3) branches.push([nx, y1, nz]);
      px = nx; py = y1; pz = nz;
    }
  };
  const branches = [];
  walk(x, base, z, 0, 40, 60);
  for (const [bx, by, bz] of branches.slice(0, 5)) walk(bx, by, bz, by - base * (0.15 + rand() * 0.25), 10, 70);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  this.bolt.geometry.dispose();
  this.bolt.geometry = g;
  return total;
}
