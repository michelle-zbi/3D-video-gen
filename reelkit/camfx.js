// reelkit/camfx.js — camera feel for storytime reels (learned from ref10, the "chalk line" horror reel).
//
// 1. CUT SETTLE: every new shot lands ~13% punched-in, tilted (roll ±0.05 rad, yaw ±0.035, alternating
//    direction per shot) with a little random jolt, then eases back to the framed shot over ~0.32 s.
// 2. HANDHELD: constant low-frequency wobble (yaw/pitch ~0.3°, roll ~0.5°) on every frame.
// 3. FLASH: optional 2–3 frame white/blue flash on dramatic cuts (lightning-style).
//
// Pure function of time (parallel-render safe). Call AFTER the shot has set the camera, BEFORE composer.render().
//
//   import {makeCamFX} from '/reelkit/camfx.js';
//   const FX = makeCamFX({flashEl: document.getElementById('wflash')});   // flashEl optional (full-screen div, opacity 0)
//   window.renderAt = T => {
//     ...find shot idx + lt (seconds since the shot's cut)...; FX.sub(null);
//     shots[name](lt, f, T);           // a shot with internal sub-cuts calls FX.sub(subLt) so each sub-cut also settles
//     FX.apply(camera, T, lt, idx);    // settle + handheld
//     FX.flash(lt, FLASH_SHOTS.has(name));
//     composer.render();
//   };
// 4. WHIP PAN (opt-in, whip>0): each hard cut whips in from the side for ~0.14 s with a short blur (blurEl = the WebGL canvas).
// 5. ZOOM KICKS (opt-in): FX.kicks = [T, ...] (e.g. keyword start times) -> a quick 7% punch-in that decays in 0.25 s.
// Note: overlays projected with OV.nameTag inside the shot use the pre-shake camera (offset is tiny).
export function makeCamFX({
  flashEl = null,
  blurEl = null,
  settle = 0.32,
  punch = 0.13,
  roll = 0.05,
  yaw = 0.035,
  wobble = 1,
  whip = 0,
  whipT = 0.14,
  kick = 0.07
} = {}) {
  const hash = n => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const sn = (t, a) => Math.sin(t * 1.3 + a) * 0.5 + Math.sin(t * 2.9 + a * 1.7) * 0.3 + Math.sin(t * 6.1 + a * 2.3) * 0.2;
  let SUB = null;
  const fx = {
    kicks: [],
    sub(x) {
      SUB = x;
    },
    apply(camera, T, lt, idx) {
      if (SUB != null) {
        idx += Math.floor(SUB * 7) + 3;
        lt = SUB;
      }
      const k = Math.max(0, 1 - lt / settle),
        s = k * k * (3 - 2 * k),
        dir = idx % 2 ? 1 : -1,
        J = s * s;
      camera.rotateY(sn(T, 1) * 0.006 * wobble + dir * yaw * s + (hash(T * 97) - 0.5) * 0.02 * J);
      camera.rotateX(sn(T, 4) * 0.005 * wobble - 0.02 * s + (hash(T * 89) - 0.5) * 0.02 * J);
      camera.rotateZ(sn(T, 7) * 0.008 * wobble + dir * roll * s);
      let kf = 0;
      for (const k of fx.kicks) if (T >= k && T < k + 0.25) kf = Math.max(kf, (1 - (T - k) / 0.25) ** 2);
      camera.fov *= (1 - punch * s) * (1 - kick * kf);
      const w = whip && SUB == null && idx > 0 ? Math.max(0, 1 - lt / whipT) ** 2 : 0; // no whip on frame 0: the hook frame must be sharp
      if (w) camera.rotateY(dir * whip * w);
      if (blurEl) blurEl.style.filter = w > 0.05 ? `blur(${(w * 10).toFixed(1)}px)` : '';
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    },
    flash(lt, on) {
      if (flashEl) flashEl.style.opacity = on && lt < 0.1 ? (lt < 0.04 ? 0.85 : 0.4) : 0;
    }
  };
  return fx;
}
