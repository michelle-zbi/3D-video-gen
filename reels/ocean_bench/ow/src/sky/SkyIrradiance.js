import * as THREE from 'three/webgpu';
import { Fn, float, vec3, vec4, cos, sin } from 'three/tsl';

// The sky's downwelling diffuse irradiance on a horizontal surface, E_d,sky = ∫ L cos θ dω
// over the upper hemisphere, measured from the sky's own cube map (atmosphere and clouds,
// no sun disc: Sky.js), so the light the water body and the ground get from the sky is the
// same sky they mirror. Midpoint quadrature, 12 zenith rings x 24 azimuths, into a 1x1
// float target read back without stalling (once per sky rebuild).
const RINGS = 12, SECTORS = 24;

export class SkyIrradiance {
  constructor(sky) {
    this.rt = new THREE.RenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false });
    const cube = sky.uniforms.tSkyCube;
    const m = new THREE.NodeMaterial();
    m.fragmentNode = Fn(() => {
      let e = vec3(0);
      const dT = Math.PI / 2 / RINGS, dP = (2 * Math.PI) / SECTORS;
      for (let i = 0; i < RINGS; i++) {
        const th = (i + 0.5) * dT;
        const w = Math.cos(th) * Math.sin(th) * dT * dP;
        let ring = vec3(0);
        for (let j = 0; j < SECTORS; j++) {
          const ph = (j + 0.5) * dP;
          ring = ring.add(cube.sample(vec3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph))).level(0).rgb);
        }
        e = e.add(ring.mul(w));
      }
      return vec4(e, 1.0);
    })();
    m.depthTest = m.depthWrite = false;
    this.quad = new THREE.QuadMesh(m);
    this.value = null;      // [r, g, b], scene units
    this.pending = null;
  }

  // Measure now; resolves to [r, g, b].
  measure(renderer) {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(prev);
    this.pending = renderer.readRenderTargetPixelsAsync(this.rt, 0, 0, 1, 1).then((px) => {
      this.value = [px[0], px[1], px[2]];
      this.pending = null;
      return this.value;
    });
    return this.pending;
  }
}
