// Shared TSL building blocks: the WebGPU port of glsl.js. Each GLSL chunk becomes a
// factory that closes over the uniforms it reads (Sky.uniforms, seabedUniforms()), so
// the sky dome, the water surface, the seabed and the underwater backdrop compile the
// same functions. TSL compiles them to WGSL on WebGPU and to GLSL on the WebGL 2
// fallback.
//
// Functions with a WGSL/GLSL function of their own (setLayout) must be pure: three.js
// caches those per backend, so a uniform or texture used inside one would only be bound
// for the first material that compiles it. They take the uniforms as parameters; the
// rest are inline Fns.

import { float, vec2, smoothstep } from 'three/tsl';

export const PI = Math.PI;
export const G = 9.81;

// complex multiply, and multiply by i
export const cmul = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)));
export const cmulI = (z) => vec2(z.y.negate(), z.x);

// smoothstep with the edges swapped (falls from 1 to 0): GLSL leaves edge0 > edge1
// undefined and some WGSL backends clamp it, so spell it out.
export const smoothstepDown = (e0, e1, x) => float(1).sub(smoothstep(e1, e0, x));

// The 2-D rotation the GLSL used to break up tile repeats: mat2(0.8, -0.6, 0.6, 0.8) * p.
export const rot = (p) => vec2(p.x.mul(0.8).add(p.y.mul(0.6)), p.x.mul(-0.6).add(p.y.mul(0.8)));
