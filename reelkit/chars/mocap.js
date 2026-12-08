// reelkit/chars/mocap.js — CC0 mocap-style clips retargeted onto the blocky E.makeChar rig.
//
//   import {loadMocap} from '/reelkit/chars/mocap.js';
//   const MO = await loadMocap(E);                 // after createReel; assets come from reelkit/tools/fetch_assets.sh
//   shots: MO.play(YOU, 'run', T)                  // or MO.play(c, 'wave', lt, {amp: 1.2, parts: 'upper'})
//
// Sources (all CC0, see reelkit/docs/THIRD_PARTY.md):
//   ual   — Quaternius "Universal Animation Library" [Standard], 43 clips, assets/anim/ual/UAL1_Standard.glb
//   robot — RobotExpressive by Tomás Laulhé (Quaternius), three.js examples, assets/anim/robot/RobotExpressive.glb
//
// Retarget: the source skeleton is posed with AnimationMixer.setTime(t) (a pure function of t, no accumulated deltas,
// so out-of-order frames from parallel render workers are identical). From the posed bones we read
//   torso  : a frame from hips->neck and the shoulder line, as a rotation delta from the bind pose -> c.root
//   limbs  : world directions shoulder->hand / hip->ankle (blended with the elbow/knee) -> swing of each block limb
//   head   : head bone world delta, relative to the torso -> c.headPivot
//   hips   : pelvis sway, and feet kept on the ground (lowest foot matches the source's foot height)
// Direction-based retargeting ignores bone axes and proportions, so it works for any humanoid with the bones below.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const SOURCES = {
  ual: {
    url: '/assets/anim/ual/UAL1_Standard.glb',
    hips: 'pelvis',
    neck: 'neck_01',
    head: 'Head',
    arm: {l: ['upperarm_l', 'lowerarm_l', 'hand_l'], r: ['upperarm_r', 'lowerarm_r', 'hand_r']},
    leg: {l: ['thigh_l', 'calf_l', 'foot_l'], r: ['thigh_r', 'calf_r', 'foot_r']}
  },
  robot: {
    url: '/assets/anim/robot/RobotExpressive.glb',
    hips: 'Hips',
    neck: 'Neck',
    head: 'Head',
    arm: {l: ['UpperArmL', 'LowerArmL', 'Palm2L'], r: ['UpperArmR', 'LowerArmR', 'Palm2R']},
    leg: {l: ['UpperLegL', 'LowerLegL', 'FootL'], r: ['UpperLegR', 'LowerLegR', 'FootR']}
  }
};

// friendly names -> [source, clip, defaults]. Clips ending in _Loop (and robot loops) repeat; the rest clamp on their last frame.
const ALIASES = {
  idle: ['ual', 'Idle_Loop'],
  talk: ['ual', 'Idle_Talking_Loop'],
  walk: ['ual', 'Walk_Loop'],
  strut: ['ual', 'Walk_Formal_Loop'],
  jog: ['ual', 'Jog_Fwd_Loop', {torsoW: [0.6, 0.25, 0.35]}],
  run: ['ual', 'Sprint_Loop', {torsoW: [0.55, 0.2, 0.3]}],
  crouch: ['ual', 'Crouch_Idle_Loop'],
  sneak: ['ual', 'Crouch_Fwd_Loop'],
  dance: ['ual', 'Dance_Loop'],
  dance2: ['robot', 'Dance', {loop: true}],
  wave: ['robot', 'Wave', {loop: true, parts: 'upper'}],
  yes: ['robot', 'Yes', {loop: true, parts: 'upper'}],
  no: ['robot', 'No', {loop: true, parts: 'upper'}],
  thumbsup: ['robot', 'ThumbsUp', {parts: 'upper'}],
  sit: ['ual', 'Sitting_Idle_Loop', {knee: 1, ground: false}],
  sitTalk: ['ual', 'Sitting_Talking_Loop', {knee: 1, ground: false}],
  sitDown: ['ual', 'Sitting_Enter', {knee: 1}],
  standUp: ['ual', 'Sitting_Exit', {knee: 1}],
  die: ['ual', 'Death01', {torsoW: [1, 1, 1]}],
  fall: ['ual', 'Death01', {torsoW: [1, 1, 1]}],
  hitChest: ['ual', 'Hit_Chest'],
  hitHead: ['ual', 'Hit_Head'],
  jump: ['ual', 'Jump_Start'],
  air: ['ual', 'Jump_Loop'],
  land: ['ual', 'Jump_Land'],
  roll: ['ual', 'Roll', {torsoW: [1, 1, 1]}],
  punch: ['ual', 'Punch_Cross'],
  jab: ['ual', 'Punch_Jab'],
  push: ['ual', 'Push_Loop'],
  drive: ['ual', 'Driving_Loop', {knee: 1, ground: false}],
  interact: ['ual', 'Interact'],
  pickup: ['ual', 'PickUp_Table'],
  fix: ['ual', 'Fixing_Kneeling'],
  // composites: a clip for the body + procedural arms on top
  panic: ['ual', 'Sprint_Loop', {arms: 'flail', torsoW: [0.4, 0.15, 0.3]}],
  flail: ['ual', 'Jump_Loop', {arms: 'flail'}]
};

export async function loadMocap(E, {sources = ['ual', 'robot'], base = ''} = {}) {
  const {THREE} = E;
  const V3 = THREE.Vector3,
    Q = THREE.Quaternion;
  const loader = new GLTFLoader(),
    _m = new THREE.Matrix4();
  const SRC = {};
  for (const id of sources) {
    const S = SOURCES[id];
    let g;
    try {
      g = await loader.loadAsync(base + S.url);
    } catch (e) {
      throw new Error(`mocap: ${S.url} missing — run reelkit/tools/fetch_assets.sh (${e.message})`);
    }
    const root = g.scene,
      bones = {};
    root.traverse(o => {
      if (o.isBone && !bones[o.name]) bones[o.name] = o;
    });
    const need = [S.hips, S.neck, S.head, ...S.arm.l, ...S.arm.r, ...S.leg.l, ...S.leg.r];
    for (const n of need) if (!bones[n]) throw new Error(`mocap: bone ${n} not in ${S.url}`);
    const mixer = new THREE.AnimationMixer(root);
    const src = {id, S, root, bones, mixer, clips: {}, cur: null};
    for (const c of g.animations) src.clips[c.name] = c;
    root.updateMatrixWorld(true);
    src.bind = readRaw(src);
    // +x side of the source = the char limb at +x (c.RA / c.RL; the rig's "R" limbs sit at +x)
    src.lIsPlusX = src.bind.arm.l[0].x > src.bind.arm.r[0].x;
    src.legLen = src.bind.hips.y; // straight-leg hip height in source units
    src.footY0 = Math.min(src.bind.leg.l[2].y, src.bind.leg.r[2].y);
    src.torsoQ0 = torsoQ(src.bind);
    src.headQ0 = src.bind.headQ.clone();
    SRC[id] = src;
  }

  function readRaw(src) {
    const {S, bones} = src,
      p = n => bones[n].getWorldPosition(new V3());
    return {
      hips: p(S.hips),
      neck: p(S.neck),
      headQ: bones[S.head].getWorldQuaternion(new Q()),
      arm: {l: S.arm.l.map(p), r: S.arm.r.map(p)},
      leg: {l: S.leg.l.map(p), r: S.leg.r.map(p)}
    };
  }
  function torsoQ(r) {
    const u = r.neck.clone().sub(r.hips).normalize();
    const s = r.arm.l[0].clone().sub(r.arm.r[0]);
    s.addScaledVector(u, -s.dot(u)).normalize();
    const f = new V3().crossVectors(s, u).normalize();
    _m.makeBasis(s, u, f);
    return new Q().setFromRotationMatrix(_m);
  }

  // pose the source skeleton at time t — pure function of (clip, t)
  function pose(src, clipName, t, loop) {
    const clip = src.clips[clipName];
    if (!clip) throw new Error(`mocap: no clip ${clipName} in ${src.id}`);
    if (src.cur !== clipName) {
      src.mixer.stopAllAction();
      const a = src.mixer.clipAction(clip);
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = true;
      a.play();
      src.cur = clipName;
    }
    const d = clip.duration,
      tt = loop ? ((t % d) + d) % d : Math.min(Math.max(t, 0), d - 1e-4);
    src.mixer.setTime(tt); // resets every action to 0 then advances by tt: no history
    src.root.updateMatrixWorld(true);
    return readRaw(src);
  }

  // retargeted pose in char-local terms (pure data, cacheable)
  function sample(name, t, o = {}) {
    const [sid, clipName, def = {}] = ALIASES[name] || [o.source || 'ual', name];
    const src = SRC[sid];
    if (!src) throw new Error(`mocap: source ${sid} not loaded`);
    const loop = def.loop ?? /_Loop$/.test(clipName);
    const r = pose(src, clipName, t, loop);
    const k = 2 / src.legLen; // source units -> char units (char hip height = 2)
    const tq = torsoQ(r).multiply(src.torsoQ0.clone().invert());
    const kn = o.knee ?? def.knee ?? 0.3,
      el = o.elbow ?? def.elbow ?? 0.25;
    const dir = (a, b, c, w) => {
      const ac = c.clone().sub(a).normalize(),
        ab = b.clone().sub(a).normalize();
      return ac.lerp(ab, w).normalize();
    };
    const P = r.arm,
      Lg = r.leg,
      plus = src.lIsPlusX ? 'l' : 'r',
      minus = src.lIsPlusX ? 'r' : 'l';
    return {
      def,
      torso: tq,
      headW: r.headQ.clone().multiply(src.headQ0.clone().invert()), // head world delta; made torso-relative in apply()
      arm: {p: dir(...P[plus], el), m: dir(...P[minus], el)},
      leg: {p: dir(...Lg[plus], kn), m: dir(...Lg[minus], kn)},
      sway: new V3((r.hips.x - src.bind.hips.x) * k, 0, (r.hips.z - src.bind.hips.z) * k),
      hipY: r.hips.y * k,
      footLift: (Math.min(Lg.l[2].y, Lg.r[2].y) - src.footY0) * k
    };
  }

  const DOWN = new V3(0, -1, 0),
    I = new Q(),
    _q = new Q(),
    _v = new V3();
  const ss = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  // keep block limbs from swinging into the torso / the other leg (source rigs are much narrower than R6)
  function clampSide(d, side, minOut) {
    const fz = 1 - ss(0.3, 0.65, Math.abs(d.z));
    const m = minOut * fz;
    if (side * d.x < m) {
      d.x = side * m;
      d.normalize();
    }
    return d;
  }

  function limbQ(dWorldLocal, amp) {
    _q.setFromUnitVectors(DOWN, dWorldLocal);
    return amp === 1 ? _q.clone() : I.clone().slerp(_q, amp);
  }

  // apply a sampled pose to a char. weight < 1 blends from whatever pose the char already has (layering / crossfades)
  function apply(c, s, o = {}) {
    const amp = o.amp ?? 1,
      w = o.weight ?? 1,
      parts = o.parts ?? s.def.parts ?? 'all';
    const doUp = parts === 'all' || parts === 'upper' || parts === 'arms',
      doLow = parts === 'all' || parts === 'lower' || parts === 'legs';
    const doTorso = parts === 'all' || (parts === 'upper' && o.torso !== false);
    // torso: per-axis weights (pitch=lean, yaw=shoulder twist, roll). Source rigs twist a lot when they pump their arms,
    // which reads as wobble on a rigid R6 torso, so twist/roll are damped by default.
    const tw = o.torsoW ?? s.def.torsoW ?? [1, 0.35, 0.5];
    const te = new THREE.Euler().setFromQuaternion(s.torso, 'YXZ');
    te.set(te.x * tw[0] * amp, te.y * tw[1] * amp, te.z * tw[2] * amp, 'YXZ');
    const tq = doTorso ? new Q().setFromEuler(te) : c.root.quaternion.clone();
    const inv = tq.clone().invert();
    const set = (obj, q) => {
      if (w >= 1) obj.quaternion.copy(q);
      else obj.quaternion.slerp(q, w);
    };
    if (doTorso) set(c.root, tq);
    if (doUp) {
      for (const [lim, d, side] of [
        [c.RA, s.arm.p, 1],
        [c.LA, s.arm.m, -1]
      ]) {
        const dl = clampSide(d.clone().applyQuaternion(inv), side, 0.06);
        set(lim, limbQ(dl, amp));
      }
      if (o.head !== false) {
        const hq = inv.clone().multiply(s.headW);
        set(c.headPivot, I.clone().slerp(hq, Math.min(1, amp) * (o.headAmp ?? 0.8)));
      }
    }
    // R6 legs are wide blocks side by side, so source stances read too wide: damp the sideways spread (legSpread, default .55)
    if (doLow)
      for (const [lim, d, side] of [
        [c.RL, s.leg.p, 1],
        [c.LL, s.leg.m, -1]
      ]) {
        const dl = d.clone().applyQuaternion(inv);
        dl.x *= o.legSpread ?? 0.55;
        dl.normalize();
        set(lim, limbQ(clampSide(dl, side, 0), amp));
      }
    if (parts === 'all' || doLow) {
      // root position: pivot the torso rotation about the hips, add sway, and keep the lowest foot on the source's foot height
      const pv = _v.set(0, 2, 0).applyQuaternion(c.root.quaternion);
      const px = s.sway.x * amp - pv.x,
        pz = s.sway.z * amp - pv.z;
      let py;
      if (o.ground ?? s.def.ground ?? true) {
        let lo = Infinity;
        for (const [lim, hx] of [
          [c.RL, 0.5],
          [c.LL, -0.5]
        ]) {
          const e = new V3(0, -2, 0)
            .applyQuaternion(lim.quaternion)
            .add(new V3(hx, 2, 0))
            .applyQuaternion(c.root.quaternion);
          lo = Math.min(lo, e.y);
        }
        py = Math.max(0, s.footLift) - lo;
      } else py = 2 - pv.y + (s.hipY - 2) * (o.hipAmp ?? 0);
      const tp = new V3(px, py, pz);
      if (w >= 1) c.root.position.copy(tp);
      else c.root.position.lerp(tp, w);
    }
    // composites: procedural arm overlay
    const arms = o.arms ?? s.def.arms;
    if (arms === 'flail') {
      const T = o._t ?? 0;
      for (const [lim, side, ph] of [
        [c.RA, 1, 0],
        [c.LA, -1, 2.1]
      ]) {
        const a = Math.sin(T * 13 + ph),
          b = Math.sin(T * 7.3 + ph * 1.7);
        lim.rotation.set(-0.4 + b * 0.5, 0, side * (2.55 + a * 0.45));
      }
      c.headPivot.rotation.set(-0.15 + Math.sin(T * 9) * 0.08, Math.sin(T * 6.1) * 0.35, 0);
    }
    if (E.D && E.D.sync) E.D.sync(c);
  }

  // MO.play(c, name, t, {speed, phase, amp, parts, weight, knee, elbow, ground, head, arms})
  function play(c, name, t, o = {}) {
    const tt = t * (o.speed ?? 1) + (o.phase ?? 0);
    const s = sample(name, tt, o);
    apply(c, s, {...o, _t: tt});
    return s;
  }
  const clipInfo = name => {
    const [sid, cn] = ALIASES[name] || ['ual', name];
    const cl = SRC[sid]?.clips[cn];
    return cl ? {source: sid, clip: cn, duration: cl.duration} : null;
  };

  return {
    play,
    sample,
    apply,
    clipInfo,
    ALIASES,
    SRC,
    names: Object.keys(ALIASES),
    clips: Object.fromEntries(Object.entries(SRC).map(([k, s]) => [k, Object.keys(s.clips)]))
  };
}
