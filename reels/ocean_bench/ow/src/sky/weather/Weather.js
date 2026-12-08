import * as THREE from 'three/webgpu';
import { Fn, If, Discard, float, int, ivec2, vec2, vec3, vec4, uniform, texture, varying, cos, exp, fract, length, log, max, min, mod, normalize, select, sin, smoothstep, instanceIndex, positionGeometry, positionWorld, positionView, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, output } from 'three/tsl';
import { skyNodes } from '../skyNodes.js';
import { Grid } from '../../core/grid.js';
import { N0, D_MAX, ringK, ringSpeed, Q_V, TAU, FLASH_COL, rainSpectrum, mix2 } from './physics.js';
import { strikeNow, buildBolt } from './lightning.js';
import { renderHeight } from '../../core/renderSize.js';
import { rainSplashes } from './rainSplash.js';

// Weather on top of the sky and sea: rain, lightning and sea fog. Every quantity is in
// physical units; light is luminance (cd/m^2) or illuminance (lux) pre-multiplied by the
// camera's exposure, as everywhere else (Sky.js).
//
//  * Rain. Drop sizes follow Marshall & Palmer (1948): N(D) = N0 exp(-Lambda D), N0 = 8000
//    m^-3 mm^-1, Lambda = 4.1 R^-0.21 mm^-1 for a rain rate R (mm/h). Each drop falls at
//    its terminal speed for its diameter, from Gunn & Kinzer (1949) through the fit of
//    Atlas, Srivastava & Sekhon (1973), v = 9.65 - 10.3 exp(-0.6 D) m/s (D in mm), and is
//    carried sideways with the wind (a drop takes the air's horizontal speed within
//    v_t / g ~ 0.7 s). The streaks are drawn at the true number density of the largest
//    drops in a box that follows the camera: as many drops as the pool holds, which in a
//    given box fixes the smallest diameter drawn (D_v, ~3 mm in heavy rain). The rest of
//    the spectrum is too small to see one by one and is a veil (sky uRainExt): extinction
//    sigma = Q (pi / 4) integral N(D) D^2 dD, with Q = 1 rather than 2 because the
//    diffracted half of the light stays within a pixel (lambda / D ~ 0.3 mrad), inside a
//    rain shaft a few km across.
//    Each streak is what a camera records: the drop's path during the exposure (1/60 s),
//    a drop of diameter D seen with the radiance of the environment it refracts (Garg &
//    Nayar 2004) for the fraction of the exposure it covers each pixel, which over the
//    streak averages (pi / 4) D / (v_perp T + D).
//  * Rain rings on the water: drops of 2 mm and more (Ocean.js rainRings), at their rate
//    of impact per m^2 from the same spectrum (capped by the ring cells' size), expanding
//    at the minimum phase speed of capillary-gravity waves.
//  * Lightning: strokes 1.5-8 km away, each flash 2-4 return strokes. A return stroke
//    radiates ~3e5 J of light (of order 1e5-1e6 J in the visible and near infrared:
//    Krider, Dawson & Uman 1968; Guo & Krider 1982), ~100 lm/W in the visible, so a
//    luminous energy Q_v ~ 3e7 lm s, and decays over ~55 ms (frame-mean luminous power
//    Phi(t) = Q_v / tau exp(-t / tau)). Half of it goes up into the cloud and lights a
//    patch of its base ~2 km across (the glow on the deck, the sky and the sea's
//    reflection of it); the illuminance at the sea, Phi / (4 pi s^2) at slant distance s
//    plus that of the glowing patch, lights the water, the fog and the objects. The
//    channel itself is drawn as a jagged line whose pixels have luminance
//    Phi' / (pi^2 d theta_px) (a Lambertian cylinder of any radius, its light spread over
//    a pixel of footprint d theta_px). By day under a storm deck (~3000 lux) a flash adds
//    a few lux: only the channel and the glow of near strokes show, as in life.
//  * Sea fog: density at sea level (1/m) and scale height for the closed-form height fog
//    (nodes.js seaFog), applied by the sky, water and terrain in their own shaders and to
//    everything else (boats, floating objects, vegetation, spray) through the scene's fog
//    node (this.fogNode), which uses the same function.
//
// Preset parameters (all optional, 0 = off): rain (rain rate, mm/h), lightning (0..1, the
// flash rate), seaFog (1/m at sea level; 0.01 is ~400 m visibility), seaFogHeight (m).

export class Weather {
  constructor(renderer, sky, { drops = 49152, boxes = [[6, 5, 6], [18, 12, 18], [50, 26, 50]] } = {}) {
    this.renderer = renderer;
    this.sky = sky;
    this.object = new THREE.Group();
    const s = sky.uniforms;
    const skyN = skyNodes(s);

    // ---- rain ----
    // per-drop random numbers in a texture (read by drop index, so the streaks and the
    // physics suite's probe see the same drops)
    // three nested boxes round the camera, a third of the pool each
    const W = 256, H = Math.ceil(drops / W / 3) * 3;
    this.drops = W * H;
    this.perBox = this.drops / 3;
    const seeds = new Float32Array(W * H * 4);
    let a = 0x9e3779b9;
    const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
    const seedTex = new THREE.DataTexture(seeds, W, H, THREE.RGBAFormat, THREE.FloatType);
    seedTex.minFilter = seedTex.magFilter = THREE.NearestFilter;
    seedTex.needsUpdate = true;
    const tSeed = texture(seedTex);
    this._seedTexNode = tSeed;

    const r = this.rainU = {
      uTime: uniform(0),
      uCam: uniform(new THREE.Vector3()),
      // per box: size (m) and the smallest diameter drawn in it (mm)
      uBox: boxes.map((b) => uniform(new THREE.Vector4(...b, 3))),
      uTail: uniform(new THREE.Vector3(1, 1, 1)),    // per box, 1 - exp(-Lambda (D_max - D_v))
      uActive: uniform(new THREE.Vector3()),         // per box, number of drops in use
      uWind: uniform(new THREE.Vector2()),
      uLambda: uniform(2.5),      // Marshall-Palmer slope (1/mm)
      uShutter: uniform(1 / 60),  // exposure time (s)
      // stylised (1 = physical): streak opacity and radiance multipliers (presets rainLook)
      uGain: uniform(1), uBright: uniform(1), uMaxStreak: uniform(1e6), uDrift: uniform(0.9), uLift: uniform(0),
      // (stylised, 0 = off: gusts swaying the drops, as a fraction of the wind; the lens's
      // defocus of the nearest drops, the blur circle's angle (rad) at 10 cm, focused far;
      // the streaks fading into the haze over this distance (m))
      uSway: uniform(0), uBlur: uniform(0), uFar: uniform(1e6),
      uPxAngle: uniform(1e-3).onRenderUpdate(({ renderer }) => (2 * Math.tan(THREE.MathUtils.degToRad(this._fov ?? 55) / 2)) / Math.max(renderHeight(renderer), 1)),    // a pixel's angular size (rad)
    };
    this.boxes = boxes.map((b) => new THREE.Vector3(...b));
    const per = this.perBox;

    // drop i (in box k) at time t: position (wrapped into its box round the camera),
    // velocity, diameter; `hide` where an inner box already holds that part of space
    const dropAt = (seed, t, i) => {
      const k = i.div(per);
      const bx = select(k.equal(0), r.uBox[0], select(k.equal(1), r.uBox[1], r.uBox[2])).toVar();
      const inner = select(k.equal(2), r.uBox[1], r.uBox[0]).xyz.mul(0.5).toVar();
      const tail = select(k.equal(0), r.uTail.x, select(k.equal(1), r.uTail.y, r.uTail.z));
      const nAct = select(k.equal(0), r.uActive.x, select(k.equal(1), r.uActive.y, r.uActive.z));
      const box = bx.xyz;
      const u = seed.w.mul(tail);
      const D = bx.w.sub(log(float(1).sub(u)).div(r.uLambda)).toVar();   // mm
      const vt = max(float(9.65).sub(exp(D.mul(-0.6)).mul(10.3)), 0.0);
      // (the wind near the surface: ~0.9 U10 at a few metres, log profile)
      // (uDrift: that fraction; the storm's stylised rain falls steeper)
      // (and the gusts: the drops sway with the wind's fluctuation, in patches a few tens of
      // metres across, a period of a few seconds; the offset is the integral of the speed)
      const ph = seed.x.mul(box.x).add(seed.z.mul(box.z)).mul(0.06).add(seed.y.mul(1.3));
      const sway = sin(t.mul(0.9).add(ph)).mul(0.7).add(sin(t.mul(2.3).add(ph.mul(2.7))).mul(0.3)).mul(r.uSway);
      const swayP = cos(t.mul(0.9).add(ph)).mul(-0.7 / 0.9).add(cos(t.mul(2.3).add(ph.mul(2.7))).mul(-0.3 / 2.3)).mul(r.uSway);
      const vel = vec3(r.uWind.x.mul(r.uDrift.add(sway)), vt.negate(), r.uWind.y.mul(r.uDrift.add(sway))).toVar();
      const p = seed.xyz.mul(box).add(vec3(r.uWind.x.mul(r.uDrift), vt.negate(), r.uWind.y.mul(r.uDrift)).mul(t)).add(vec3(r.uWind.x, 0.0, r.uWind.y).mul(swayP));
      const rel = mod(p.sub(r.uCam).add(box.mul(0.5)), box).sub(box.mul(0.5)).toVar();
      const a = max(rel, rel.negate());
      const insideInner = k.greaterThan(0).and(a.x.lessThan(inner.x)).and(a.y.lessThan(inner.y)).and(a.z.lessThan(inner.z));
      const inUse = float(i.sub(k.mul(per))).lessThan(nAct);
      const on = inUse.and(insideInner.not());
      // fade out toward the box's sides (horizontal wrap)
      const edge = float(1).sub(smoothstep(0.42, 0.5, max(a.x.div(box.x), a.z.div(box.z))));
      // What the streaks draw: the boxes nested as round-cornered cylinders (horizontal
      // radius, half height) that cross-fade into each other, so how much of each box a
      // view ray passes through doesn't jump with azimuth at the inner box's vertical
      // corner edges (they showed as vertical seams down the sky). Drawn weight = the
      // cross-fade; the physics probe keeps the boxes' own nesting (on).
      const shape = (b) => max(length(rel.xz).div(b.x.mul(0.5)), a.y.div(b.y.mul(0.5)));
      const own = shape(box);
      const sIn = shape(inner.mul(2.0));
      const wIn = select(k.equal(0), float(1), smoothstep(0.7, 1.0, sIn));
      const wOut = select(k.equal(2), float(1).sub(smoothstep(0.8, 1.0, own)), float(1).sub(smoothstep(0.7, 1.0, own)));
      return { p: rel.add(r.uCam), vel, D, on, edge, inUse, vis: wIn.mul(wOut) };
    };
    this.dropAt = dropAt;
    const seedOf = (i) => tSeed.load(ivec2(i.mod(W), i.div(W)));

    // a streak: an instanced quad from where the drop was at the start of the exposure to
    // where it is at the end, at least ~1 px wide (opacity scaled down to match)
    const corner = positionGeometry.xy;   // x across (-1..1), y along (0 tail, 1 head)
    const idx = int(instanceIndex);
    const drop = dropAt(seedOf(idx), r.uTime, idx);
    const head = cameraViewMatrix.mul(vec4(drop.p, 1.0)).toVar();
    const vView = cameraViewMatrix.mul(vec4(drop.vel, 0.0)).xyz.toVar();
    const depth = max(head.z.negate(), 0.05);
    // (stylised: a streak at most uMaxStreak radians long on screen; near drops in a gale
    // otherwise sweep right across the frame as long scratches)
    const sweep = length(vView.xy).mul(r.uShutter).div(depth);
    const shutter = r.uShutter.mul(min(r.uMaxStreak.div(max(sweep, 1e-6)), 1.0));
    const tail = head.xyz.sub(vView.mul(shutter));
    // motion across the line of sight during the exposure, and its direction on screen
    const mv = vView.xy.mul(shutter);
    const ml = length(mv);
    const dir = select(ml.greaterThan(1e-5), mv.div(max(ml, 1e-5)), vec2(0.0, 1.0));
    const Dm = drop.D.mul(1e-3);
    // (a near drop out of focus: its streak widened by the blur circle, uBlur x 0.1 m /
    // depth in angle; its light spread over it, so fainter: coverage is kept)
    const blurW = r.uBlur.mul(0.1);
    const width = max(Dm.add(blurW), depth.mul(r.uPxAngle).mul(1.2));
    const along = mix2(tail.xy, head.xy, corner.y).add(dir.mul(corner.y.mul(2.0).sub(1.0)).mul(Dm.mul(0.5)));
    const zv = tail.z.add(head.z.sub(tail.z).mul(corner.y));
    const pos = vec4(along.add(vec2(dir.y.negate(), dir.x).mul(corner.x).mul(width.mul(0.5))), zv, 1.0);
    // coverage over the streak, (pi/4) D / (v_perp T + D), spread over the drawn width
    const cover = float(Math.PI / 4).mul(Dm).div(ml.add(Dm)).mul(Dm.div(width));
    // (each drop a little brighter or darker: what it refracts differs, and so does its
    // size within the pixel; and the far ones fading into the haze, uFar)
    const vary = fract(drop.D.mul(91.7).add(float(idx).mul(0.6180339))).mul(0.9).add(0.55);
    const vAlpha = varying(select(drop.inUse.and(drop.p.y.greaterThan(0.0)), min(cover.mul(drop.vis).mul(r.uGain).mul(vary), 0.7).mul(smoothstep(0.1, 0.4, depth)).mul(exp(depth.div(r.uFar).negate())), 0.0));
    const vSoft = varying(blurW.div(width));
    const vUv = varying(corner);
    // (the haze in the drop's direction, for its stylised lift over it: per vertex)
    const vHaze = varying(skyN.fogInscatter(normalize(drop.p.sub(cameraPosition))).mul(r.uLift));
    const m = new THREE.NodeMaterial();
    m.vertexNode = cameraProjectionMatrix.mul(pos);
    m.fragmentNode = Fn(() => {
      Discard(vAlpha.lessThanEqual(0.0));
      // a drop refracts the environment over a ~165 degree cone, mostly the sky above
      // and behind (Garg & Nayar 2004): its radiance ~ the mean sky, plus a flash's light
      const Ldrop = s.uZenith.mul(0.6).add(s.uHorizon.mul(0.4)).mul(0.95).add(s.uFlashCol.mul(s.uFlashE.mul(1 / Math.PI))).mul(r.uBright).toVar();
      // (stylised, uLift > 0: never darker than uLift x the haze in its direction, so the
      // streaks stay light lines where the sky behind them is brighter than the mean)
      If(r.uLift.greaterThan(0.0), () => { Ldrop.assign(max(Ldrop, vHaze)); });
      // (a defocused streak has soft sides and rounded, faded ends)
      const edge = float(1).sub(smoothstep(float(0.6).sub(vSoft.mul(0.6)), 1.0, vUv.x.mul(vUv.x)))
        .mul(smoothstep(0.0, vSoft.mul(0.35).add(0.02), vUv.y)).mul(smoothstep(0.0, vSoft.mul(0.35).add(0.02), float(1).sub(vUv.y)));
      return vec4(Ldrop, vAlpha.mul(edge));
    })();
    m.transparent = true;
    m.depthWrite = false;
    m.side = THREE.DoubleSide;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = this.drops;
    this.rain = new THREE.Mesh(g, m);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 3;
    this.rain.visible = false;
    this.object.add(this.rain);

    // the physics suite's probe: every drop's state at a time, through a grid pass (the
    // same dropAt the streaks use): xyz position, w diameter (mm)
    this.probeT = uniform(0);
    this._probeGrid = new Grid(renderer, W, H);

    // ---- lightning ----
    // the channel: a jagged line, rebuilt for each flash
    this.boltL = uniform(0);   // Phi' / pi^2 (pre-exposed), divided by d theta_px per vertex
    const vBoltDist = varying(length(positionWorld.sub(cameraPosition)));
    const bm = new THREE.NodeMaterial();
    bm.fragmentNode = Fn(() => vec4(s.uFlashCol.mul(this.boltL).div(max(vBoltDist.mul(r.uPxAngle), 1e-3)), 1.0))();
    bm.depthWrite = false;
    bm.transparent = true;
    bm.blending = THREE.AdditiveBlending;
    this.boltMat = bm;
    this.bolt = new THREE.LineSegments(new THREE.BufferGeometry(), bm);
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.bolt.renderOrder = 2;
    this.object.add(this.bolt);
    // and its light on the boats and floating objects (irradiance from above, a little
    // from the sea below)
    this.flashLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 0);
    this.object.add(this.flashLight);

    // ---- the scene's fog (for everything that doesn't fog itself) ----
    // Above the water: the sea fog and rain veil of nodes.js along the view ray. Under
    // water: the water column's exponential-squared fog (as THREE.FogExp2(uwColor, 0.06)).
    this.uUnder = uniform(0);
    this.uUwColor = uniform(new THREE.Color());
    this.uUwDensity = uniform(0.06);
    const uwFog = (col) => {
      const z = positionView.z.negate();
      const f = float(1).sub(exp(this.uUwDensity.mul(this.uUwDensity).mul(z).mul(z).negate()));
      return col.add(this.uUwColor.sub(col).mul(f));
    };
    this.fogNode = Fn(() => {
      const col = output.rgb;
      return vec4(select(this.uUnder.greaterThan(0.5), uwFog(col), skyN.seaFog(col, cameraPosition, positionWorld)), output.a);
    })();
    // for materials that apply the sea fog themselves (sky, water, terrain): only the
    // underwater part
    this.underFogNode = Fn(() => vec4(select(this.uUnder.greaterThan(0.5), uwFog(output.rgb), output.rgb), output.a))();

    this.params = { rain: 0, lightning: 0, seaFog: 0, seaFogHeight: 25, flashGain: 1, wind: new THREE.Vector2() };
    this.time = 0;
    this.nextStrike = 3;
    this.strike = null;
    this.rand = Math.random;
    this.ocean = null;
  }

  // Materials that fog themselves get only the underwater part of the scene's fog.
  selfFogged(material) {
    const node = this.underFogNode;
    material.setupFog = function (builder, outputNode) {
      if (!builder.fogNode) return outputNode;
      output.assign(outputNode);
      return vec4(node.toVar());
    };
    material.needsUpdate = true;
  }

  // Call from applyLook with the preset parameters; wind is the wind vector (m/s).
  apply(params, wind) {
    this._lastApply = [params, wind];
    const p = this.params;
    p.rain = params.rain || 0;
    p.lightning = params.lightning || 0;
    p.seaFog = params.seaFog || 0;
    p.seaFogHeight = params.seaFogHeight || 25;
    // stylised, for the showcase storms (1 = physical): the flash's light (every term of
    // it: the channel, the glow on the cloud base, the light on the sea and objects), and
    // the rain streaks' opacity, radiance and exposure time (longer streaks)
    p.flashGain = params.flashGain ?? 1;
    const rl = params.rainLook || {};
    this.rainU.uGain.value = rl.gain ?? 1;
    this.rainU.uBright.value = rl.bright ?? 1;
    this.rainU.uShutter.value = rl.shutter ?? 1 / 60;
    this.rainU.uMaxStreak.value = rl.maxStreak ?? 1e6;
    this.rainU.uDrift.value = rl.drift ?? 0.9;
    this.rainU.uLift.value = rl.lift ?? 0;
    this.rainU.uSway.value = rl.sway ?? 0;
    this.rainU.uBlur.value = rl.blur ?? 0;
    this.rainU.uFar.value = rl.far ?? 1e6;
    if (wind) p.wind.copy(wind);
    this.rainU.uWind.value.copy(p.wind);
    const u = this.sky.uniforms;
    u.uSeaFog.value = p.seaFog;
    u.uSeaFogH.value = p.seaFogHeight;
    if (!p.lightning) { u.uFlash.value = u.uFlashE.value = 0; this.strike = null; this.bolt.visible = false; }
    // (a new storm waits 2-6 s for its first strike; any other look change leaves the
    // countdown alone: resetting it on every apply kept postponing the lightning)
    if (p.lightning !== this._lightning) this.nextStrike = 2 + this.rand() * 4;
    this._lightning = p.lightning;
    u.uFlashCol.value.setRGB(...FLASH_COL);

    // rain: drops drawn at their true density, the largest first
    const r = this.rainU;
    if (p.rain > 0) {
      const sp = rainSpectrum(p.rain);
      const L = sp.Lambda;
      const Dmin = 0.5;   // smaller drops are never drawn
      const Dv = [], active = [];
      this.boxes.forEach((b, k) => {
        const V = b.x * b.y * b.z;
        const nAll = sp.count(Dmin) * V;
        // N0/L (e^{-L Dv} - e^{-L Dmax}) V = drops in the box
        const d = nAll > this.perBox ? -Math.log((this.perBox * L) / (N0 * V) + Math.exp(-L * D_MAX)) / L : Dmin;
        Dv.push(d);
        active.push(Math.round(Math.min(nAll, this.perBox)));
        r.uBox[k].value.w = d;
      });
      r.uLambda.value = L;
      r.uTail.value.set(...Dv.map((d) => 1 - Math.exp(-L * (D_MAX - d))));
      r.uActive.value.set(...active);
      // the veil: everything smaller than the outer box draws
      u.uRainExt.value = sp.extinction(0, Dv[2], 1);
      this.spectrum = { R: p.rain, Lambda: L, Dv, active, boxes: this.boxes.map((b) => b.toArray()), perBox: this.perBox, extinction: u.uRainExt.value };
      // rings: impacts of drops >= 2 mm per m^2 per s, two cells per (cell^2 x period)
      const rate = sp.impactRate(2);
      // splashes: the same impacts; each site fires once per period, so rate x area x
      // period sites. Far more than the pool in heavy rain: the pool's splashes then stand
      // for several each, as more opacity (rainLook.splash: stylised gain, 1 = as measured)
      const S = this.splashes;
      if (S) {
        const need = rate * Math.PI * S.radius ** 2 * S.u.uPeriod.value;
        S.u.uActive.value = Math.min(need, S.count);
        S.u.uGain.value = Math.min(need / S.count, 8) * (rl.splash ?? 1);
        S.u.uSize.value = rl.splashSize ?? 1;
      }
      const o = this.ocean?.uniforms.rain;
      if (o) {
        o.uPeriod.value = 1.0;
        o.uCell.value = Math.max(Math.sqrt(2 / (rate * o.uPeriod.value)), 0.16);
        o.uSpeed.value = ringSpeed;
        o.uK.value = ringK;
      }
    } else {
      r.uActive.value.set(0, 0, 0);
      if (this.splashes) this.splashes.u.uActive.value = 0;
      u.uRainExt.value = 0;
      if (this.ocean) this.ocean.uniforms.rain.uCell.value = 0;
      this.spectrum = null;
    }
  }

  // The water's rain rings come from this weather (Ocean.uniforms.rain).
  // (and the splashes the drops throw up where they land ride its waves: rainSplash.js)
  setOcean(ocean) {
    this.ocean = ocean;
    if (ocean?.sim && !this.splashes) {
      this.splashes = rainSplashes(ocean.sim, this.sky, this.rainU);
      this.object.add(this.splashes.mesh);
      if (this._lastApply) this.apply(...this._lastApply);
    }
  }

  update(dt, camera, underwater = false, uwColor = null) {
    const p = this.params;
    this.time += dt;
    const u = this.sky.uniforms;
    const X = u.uExposure.value;
    const wb = u.uWB.value;
    this.uUnder.value = underwater ? 1 : 0;
    if (uwColor) this.uUwColor.value.copy(uwColor);

    // rain
    const r = this.rainU;
    this.rain.visible = p.rain > 0 && !underwater;
    if (this.splashes) this.splashes.mesh.visible = this.rain.visible && this.splashes.u.uActive.value > 0;
    r.uTime.value = this.time;
    r.uCam.value.copy(camera.position);
    r.uWind.value.copy(p.wind);
    // (a pixel's angle: set as each pass renders, from its target's height: renderSize.js)
    this._fov = camera.fov;

    // lightning: a flash is 2-4 return strokes ~40-150 ms apart
    let phi = 0;
    if (p.lightning > 0) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) this.strikeNow(camera);
      if (this.strike) {
        const st = this.strike;
        st.t += dt;
        for (const [t0, a] of st.pulses) if (st.t >= t0) phi += (a * Q_V / TAU) * Math.exp(-(st.t - t0) / TAU) * p.flashGain;
        if (st.t > 1.5) { this.strike = null; this.bolt.visible = false; }
      }
    }
    if (this.strike && phi > 0) {
      const st = this.strike;
      const Hb = u.uCloudBase.value, Rg = 1000;
      const lum = 0.2126 * FLASH_COL[0] * wb.x + 0.7152 * FLASH_COL[1] * wb.y + 0.0722 * FLASH_COL[2] * wb.z;
      u.uFlashCol.value.setRGB(FLASH_COL[0] * wb.x / lum, FLASH_COL[1] * wb.y / lum, FLASH_COL[2] * wb.z / lum);
      // half the light goes up into the cloud: its base glows over a Gaussian patch of
      // area pi Rg^2, exitance M = 0.5 Phi / (pi Rg^2), luminance M / pi
      const L0 = (0.5 * phi) / (Math.PI * Rg * Rg) / Math.PI;
      u.uFlash.value = L0 * X;
      u.uFlashPos.value.set(st.x, st.z, Rg);
      // illuminance at the sea: the channel (the other half, from about half the cloud
      // base height) and the glowing patch overhead of it, through the rain veil
      const dx = st.x - camera.position.x, dz = st.z - camera.position.z;
      const dh = Math.hypot(dx, dz);
      const s2 = dh * dh + (Hb / 2) ** 2;
      const sd = Math.sqrt(dh * dh + Hb * Hb);
      const veil = Math.exp(-u.uRainExt.value * Math.min(dh, u.uRainR.value));
      const E = ((0.5 * phi) / (4 * Math.PI * s2) + (L0 * Math.PI * Rg * Rg * Hb) / (sd ** 3)) * veil;
      u.uFlashE.value = E * X;
      this.flashLight.color.copy(u.uFlashCol.value);
      this.flashLight.groundColor.copy(u.uFlashCol.value).multiplyScalar(0.06);
      this.flashLight.intensity = E * X;
      // the channel: Phi' = 0.5 Phi / length over a pixel of footprint d theta_px
      this.boltL.value = ((0.5 * phi) / st.length / (Math.PI * Math.PI)) * X;
      this.bolt.visible = !underwater;
      this.flash = { phi, E, L0 };
    } else {
      u.uFlash.value = 0;
      u.uFlashE.value = 0;
      this.flashLight.intensity = 0;
      this.bolt.visible = false;
      this.flash = null;
    }
  }

  // (sky/weather/lightning.js)
  strikeNow(...args) { return strikeNow.apply(this, args); }

  // (sky/weather/lightning.js)
  buildBolt(...args) { return buildBolt.apply(this, args); }

  // Physics suite: every drop's position (xyz) and diameter (mm) + 10 x its box (w) at
  // time t, as a Float32Array of 4 x drops (drops not in use have w < 0).
  async probeDrops(t) {
    const grid = this._probeGrid, r = this.rainU, W = grid.width;
    if (!this._probe) {
      const field = grid.field();
      const run = grid.pass(field, (x, y) => {
        const i = y.mul(W).add(x);
        const d = this.dropAt(this._seedTexNode.load(ivec2(x, y)), this.probeT, i);
        // (w: the diameter plus 10 x the box it belongs to; -1 for a drop not in use)
        return vec4(d.p, select(d.on, d.D.add(float(i.div(this.perBox)).mul(10.0)), -1.0));
      });
      this._probe = { field, run };
    }
    this.probeT.value = t;
    this._probe.run();
    const f = this._probe.field;
    const rd = this.renderer;
    if (f.buf) return new Float32Array(await rd.getArrayBufferAsync(f.buf.value));
    const raw = await rd.readRenderTargetPixelsAsync(f.rt, 0, 0, grid.width, grid.height);
    return raw instanceof Float32Array ? raw : Float32Array.from(raw);
  }
}
