// Shared GLSL chunks.

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const COMPLEX = /* glsl */ `
const float PI = 3.14159265359;
const float G = 9.81;
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cmulI(vec2 z) { return vec2(-z.y, z.x); }
`;

// Analytic sky shared by the sky dome, the water reflections and the seabed.
// Uniforms come from Sky.uniforms.
export const SKY = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uSunIntensity;
uniform float uStars;
uniform float uSunDisc;
uniform float uCloudCover;
uniform float uCloudTime;
uniform float uFlash;     // lightning (Weather.js), 0 most of the time
uniform float uSeaFog;    // sea fog density at sea level (1/m), 0 = none
uniform float uSeaFogH;   // its scale height (m)

float skyHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// Sky radiance without the sun disc (used for reflections; the sun is added analytically).
vec3 skyColor(vec3 d) {
  float y = d.y;
  float up = max(y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(up, 0.45));
  // darken slightly below the horizon so reflections of grazing rays stay sane
  c = mix(c, uHorizon * 0.75, smoothstep(0.0, -0.25, y));
  float mu = max(dot(d, uSunDir), 0.0);
  // Mie-ish forward glow around the sun, stronger near the horizon
  float horizonBoost = 1.0 + 2.0 * (1.0 - smoothstep(0.0, 0.35, uSunDir.y));
  c += uSunColor * uSunIntensity * (0.06 * pow(mu, 6.0) + 0.25 * pow(mu, 64.0)) * horizonBoost;
  // lightning lights the whole sky from inside the cloud deck
  c += uFlash * vec3(0.55, 0.6, 0.8) * (0.35 + 0.65 * up);
  if (uStars > 0.0 && y > 0.0) {
    vec3 cell = floor(d * 380.0);
    float h = skyHash(cell);
    float star = step(0.9975, h) * (0.5 + 0.5 * sin(h * 900.0));
    c += vec3(star) * uStars * smoothstep(0.0, 0.2, y);
  }
  return c;
}

// ---- sea fog ----
// Fog whose density falls off exponentially with height above the sea (advection fog
// lies in a layer tens of metres thick). Optical depth along a ray is integrated in
// closed form. The fog scatters skylight, and toward the sun it glows (forward
// scattering), so looking into the sun the fog is bright and away from it grey.
vec3 fogInscatter(vec3 dir) {
  vec3 L = normalize(uSunDir);
  float mu = max(dot(dir, L), 0.0);
  float sunUp = smoothstep(-0.05, 0.2, L.y);
  vec3 grey = mix(uHorizon, vec3(dot(uHorizon, vec3(0.333))), 0.45);
  return grey * 0.95 + uSunColor * uSunIntensity * sunUp * (0.015 + 0.1 * pow(mu, 8.0))
       + uFlash * vec3(0.5, 0.55, 0.7);
}
float seaFogDepth(vec3 ro, vec3 p) {
  if (uSeaFog <= 0.0) return 0.0;
  vec3 d = p - ro;
  float len = length(d);
  float H = uSeaFogH;
  float y0 = max(ro.y, 0.0), y1 = max(p.y, 0.0);
  float dy = y1 - y0;
  float e0 = exp(-y0 / H);
  float od = abs(dy) < 0.01 ? e0 * len : len * H * (e0 - exp(-y1 / H)) / dy;
  return uSeaFog * od;
}
// For a ray that never ends (the sky).
float seaFogDepthInf(vec3 ro, vec3 dir) {
  if (uSeaFog <= 0.0) return 0.0;
  float y0 = max(ro.y, 0.0);
  return uSeaFog * uSeaFogH * exp(-y0 / uSeaFogH) / max(dir.y, 0.0025);
}
vec3 seaFog(vec3 col, vec3 ro, vec3 p) {
  float od = seaFogDepth(ro, p);
  return od > 0.0 ? mix(col, fogInscatter(normalize(p - ro)), 1.0 - exp(-od)) : col;
}
vec3 seaFogSky(vec3 col, vec3 ro, vec3 dir) {
  float od = seaFogDepthInf(ro, dir);
  return od > 0.0 ? mix(col, fogInscatter(dir), 1.0 - exp(-od)) : col;
}

// ---- cumulus clouds ----
// A layer of fair-weather cumulus at 1.5 km. Its density is a domain-warped value-noise
// fbm cut at a level set by the coverage. Each point is lit by the sun through the cloud
// between it and the sun (one extra density sample offset toward the sun, Beer-Lambert),
// plus sky light that is weaker inside thick cloud, so tops and sunward edges are bright,
// bases are dark, and thin edges seen against the sun glow (Henyey-Greenstein forward
// scattering, the silver lining). Far clouds fade into the horizon haze.
const float CLOUD_H = 1500.0;
float cHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float cNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cFbm(vec2 p, int oct) {
  float v = 0.0, a = 0.5;
  const mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    v += a * cNoise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
float cloudDensity(vec2 xz, int oct) {
  vec2 p = xz / 1400.0 + vec2(uCloudTime * 0.003, uCloudTime * 0.001);
  // heaps: a low-frequency field decides where the clouds are, detail erodes their edges
  float heap = cFbm(p * 0.7 + 7.3, 3);
  vec2 w = vec2(cFbm(p * 1.3 + 3.1, 3), cFbm(p * 1.3 - 1.7, 3));
  float detail = cFbm(p * 2.6 + w * 0.9, oct);
  float n = heap * 0.62 + detail * 0.5;
  float t = mix(0.72, 0.36, uCloudCover);
  float d = clamp((n - t) / 0.16, 0.0, 1.0);
  return d * d * (3.0 - 2.0 * d);
}
// Sky behind plus clouds over it, for a ray from world position o in direction d.
// oct is the noise detail (fewer octaves for reflections).
vec4 cloudsAt(vec3 o, vec3 d, int oct) {
  if (uCloudCover < 0.01 || d.y < 0.005) return vec4(0.0);
  float t = (CLOUD_H - o.y) / d.y;
  vec2 xz = o.xz + d.xz * t;
  float dens = cloudDensity(xz, oct);
  if (dens < 0.003) return vec4(0.0);
  vec3 L = normalize(uSunDir);
  float sunUp = smoothstep(-0.08, 0.1, L.y);
  // optical depth toward the sun: sample the layer a little way sunward
  vec2 toSun = normalize(L.xz + 1e-4) * (1.0 - L.y * 0.6);
  float dl = cloudDensity(xz + toSun * 180.0, max(oct - 2, 2)) + cloudDensity(xz + toSun * 480.0, 2);
  float light = exp(-1.6 * (dl * 0.6 + dens * 0.35));
  float mu = dot(d, L);
  float g = 0.65;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
  vec3 sun = uSunColor * uSunIntensity * sunUp;
  // light from the sky around a cloud is whiter than the blue overhead
  vec3 skyAmb = mix(uHorizon, vec3(dot(uHorizon, vec3(0.333))), 0.5) * 1.2 + uZenith * 0.3;
  vec3 col = skyAmb * (1.1 - 0.55 * dens)
           + sun * (light * 0.3 + 0.9 * hg * light * (1.0 - 0.8 * dens));
  // near sunset the light arrives almost horizontally, under the cloud deck: the bases
  // facing the sun glow warm, those facing away stay in the blue shadow
  float low = 1.0 - smoothstep(0.02, 0.25, L.y);
  vec2 dh = normalize(d.xz + 1e-5), lh = normalize(L.xz + 1e-5);
  col += sun * low * 0.22 * pow(0.5 + 0.5 * dot(dh, lh), 3.0) * (0.4 + 0.6 * dens);
  col = mix(col, col * vec3(0.7, 0.75, 0.95), low * (1.0 - light) * 0.5);
  // distance haze toward the horizon
  float far = 1.0 - exp(-t / 22000.0);
  col = mix(col, skyColor(normalize(vec3(d.x, 0.02, d.z))), far * 0.85);
  col += uFlash * vec3(0.8, 0.85, 1.0) * (0.6 + 1.2 * dens);
  float a = dens * smoothstep(0.005, 0.08, d.y);
  return vec4(col, a);
}
vec3 skyClouds(vec3 o, vec3 d, int oct) {
  vec4 c = cloudsAt(o, d, oct);
  return mix(skyColor(d), c.rgb, c.a);
}

vec3 skyWithSun(vec3 d) {
  vec3 c = skyColor(d);
  float mu = dot(d, uSunDir);
  float disc = smoothstep(uSunDisc - 0.00004, uSunDisc, mu);
  c += uSunColor * uSunIntensity * disc * 40.0;
  vec4 cl = cloudsAt(cameraPosition, d, 6);
  return mix(c, cl.rgb, cl.a);
}
`;

// Light shafts: march along the view ray; at each sample, follow the refracted sun
// ray back up to the surface and read the (blurred) caustics there. Bright where
// the surface focuses light, dark where it spreads it. Requires SKY and SEABED chunks.
export const UW_SHAFTS = /* glsl */ `
uniform float uShafts;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float shaftLight(vec3 ro, vec3 p) {
  vec3 Tsun = refract(-normalize(uSunDir), vec3(0.0, 1.0, 0.0), 1.0 / 1.333);
  if (Tsun.y > -0.05) return 0.0;
  vec3 dir = p - ro;
  float len = min(length(dir), 45.0);
  dir = normalize(dir);
  float dither = ign(gl_FragCoord.xy);
  float acc = 0.0;
  for (int i = 0; i < 14; i++) {
    float t = (float(i) + dither) / 14.0 * len;
    vec3 q = ro + dir * t;
    if (q.y > 0.0) continue;
    float s = q.y / Tsun.y;
    vec2 xz = q.xz - Tsun.xz * s;
    float c = textureLod(uCaustics, xz / uCausticL, 3.0).r;
    vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * xz;
    c = min(c, textureLod(uCaustics, r / (uCausticL * 1.07) + 0.37, 3.0).r);
    acc += max(c - 0.55, 0.0) * exp(-s * 0.09) * exp(-t * 0.045);
  }
  float phase = 0.25 + 2.0 * pow(max(dot(dir, -Tsun), 0.0), 5.0);
  return acc / 14.0 * phase * uShafts;
}
`;

// Shoreline and interaction terms shared by the water surface, the buoyancy probe,
// the wake simulation and the terrain. Uniforms come from surfaceUniforms() in Ocean.js.
//   uTerrain  r: ground height (m, 0 = still-water level), g: distance to the shoreline (m, + offshore)
//   uSwe      shallow-water simulation near the beach (Surf.js)
//             r: water depth (m), g: wetness of the sand, b: foam, a: surface height (m)
//   uWake     r: free wake waves (m, the hull's own dip excluded), gb: (aeration + 0.05) x wake
//             direction as a doubled angle (cos 2θ, sin 2θ), a: all wake/splash foam (Wakes.js)
export const SHORE = /* glsl */ `
uniform sampler2D uTerrain;
uniform vec4 uTerrainRect;
uniform float uShore;
uniform sampler2D uSwe;
uniform vec4 uSweRect;
uniform float uSweOn;
uniform float uSweN;
uniform sampler2D uSweVel;
uniform float uSweTime;
uniform sampler2D uWake;
uniform vec4 uWakeRect;
uniform float uWakeOn;

vec2 terrainAt(vec2 xz) {
  if (uShore < 0.5) return vec2(-1000.0, 1000.0);
  return textureLod(uTerrain, (xz - uTerrainRect.xy) / uTerrainRect.zw, 0.0).rg;
}

// Wind waves only give way to the simulated swell in the last few metres of depth,
// where they are depth-limited (H < ~0.8 d) and broken up by the surf.
float waveScale(float depth) {
  return mix(0.3, 1.0, smoothstep(0.4, 3.0, depth)) * smoothstep(-0.2, 0.9, depth);
}

// The simulation is stored in a float texture, filtered by hand (float linear
// filtering is optional in WebGL 2).
float sweFade(vec2 xz) {
  if (uSweOn < 0.5) return 0.0;
  vec2 uv = (xz - uSweRect.xy) / uSweRect.zw;
  vec2 e = min(uv, 1.0 - uv);
  return smoothstep(0.0, 0.04, min(e.x, e.y));
}
vec4 sweAt(vec2 xz) {
  vec2 g = (xz - uSweRect.xy) / uSweRect.zw * uSweN - 0.5;
  ivec2 i = ivec2(floor(g));
  vec2 f = g - floor(g);
  ivec2 hi = ivec2(int(uSweN) - 1);
  vec4 a = texelFetch(uSwe, clamp(i, ivec2(0), hi), 0);
  vec4 b = texelFetch(uSwe, clamp(i + ivec2(1, 0), ivec2(0), hi), 0);
  vec4 c = texelFetch(uSwe, clamp(i + ivec2(0, 1), ivec2(0), hi), 0);
  vec4 d = texelFetch(uSwe, clamp(i + ivec2(1, 1), ivec2(0), hi), 0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Smooth sample of the simulation from one 4×4 block of texels: the state filtered
// with a cubic B-spline (so thresholded foam has no bilinear diamonds), and the
// gradient of the surface height (central differences, interpolated bilinearly, so the
// shading of the bores is continuous across cells).
vec4 sweBspline(float t) {
  float u = 1.0 - t;
  return vec4(u * u * u, 4.0 - 6.0 * t * t + 3.0 * t * t * t, 4.0 - 6.0 * u * u + 3.0 * u * u * u, t * t * t) / 6.0;
}
vec4 sweSmooth(vec2 xz, out vec2 grad) {
  vec2 g = (xz - uSweRect.xy) / uSweRect.zw * uSweN - 0.5;
  ivec2 i = ivec2(floor(g)) - 1;
  vec2 f = g - floor(g);
  ivec2 hi = ivec2(int(uSweN) - 1);
  vec4 t[16];
  for (int y = 0; y < 4; y++)
    for (int x = 0; x < 4; x++) t[y * 4 + x] = texelFetch(uSwe, clamp(i + ivec2(x, y), ivec2(0), hi), 0);
  vec4 wx = sweBspline(f.x), wy = sweBspline(f.y);
  vec4 s = vec4(0.0);
  for (int y = 0; y < 4; y++)
    s += (t[y * 4] * wx.x + t[y * 4 + 1] * wx.y + t[y * 4 + 2] * wx.z + t[y * 4 + 3] * wx.w) * wy[y];
  float k = 0.5 * uSweN / uSweRect.z;
  vec2 g5 = vec2(t[6].a - t[4].a, t[9].a - t[1].a), g6 = vec2(t[7].a - t[5].a, t[10].a - t[2].a);
  vec2 g9 = vec2(t[10].a - t[8].a, t[13].a - t[5].a), g10 = vec2(t[11].a - t[9].a, t[14].a - t[6].a);
  grad = mix(mix(g5, g6, f.x), mix(g9, g10, f.x), f.y) * k;
  return s;
}

// Simulated swell and surf: (surface height, foam). Where the sand is dry the surface
// is tucked just under it, so the water's edge is wherever the simulation puts it.
vec2 surfAt(vec2 xz, vec2 tr) {
  float fade = sweFade(xz);
  if (fade <= 0.0) return vec2(0.0);
  vec2 grad;
  vec4 s = sweSmooth(xz, grad);   // B-spline, so a bore front doesn't stair-step across the grid
  // the tuck under dry sand, and the froth that rides on a breaking front
  float h = s.a - 0.2 * (1.0 - smoothstep(0.0, 0.3, s.r)) + 0.15 * smoothstep(0.75, 1.15, s.b) * smoothstep(0.1, 0.4, s.r);
  if (s.r < 0.002) h = min(h, 0.0);
  return vec2(h, s.b) * fade;
}
// The same for shading: (foam, depth), and the slope of the simulated surface.
vec2 surfShade(vec2 xz, out vec2 slope) {
  slope = vec2(0.0);
  float fade = sweFade(xz);
  if (fade <= 0.0) return vec2(0.0);
  vec4 s = sweSmooth(xz, slope);
  slope *= fade;
  return vec2(s.b, s.r) * fade;
}
vec4 wakeAt(vec2 xz) {
  if (uWakeOn < 0.5) return vec4(0.0);
  vec2 uv = (xz - uWakeRect.xy) / uWakeRect.zw;
  vec2 edge = min(uv, 1.0 - uv);
  if (min(edge.x, edge.y) < 0.0) return vec4(0.0);
  return textureLod(uWake, uv, 0.0) * smoothstep(0.0, 0.04, min(edge.x, edge.y));
}

// Water velocity from the simulation (m/s, x and z), averaged from the cell faces.
vec2 flowAt(vec2 xz) {
  vec2 g = (xz - uSweRect.xy) / uSweRect.zw * uSweN - 0.5;
  ivec2 i = ivec2(floor(g));
  vec2 f = g - floor(g);
  ivec2 hi = ivec2(int(uSweN) - 1);
  vec2 a = texelFetch(uSweVel, clamp(i, ivec2(0), hi), 0).rg;
  vec2 b = texelFetch(uSweVel, clamp(i + ivec2(1, 0), ivec2(0), hi), 0).rg;
  vec2 c = texelFetch(uSweVel, clamp(i + ivec2(0, 1), ivec2(0), hi), 0).rg;
  vec2 d = texelFetch(uSweVel, clamp(i + ivec2(1, 1), ivec2(0), hi), 0).rg;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Foam texture that moves with the water and is drawn out into streaks along it.
// Line-integral convolution of a noise texture along the flow (streaks), carried by the
// flow with two staggered phases of texture advection (it drifts with the water and
// never stretches without bound). Returns (lace 0..1, fine bubbles 0..1).
float licNoise(sampler2D tex, vec2 p, vec2 dir, float len) {
  float s = 0.0;
  // two lookups at unrelated scales and angles so the noise texture's lattice never shows
  for (int k = 0; k < 5; k++) {
    vec2 q = p + dir * (float(k) - 2.0) * len;
    s += texture(tex, q * 0.23).r * 0.55 + texture(tex, mat2(0.8, -0.6, 0.6, 0.8) * q * 0.41 + 0.37).r * 0.45;
  }
  return s * 0.2;
}
vec2 foamPattern(sampler2D tex, vec2 xz, vec2 vel, float detail, float time) {
  float sp = length(vel);
  vec2 dir = sp > 0.05 ? vel / sp : vec2(0.0, 1.0);
  float len = 0.25 + 1.1 * smoothstep(0.1, 1.5, sp);
  const float T = 3.0;
  float ph0 = fract(time / T), ph1 = fract(time / T + 0.5);
  vec2 p0 = xz - vel * ph0 * T, p1 = xz - vel * ph1 * T + 17.3;
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  // where the flow is steady and fast (wind drift, rip currents) the bubbles are also
  // sheared out: squeeze the pattern along the flow so its features become streaks
  float shear = 0.7 * smoothstep(0.3, 1.2, sp);
  p0 -= dir * dot(p0, dir) * shear;
  p1 -= dir * dot(p1, dir) * shear;
  float l = licNoise(tex, p0, dir, len) * w0 + licNoise(tex, p1, dir, len) * (1.0 - w0);
  float fine = texture(tex, p0 * 0.9).r * w0 + texture(tex, p1 * 0.9).r * (1.0 - w0);
  // big patches of thicker and thinner foam on top of the streaks
  float big = texture(tex, p0 * 0.045).r * w0 + texture(tex, p1 * 0.045).r * (1.0 - w0);
  // averaging flattens the noise; stretch it back to full range
  l = clamp((0.7 * l + 0.3 * big - 0.5) * 3.2 + 0.5, 0.0, 1.0);
  // close up: fine fibres, thin streaks drawn out along the flow, cut into the lace
  if (detail > 0.01) {
    float fib = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 o = dir * (float(k) - 1.5) * len * 0.35;
      fib += texture(tex, (p0 + o) * 1.3).r * w0 + texture(tex, (p1 + o) * 1.3).r * (1.0 - w0);
    }
    fib = clamp((fib * 0.25 - 0.5) * 3.0 + 0.5, 0.0, 1.0);
    // a net of bubble rims: ridges of two noise octaves leave rounded holes between them
    float n1 = texture(tex, p0 * 0.8 + 3.7).r * w0 + texture(tex, p1 * 0.8 + 3.7).r * (1.0 - w0);
    float n2 = texture(tex, p0 * 2.1 - 1.3).r * w0 + texture(tex, p1 * 2.1 - 1.3).r * (1.0 - w0);
    float net = 1.0 - abs(2.0 * (n1 * 0.6 + n2 * 0.4) - 1.0);
    net = smoothstep(0.45, 0.85, net);
    l = mix(l, l * (0.35 + 0.65 * fib) * (0.25 + 0.95 * net), detail);
  }
  return vec2(l, fine);
}

// Slope of small ripples on thin, running water, carried along by the flow (two staggered
// phases of texture advection, as for the foam).
vec2 rippleSlope(sampler2D tex, vec2 xz, vec2 vel) {
  const float T = 1.6, e = 0.08;
  float ph0 = fract(uSweTime / T), ph1 = fract(uSweTime / T + 0.5);
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  vec2 sl = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float ph = k == 0 ? ph0 : ph1;
    vec2 p = (xz - vel * ph * T) * 0.7 + float(k) * 13.7;
    float h0 = texture(tex, p).r;
    sl += vec2(texture(tex, p + vec2(e, 0.0)).r - h0, texture(tex, p + vec2(0.0, e)).r - h0) / e * (k == 0 ? w0 : 1.0 - w0);
  }
  return sl * 0.15;
}

// Slope of the boat wakes.
vec2 wakeSlope(vec2 xz, float e) {
  if (uWakeOn < 0.5) return vec2(0.0);
  return vec2(wakeAt(xz + vec2(e, 0.0)).r - wakeAt(xz - vec2(e, 0.0)).r,
              wakeAt(xz + vec2(0.0, e)).r - wakeAt(xz - vec2(0.0, e)).r) / (2.0 * e);
}
// Slope added on top of the damped FFT waves: surf plus boat wakes.
vec2 extraSlope(vec2 xz, float e) {
  vec2 sl;
  surfShade(xz, sl);
  return sl + wakeSlope(xz, e);
}
`;

// Full surface displacement. Requires OCEAN_DISPLACE and SHORE.
export const SURFACE = /* glsl */ `
vec3 surfaceDisp(vec2 xz, vec3 f) {
  vec2 tr = terrainAt(xz);
  return oceanDisp(xz, f) * waveScale(-tr.x) + vec3(0.0, surfAt(xz, tr).x + wakeAt(xz).r, 0.0);
}
`;
