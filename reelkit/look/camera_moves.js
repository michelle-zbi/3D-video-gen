// reelkit/look/camera_moves.js — a library of named camera moves for reel shots (2026-11-25).
//
// Camera move logic adapted from sirioberati/ai-filmmaking-camera-control-seedance-2-5 (MIT License, © its authors).
// Ported: the move vocabulary and its numbers (templates CAM03/04/05/06/07/08/10/11/13/14/16/21/25/29/35/37/40,
// OBJ06/07/10/11/15/16, ACT06), the rig rules from its engine (src/camera.ts, src/framer.ts, docs/camera-language.md:
// held frames at both ends, trapezoid speed profile, one dominant axis, aim held on the subject, distance follows focal
// length in a dolly zoom, cubic turntable brake). No prompts, media or API code were copied.
//
// ---- MIT License (from that repo's LICENSE) ----
// MIT License
//
// Copyright (c) 2026 Sirio Berati
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
// ---- end of licence ----
//
// USAGE
//   import {makeCameraMoves} from '/reelkit/look/camera_moves.js';
//   const M = makeCameraMoves(E.THREE, E);          // pass E so moves go through E.cam (DOF focus, sun follow, E.shake)
//   const shots = { gasp(lt, f, T) { put(HER, 0, 2, 0); M.pushIn(E.camera, f, {target: HER, from: .3}); } };
//
// Every move is  M.<name>(camera, f, opts) -> {pos, look, fov, roll}
//   f     = shot progress 0..1 (the shot's own `f`, same convention as reelkit/shots.js `{f}`). For a move that should
//           finish before the shot ends, pass M.win(lt, t0, t1) (seconds -> 0..1) instead.
//   Pure functions of their arguments (parallel-render safe). They set the BASE camera only: camfx (cut settle,
//   handheld wobble, whip, kicks) is applied afterwards by the engine, so don't add shake here.
// Common opts (world units; makeChar is 5.9 tall):
//   target  a character (E.makeChar / castOption result), an Object3D (prop: framed by its bounding box) or a Vector3
//   from    yaw in radians: 0 = in front. For a character it is relative to its facing (same as E.fr); for a prop or
//           a point it is world yaw (0 = camera on the +z side, as in shots.js)
//   size    'wide' | 'full' | 'med' | 'close' | 'xclose' (E.fr's sizes) -> distance from the lens; or `dist` (units)
//   height  camera height relative to the aim point (units; negative = low angle)
//   fov     vertical FOV, default 70 (engine default). Only the lens moves (dollyZoom, crashZoom) change it.
//   H       subject height for Vector3 targets (default 5.9)
//   hold    share of the move held still at each end (default .04: reel shots are 1–3 s)
//   ease    trapezoid ease share at each end (default .3; 0 = linear, .5 = S-curve)
//   box     optional THREE.Box3: the camera position is clamped inside it (keeps a move out of walls)
export function makeCameraMoves(THREE, E = null) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const L = (a, b, t) => a + (b - a) * t;
  const smoother = x => {
    const t = cl(x);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const inOut = x => {
    const t = cl(x);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const outCubic = x => 1 - Math.pow(1 - cl(x), 3);
  // trapezoid speed profile (camera-language.md §3): accelerate over e, cruise, decelerate over e
  const trap = (x, e = 0.3) => {
    x = cl(x);
    if (e <= 0) return x;
    e = Math.min(0.5, e);
    const vm = 1 / (1 - e);
    return x < e ? (vm * x * x) / (2 * e) : x <= 1 - e ? vm * (x - e / 2) : 1 - (vm * (1 - x) * (1 - x)) / (2 * e);
  };
  const win = (x, a, b) => cl((x - a) / Math.max(1e-6, b - a));
  // held frames at both ends, then the eased progress
  const prog = (f, o, defEase = 0.3) => {
    const h = o.hold ?? 0.04;
    return trap(win(f, h, 1 - h), o.ease ?? defEase);
  };

  // E.fr's shot sizes: frame height = v * H, aim at y * H above the feet
  const SIZES = {
    wide: {v: 4.2, y: 0.75},
    full: {v: 2.35, y: 0.78},
    med: {v: 1.6, y: 0.72},
    close: {v: 1.0, y: 0.8},
    xclose: {v: 0.55, y: 0.86}
  };
  const tanH = fov => Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const distFor = (size, H, fov = 70) => ((SIZES[size] || SIZES.med).v * H) / (2 * tanH(fov));

  const _box = new THREE.Box3();
  // resolve a target into {base (feet / bottom centre), H, ry (facing), char, aim(size)}
  function subject(t, o = {}) {
    if (!t) throw new Error('camera_moves: opts.target is required');
    if (t.isVector3) {
      const H = o.H ?? 5.9;
      return {base: t.clone(), H, ry: 0, point: true, aim: () => t.clone().add(V(0, o.dy || 0, 0))};
    }
    if (t.g && t.g.isObject3D) {
      const g = t.g;
      g.updateMatrixWorld(true);
      const base = g.getWorldPosition(V());
      const H = (o.H ?? 5.9) * g.scale.y;
      return {
        base,
        H,
        ry: g.rotation.y,
        char: true,
        aim: size => base.clone().add(V(0, (o.aimY ?? (SIZES[size] || SIZES.med).y) * H + (o.dy || 0), 0))
      };
    }
    if (t.isObject3D) {
      t.updateMatrixWorld(true);
      _box.setFromObject(t);
      const c = _box.getCenter(V()),
        s = _box.getSize(V());
      // a 9:16 frame is narrower than it is tall: a wide prop needs the distance of a taller one
      const H = o.H ?? Math.max(s.y, (Math.max(s.x, s.z) / (o.aspect ?? 9 / 16)) * 0.9),
        base = V(c.x, _box.min.y, c.z);
      return {base, H, ry: 0, aim: () => V(c.x, _box.min.y + (o.aimY ?? 0.5) * s.y + (o.dy || 0), c.z)};
    }
    if (t.p) return subject(t.p, o);
    throw new Error('camera_moves: target must be a character, Object3D or Vector3');
  }
  // horizontal unit vector from the subject toward the camera for yaw a (relative to facing for characters)
  const dirOf = (S, a) => {
    const y = (S.char ? S.ry : 0) + a;
    return V(Math.sin(y), 0, Math.cos(y));
  };
  const resolve = (S, p, size) => (!p ? S.aim(size) : p.isVector3 ? p.clone() : subject(p, {}).aim(size));

  function apply(camera, pos, look, fov, o = {}, x = {}) {
    if (o.box) pos.clamp(o.box.min, o.box.max);
    if (x.up) camera.up.copy(x.up);
    else camera.up.set(0, 1, 0);
    if (E && E.cam) E.cam(pos, look, fov);
    else {
      camera.position.copy(pos);
      camera.lookAt(look);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const roll = (x.roll || 0) + (o.roll || 0);
    if (roll) camera.rotateZ(roll);
    if (E && E.camLook && x.focus) E.camLook.copy(x.focus); // DOF focus point (renderAt measures focus to camLook)
    camera.updateMatrixWorld(true);
    return {pos, look, fov, roll, ...(x.blur != null ? {blur: x.blur} : {})};
  }
  // a camera at yaw a, distance d, height h above the aim point
  const around = (S, aim, a, d, h) =>
    aim
      .clone()
      .add(dirOf(S, a).multiplyScalar(d))
      .add(V(0, h, 0));
  const sizeDist = (o, S, size, fov, k = 'dist') => o[k] ?? distFor(size, S.H, fov);

  const moves = {
    // CAM03 Push in / CAM38 push to close-up / CAM27 Dutch push (roll): the realisation beat. med -> close, eased.
    pushIn(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o),
        s0 = o.size0 ?? o.size ?? 'med',
        s1 = o.size1 ?? 'close';
      const d = L(sizeDist(o, S, s0, fov, 'dist0'), sizeDist(o, S, s1, fov, 'dist1'), p),
        aim = S.aim(s0).lerp(S.aim(s1), p);
      return apply(camera, around(S, aim, o.from ?? 0, d, o.height ?? 0), aim, fov, o, {roll: (o.dutch || 0) * p});
    },
    // CAM04 Pull-out reveal: close -> wide, a slight rise, the room enters in layers (isolation, or the context reveal).
    pullBack(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o, 0.4),
        s0 = o.size0 ?? 'close',
        s1 = o.size1 ?? 'wide';
      const d = L(sizeDist(o, S, s0, fov, 'dist0'), sizeDist(o, S, s1, fov, 'dist1'), p),
        aim = S.aim(s0).lerp(S.aim(s1), p);
      return apply(camera, around(S, aim, o.from ?? 0, d, L(o.height ?? 0, o.rise ?? 0.25 * S.H, p)), aim, fov, o);
    },
    // CAM05 Dolly zoom (CAM40 reverse with reverse:true): the lens narrows while the camera backs off so the subject's
    // size holds and the room looms behind them. Distance is DRIVEN by the FOV (never keyed apart). Once per reel.
    dollyZoom(camera, f, o = {}) {
      const S = subject(o.target, o),
        p = prog(f, o, 0.35),
        size = o.size ?? 'close';
      let a = o.fov0 ?? 70,
        b = o.fov1 ?? 30;
      if (o.reverse) [a, b] = [b, a];
      const fov = L(a, b, p),
        frameH = (SIZES[size] || SIZES.close).v * S.H,
        d = ((o.scale ?? 1) * frameH) / (2 * tanH(fov)),
        aim = S.aim(size);
      return apply(camera, around(S, aim, o.from ?? 0, d, ((o.height ?? 0) * d) / (frameH / (2 * tanH(70)))), aim, fov, o);
    },
    // CAM06 Orbit / OBJ02 hero orbit: round the subject at a held size, aim on the eyes (energy, a turning point).
    orbit(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o),
        size = o.size ?? 'med',
        aim = S.aim(size);
      const a = L(o.a0 ?? -0.6, o.a1 ?? 0.6, p) + (o.from ?? 0);
      return apply(camera, around(S, aim, a, sizeDist(o, S, size, fov), o.height ?? 0.05 * S.H), aim, fov, o);
    },
    // CAM25 Arc and rise / CAM41 drone orbit high: a ~70° arc (template: 120°; raise a1 in open sets) while the camera lifts; both axes start and stop together.
    arcRise(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o, 0.35),
        s0 = o.size0 ?? 'med',
        s1 = o.size1 ?? 'full';
      const aim = S.aim(s0).lerp(S.aim(s1), p),
        a = L(o.a0 ?? -0.35, o.a1 ?? 0.9, p) + (o.from ?? 0);
      const d = L(sizeDist(o, S, s0, fov, 'dist0'), sizeDist(o, S, s1, fov, 'dist1'), p);
      return apply(camera, around(S, aim, a, d, L(o.height ?? 0, o.rise ?? 0.9 * S.H, p)), aim, fov, o);
    },
    // CAM07 Crane up / CAM22 pedestal: rise while the head tilts down to keep the subject (release, the end of a beat).
    craneUp(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = smoother(win(f, o.hold ?? 0.04, 1 - (o.hold ?? 0.04))),
        size = o.size ?? 'full',
        aim = S.aim(size);
      const d = L(sizeDist(o, S, size, fov, 'dist0'), o.dist1 ?? 1.25 * sizeDist(o, S, size, fov), p);
      return apply(camera, around(S, aim, o.from ?? 0, d, L(o.h0 ?? -0.1 * S.H, o.h1 ?? 1.5 * S.H, p)), aim, fov, o);
    },
    // CAM08 Crane down: from high and wide down to eye level, easing into a held medium (arrival).
    craneDown(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = trap(win(f, o.hold ?? 0.04, 1 - (o.hold ?? 0.04)), 0.45),
        s1 = o.size ?? 'med';
      const aim = S.aim('full').lerp(S.aim(s1), p),
        d = L(o.dist0 ?? sizeDist(o, S, 'full', fov) * 1.2, sizeDist(o, S, s1, fov, 'dist1'), p);
      return apply(camera, around(S, aim, o.from ?? 0, d, L(o.h0 ?? 2.0 * S.H, o.h1 ?? 0, p)), aim, fov, o);
    },
    // CAM21 Pan reveal: a fixed camera pans from an empty part of the set (opts.look0) onto the subject, then holds.
    panReveal(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        size = o.size ?? 'med',
        aim = S.aim(size);
      const pos = o.pos ? o.pos.clone() : around(S, aim, o.from ?? 0, sizeDist(o, S, size, fov), o.height ?? 0);
      const p = trap(win(f, o.hold ?? 0.06, o.end ?? 0.8), 0.35);
      const a0 = o.look0
        ? o.look0.clone()
        : pos.clone().add(
            aim
              .clone()
              .sub(pos)
              .applyAxisAngle(V(0, 1, 0), o.pan ?? 0.75)
          );
      return apply(camera, pos, slerpAim(pos, a0, aim, p), fov, o);
    },
    // CAM19 Tilt up / OBJ11 tilt up a tall thing: a fixed, low camera tilts from the feet (or base) up to the face (top).
    tiltReveal(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        size = o.size ?? 'med',
        top = S.aim(size),
        foot = S.base.clone().add(V(0, 0.08 * S.H, 0));
      const pos = o.pos ? o.pos.clone() : around(S, top, o.from ?? 0, sizeDist(o, S, size, fov), o.height ?? -0.45 * S.H);
      const p = trap(win(f, o.hold ?? 0.06, o.end ?? 0.85), 0.35);
      let [a, b] = [o.look0 ?? foot, o.look1 ?? top];
      if (o.down) [a, b] = [b, a];
      return apply(camera, pos, slerpAim(pos, a, b, p), fov, o);
    },
    // CAM13 Whip pan (in-shot): hold on look0, swing to the subject in ~0.1 of the shot (0.3–0.4 s), hold. Returns blur
    // 0..1 (swing speed): apply it in `after` (camfx clears the canvas filter for in-shot frames): E.gl.style.filter = `blur(${b*10}px)`.
    whipPan(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        size = o.size ?? 'med',
        aim = S.aim(size),
        at = o.at ?? 0.45,
        w = o.w ?? 0.12;
      const pos = o.pos ? o.pos.clone() : around(S, aim, o.from ?? 0, sizeDist(o, S, size, fov), o.height ?? 0);
      const a0 = o.look0
        ? o.look0.clone()
        : pos.clone().add(
            aim
              .clone()
              .sub(pos)
              .applyAxisAngle(V(0, 1, 0), o.pan ?? -1.4)
          );
      const u = win(f, at, at + w),
        p = inOut(u) + (o.overshoot ?? 0.04) * Math.sin(Math.PI * cl((f - at - w) / (w * 1.5))) * (u >= 1 ? 1 : 0);
      const blur = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
      return apply(camera, pos, slerpAim(pos, a0, aim, p), fov, o, {blur});
    },
    // OBJ06 Top down / OBJ15 top-down spiral / CAM42 drone dive: straight down, dropping toward the subject while the frame
    // rotates (rot0 -> rot1). Plans, beds, tables, someone on the floor.
    topDown(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o, 0.35),
        c = o.look ? o.look.clone() : S.base.clone().add(V(0, o.dy ?? 0.3 * S.H, 0));
      const h = L(o.h0 ?? 5.5 * S.H, o.h1 ?? 2.2 * S.H, p),
        r = L(o.rot0 ?? 0, o.rot1 ?? 0.7, p) + (o.from ?? 0);
      return apply(camera, V(c.x, c.y + h, c.z + 0.001), c, fov, o, {up: V(Math.sin(r), 0, -Math.cos(r))});
    },
    // CAM29 Low-angle hero + ACT06 hero low arc: lens near the floor looking up ~30°, a short arc round the front while it
    // rises a little. Power, the hero beat, the "he's back" shot.
    heroRise(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o),
        size = o.size ?? 'full',
        aim = S.aim(size);
      const a = L(o.a0 ?? -0.5, o.a1 ?? 0.25, p) + (o.from ?? 0),
        d = L(sizeDist(o, S, size, fov, 'dist0'), o.dist1 ?? 0.8 * sizeDist(o, S, size, fov), p);
      const y = S.base.y + L(o.y0 ?? 0.06 * S.H, o.y1 ?? 0.22 * S.H, p);
      const pos = around(S, aim, a, d, 0);
      pos.y = y;
      return apply(camera, pos, aim, fov, o);
    },
    // CAM12 OTS / CAM35 OTS push in: behind opts.over's shoulder onto the target, closing in while drifting toward the
    // shoulder side. The shoulder takes ~a quarter of the frame; side = 1 right shoulder, -1 left.
    overShoulder(camera, f, o = {}) {
      const S = subject(o.target, o),
        F = subject(o.over, {}),
        fov = o.fov ?? 70,
        p = prog(f, o),
        aim = S.aim('close');
      const sh = F.aim('close'),
        dir = aim.clone().sub(sh).setY(0).normalize(),
        right = V(-dir.z, 0, dir.x),
        side = o.side ?? 1;
      const back = L(o.back0 ?? 0.55 * F.H, o.back1 ?? 0.3 * F.H, p),
        off = L(o.side0 ?? 0.3, o.side1 ?? 0.22, p) * F.H * side;
      const pos = sh
        .clone()
        .sub(dir.clone().multiplyScalar(back))
        .add(right.multiplyScalar(off))
        .add(V(0, o.height ?? 0.05 * F.H, 0));
      return apply(camera, pos, aim, fov, o, {focus: aim});
    },
    // OBJ16 Product spin / PRD06 glambot: a turntable that enters spinning and brakes on a cubic to a dead stop on the
    // beauty angle at `stop` (0.7 of the shot), while the camera creeps in, low (just under the top). spin:'object'
    // turns the prop itself (background holds); default turns the camera round it.
    turntable(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        u = cl(f / (o.stop ?? 0.7)),
        turns = o.turns ?? 0.8,
        aim = S.aim('med');
      const spin = -(turns * 2 * Math.PI) * Math.pow(1 - u, 3); // 0 at the stop, enters at full speed
      const d = L(o.dist0 ?? 1.2 * distFor('med', S.H, fov), o.dist1 ?? distFor('med', S.H, fov), smoother(f));
      if (o.spin === 'object' && o.target.isObject3D) {
        o.target.rotation.y = (o.ry ?? 0) + spin;
        return apply(camera, around(S, aim, o.from ?? 0.6, d, o.height ?? 0.3 * S.H), aim, fov, o);
      }
      return apply(camera, around(S, aim, (o.from ?? 0.6) + spin, d, o.height ?? 0.3 * S.H), aim, fov, o);
    },
    // CAM16 FPV / ONE03 interior one-take / OBJ09 through a doorway: a low glide along a smooth path (opts.path: world
    // points, centripetal Catmull-Rom) that looks ahead, banks into turns and settles its aim on the target at the end.
    fpvGlide(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        aim = S.aim(o.size ?? 'med');
      const pts =
        o.path ||
        (() => {
          const dir = dirOf(S, o.from ?? 0),
            rt = V(dir.z, 0, -dir.x),
            d = distFor('med', S.H, fov);
          return [
            aim
              .clone()
              .add(dir.clone().multiplyScalar(3.2 * d))
              .add(V(0, 0.7 * S.H, 0)),
            aim
              .clone()
              .add(dir.clone().multiplyScalar(2 * d))
              .add(rt.multiplyScalar(0.5 * d))
              .add(V(0, 0.15 * S.H, 0)),
            aim
              .clone()
              .add(dir.clone().multiplyScalar(0.9 * d))
              .add(V(0, 0.02 * S.H, 0))
          ];
        })();
      const key = pts
        .map(p =>
          p
            .toArray()
            .map(x => x.toFixed(3))
            .join(',')
        )
        .join(';');
      let curve = CURVES.get(key);
      if (!curve) {
        curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        CURVES.set(key, curve);
      }
      const u = prog(f, o, 0.2),
        pos = curve.getPointAt(u);
      const ahead = curve.getPointAt(Math.min(1, u + (o.lead ?? 0.12))),
        lw = smoother(win(f, o.settle ?? 0.45, 1));
      const t1 = curve.getTangentAt(Math.max(0, u - 0.02)),
        t2 = curve.getTangentAt(Math.min(1, u + 0.02));
      const turn = (t1.x * t2.z - t1.z * t2.x) / 0.04; // heading change per unit u (left turn > 0)
      const roll = cl(turn * (o.bank ?? 0.06), -0.3, 0.3) * (1 - lw);
      const look = ahead.lerp(aim, lw);
      return apply(camera, pos, look, fov, o, {roll});
    },
    // CAM11 Tracking side / OBJ04 truck past (parallax) / CAM37 slider portrait: slide sideways across the subject with
    // the aim held on it, so the background slides behind. parallel:true keeps the lens direction instead (truck past).
    truck(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o),
        size = o.size ?? 'med',
        aim = S.aim(size),
        d = sizeDist(o, S, size, fov);
      const dir = dirOf(S, o.from ?? 0),
        rt = V(dir.z, 0, -dir.x),
        w = o.width ?? 0.55 * d;
      const pos = aim
        .clone()
        .add(dir.clone().multiplyScalar(d))
        .add(rt.clone().multiplyScalar(L(-w, w, p) * (o.side ?? 1)))
        .add(V(0, o.height ?? 0, 0));
      return apply(camera, pos, o.parallel ? pos.clone().sub(dir) : aim, fov, o);
    },
    // OBJ07 Rack focus + CAM37 slider: a slow slide past a foreground thing (opts.fg) while focus pulls from fg to the
    // subject on a motivated beat (rackAt..rackAt+rackDur). Focus goes through E.camLook, so it needs E; the DOF must be
    // strong enough to see it (createReel post.dof, or this reel's own DOF), otherwise it plays as a slider.
    rackDolly(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        p = prog(f, o),
        size = o.size ?? 'med',
        aim = S.aim(size),
        d = sizeDist(o, S, size, fov);
      const dir = dirOf(S, o.from ?? 0),
        rt = V(dir.z, 0, -dir.x),
        w = o.width ?? 0.25 * d;
      const pos = aim
        .clone()
        .add(dir.clone().multiplyScalar(L(d, d * (1 - (o.push ?? 0.12)), p)))
        .add(rt.multiplyScalar(L(-w, w, p)))
        .add(V(0, o.height ?? 0, 0));
      const fg = o.fg ? (o.fg.isVector3 ? o.fg.clone() : subject(o.fg, {}).aim('close')) : pos.clone().lerp(aim, 0.3);
      const r = smoother(win(f, o.rackAt ?? 0.45, (o.rackAt ?? 0.45) + (o.rackDur ?? 0.2)));
      const look = fg.clone().lerp(aim, L(0.55, 0.85, r));
      return apply(camera, pos, look, fov, o, {focus: fg.clone().lerp(aim, r)});
    },
    // CAM14 Handheld / CAM47 handheld push: the operator's slow body drift (position float + a 6% creep in) under camfx's
    // wobble. Low frequency only: the tremor is camfx's job.
    handheldDrift(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        size = o.size ?? 'med',
        aim = S.aim(size),
        d = sizeDist(o, S, size, fov) * (1 - (o.push ?? 0.06) * smoother(f));
      const n = (o.cycles ?? 0.8) * 2 * Math.PI * f,
        a = (o.amp ?? 1) * S.H,
        sd = o.seed ?? 1.3;
      const pos = around(S, aim, (o.from ?? 0) + 0.035 * Math.sin(n + sd), d, (o.height ?? 0) + 0.03 * a * Math.sin(1.7 * n + 2 * sd));
      pos.add(V(0.02 * a * Math.sin(1.3 * n + sd), 0, 0.015 * a * Math.cos(0.9 * n)));
      return apply(camera, pos, aim.clone().add(V(0.012 * a * Math.sin(1.1 * n + 3 * sd), 0.01 * a * Math.sin(0.7 * n), 0)), fov, o);
    },
    // OBJ10 Crash zoom / ACT03: a fixed wide frame, then a snap zoom (70 -> 22 FOV in ~0.08 of the shot) with the aim
    // moving onto the face, then a hold (shock or punchline). Give the shot 2 s so the lock reads.
    crashZoom(camera, f, o = {}) {
      const S = subject(o.target, o),
        size = o.size ?? 'xclose',
        aim = S.aim(size),
        wideAim = o.look0 ?? S.aim('full'),
        at = o.at ?? 0.3,
        w = o.w ?? 0.08;
      const fov0 = o.fov0 ?? 70,
        fov1 =
          o.fov1 ??
          2 * THREE.MathUtils.radToDeg(Math.atan(((SIZES[size] || SIZES.xclose).v * S.H) / 2 / (o.dist ?? distFor('full', S.H, fov0))));
      const pos = o.pos ? o.pos.clone() : around(S, aim, o.from ?? 0, o.dist ?? distFor('full', S.H, fov0), o.height ?? 0);
      const p = outCubic(win(f, at, at + w));
      // zoom is exponential in FOV-space so the snap feels even
      const fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.exp(L(Math.log(tanH(fov0)), Math.log(tanH(fov1)), p))));
      return apply(camera, pos, wideAim.clone().lerp(aim, p), fov, o);
    },
    // CAM10 Steadicam lead: the camera walks backwards in front of a moving character, holding a medium on the face; the
    // subject gains a little (dist1). Use while the character walks (E.walk / mocap) and moves along its facing.
    leadWalk(camera, f, o = {}) {
      const S = subject(o.target, o),
        fov = o.fov ?? 70,
        size = o.size ?? 'med',
        aim = S.aim(size),
        p = smoother(f);
      const d = L(sizeDist(o, S, size, fov, 'dist0'), o.dist1 ?? 0.85 * sizeDist(o, S, size, fov), p);
      return apply(
        camera,
        around(S, aim, (o.from ?? 0) + (o.drift ?? 0.15) * Math.sin(Math.PI * f), d, o.height ?? 0.03 * S.H),
        aim,
        fov,
        o
      );
    }
  };

  const CURVES = new Map();
  // turn the aim from a to b around the camera at pos (constant angular speed path, keeps distance sane)
  function slerpAim(pos, a, b, t) {
    const da = a.clone().sub(pos),
      db = b.clone().sub(pos),
      la = da.length(),
      lb = db.length();
    da.normalize();
    db.normalize();
    // interpolate yaw/pitch (not quaternions: keeps the horizon level)
    const yp = d => [Math.atan2(d.x, d.z), Math.asin(cl(d.y, -1, 1))];
    const [ya, pa] = yp(da),
      [yb, pb] = yp(db);
    let dy = yb - ya;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    const y = ya + dy * t,
      pi = L(pa, pb, t),
      r = L(la, lb, t);
    return pos.clone().add(V(Math.sin(y) * Math.cos(pi), Math.sin(pi), Math.cos(y) * Math.cos(pi)).multiplyScalar(r));
  }

  // one line per move, with the source template ids (KIT.md lists the same)
  const INFO = {
    pushIn: ['CAM03, CAM38, CAM27', 'push in med -> close: the realisation (dutch: roll for unease)'],
    pullBack: ['CAM04', 'pull back close -> wide with a lift: isolation, or reveal the room'],
    dollyZoom: ['CAM05, CAM40', 'vertigo: FOV narrows while the camera backs off, subject size holds (once per reel)'],
    orbit: ['CAM06, OBJ02', 'orbit at a held size: energy, a turning point'],
    arcRise: ['CAM25, CAM41', '~70° arc while rising: a moment growing into the room, end of a beat'],
    craneUp: ['CAM07, CAM22', 'rise up and back, tilting down: release, aftermath'],
    craneDown: ['CAM08', 'descend from high-wide to an eye-level medium: arrival, establishing'],
    panReveal: ['CAM21', 'fixed camera pans from empty set onto the subject'],
    tiltReveal: ['CAM19, OBJ11', 'low fixed camera tilts from feet/base up to the face/top'],
    whipPan: ['CAM13', 'hold, whip to the subject in ~0.35 s, hold (returns blur for `after`)'],
    topDown: ['OBJ06, OBJ15, CAM42', 'overhead drop with a rotating frame: beds, tables, floor plans'],
    heroRise: ['CAM29, ACT06', 'lens near the floor looking up, short arc + rise: the hero beat'],
    overShoulder: ['CAM12, CAM35', "over one character's shoulder onto another, closing in"],
    turntable: ['OBJ16, PRD06', 'product spin that brakes on a cubic onto the beauty angle'],
    fpvGlide: ['CAM16, ONE03, OBJ09', 'low banked glide along a path through the room, settles on the subject'],
    truck: ['CAM11, OBJ04, CAM37', 'sideways slide, aim held: parallax behind the subject'],
    rackDolly: ['OBJ07, CAM37', 'slow slide past a foreground thing, focus pulls to the subject'],
    handheldDrift: ['CAM14, CAM47', 'operator body drift + slight creep (camfx adds the tremor)'],
    crashZoom: ['OBJ10, ACT03', 'wide hold, snap zoom onto the face, hold: shock / punchline'],
    leadWalk: ['CAM10', 'camera backs up ahead of a walking character, medium on the face']
  };
  return {
    ...moves,
    MOVES: Object.keys(moves),
    INFO,
    SIZES,
    distFor,
    subject,
    ease: {trap, smoother, inOut, outCubic},
    win: (lt, t0, t1) => win(lt, t0, t1)
  };
}
