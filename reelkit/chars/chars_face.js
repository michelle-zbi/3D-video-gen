// chars_face.js — modelled toy faces + mitten hands for the R6 characters (replaces painted face textures).
//
//   import {makeFaceRig} from '/reelkit/chars/chars_face.js';
//   const F = makeFaceRig(THREE);
//   F.add(c, {eye:0x2a1a10});          // builds features on c.headGroup, blanks the painted face
//   F.hands(c);                        // rounded mitten hands with a thumb at the end of each arm
//   c.faceRig.set('smile', T)          // smile grin shock sad angry tired closed bliss intense shout sleep
//
// Units: headGroup coords (head box 1.35 x 1.3 x 1.3, front face at z=+.65, centre y=0).
// Expressions are a pure function of (type, T) so parallel render workers agree. T drives blinking.

export function makeFaceRig(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const FZ = 0.655;
  const mat = (c, o = {}) => new THREE.MeshPhysicalMaterial({color: c, roughness: 0.5, ...o});
  const eyeM = mat(0x1a0f0a, {roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05});
  const hiM = new THREE.MeshBasicMaterial({color: 0xffffff});
  const mouthM = mat(0x4a1418, {roughness: 0.7});
  const tongueM = mat(0xe8707e, {roughness: 0.6});
  const teethM = mat(0xfaf6ee, {roughness: 0.3});
  const browM = mat(0x2a1a12, {roughness: 0.7});
  const blushM = new THREE.MeshBasicMaterial({color: 0xff8a8a, transparent: true, opacity: 0.32, depthWrite: false});
  const skinCache = new Map();
  // skin: soft plastic with a warm sheen so it reads as "vinyl toy" rather than flat paint
  function skinMat(hex) {
    if (!skinCache.has(hex))
      skinCache.set(
        hex,
        new THREE.MeshPhysicalMaterial({
          color: hex,
          roughness: 0.55,
          sheen: 0.6,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(hex).lerp(new THREE.Color(0xff6a5a), 0.45),
          clearcoat: 0.15,
          clearcoatRoughness: 0.6
        })
      );
    return skinCache.get(hex);
  }
  const sph = (r, ws = 24, hs = 16) => new THREE.SphereGeometry(r, ws, hs);
  const blankCache = new Map();
  function blank(hex) {
    // plain skin texture for the head's front face
    const k = new THREE.Color(hex).getHexString();
    if (!blankCache.has(k)) {
      const c = document.createElement('canvas');
      c.width = c.height = 8;
      const g = c.getContext('2d');
      g.fillStyle = '#' + k;
      g.fillRect(0, 0, 8, 8);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      blankCache.set(k, t);
    }
    return blankCache.get(k);
  }

  function add(c, {eye = 0x1a0f0a, brow = 0x2a1a12, blush = true} = {}) {
    const hg = c.headGroup,
      skin = c.skin ?? 0xf6c89a,
      sk = skinMat(skin);
    const G = new THREE.Group();
    G.name = 'faceRig';
    hg.add(G);
    // head + limbs get the sheen skin
    c.head.material = c.head.material.map((m, i) =>
      i === 4
        ? new THREE.MeshPhysicalMaterial({
            ...sk,
            map: blank(skin),
            color: 0xffffff,
            sheen: sk.sheen,
            sheenColor: sk.sheenColor,
            sheenRoughness: 0.5
          })
        : sk
    );
    const eM = eye === 0x1a0f0a ? eyeM : mat(eye, {roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05});
    const bM = brow === 0x2a1a12 ? browM : mat(brow, {roughness: 0.7});
    const eyes = [-1, 1].map(s => {
      const e = new THREE.Group();
      e.position.set(s * 0.25, 0.06, FZ - 0.04);
      G.add(e);
      const ball = new THREE.Mesh(sph(0.13), eM);
      ball.scale.set(1, 1.3, 0.55);
      e.add(ball);
      const h1 = new THREE.Mesh(sph(0.032, 10, 8), hiM);
      h1.position.set(-0.035, 0.06, 0.06);
      e.add(h1);
      const h2 = new THREE.Mesh(sph(0.016, 8, 6), hiM);
      h2.position.set(0.035, -0.045, 0.06);
      e.add(h2);
      // eyelid: skin-coloured shell that rotates down over the eye
      const lidP = new THREE.Group();
      e.add(lidP);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), sk);
      lid.scale.set(1, 1.25, 0.62);
      lid.rotation.x = Math.PI / 2;
      lidP.add(lid);
      const lash = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.016, 6, 20, Math.PI), bM);
      lash.scale.set(1, 0.62 * 1.25, 1);
      lash.position.z = 0.002;
      lidP.add(lash);
      return {e, ball, lidP, h1, h2};
    });
    const brows = [-1, 1].map(s => {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.2, 4, 8), bM);
      b.rotation.z = Math.PI / 2;
      const p = new THREE.Group();
      p.position.set(s * 0.27, 0.3, FZ + 0.01);
      p.add(b);
      G.add(p);
      return p;
    });
    const nose = new THREE.Mesh(sph(0.075), sk);
    nose.scale.set(1.15, 0.85, 0.75);
    nose.position.set(0, -0.1, FZ + 0.01);
    G.add(nose);
    const cheeks = blush
      ? [-1, 1].map(s => {
          const m = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), blushM);
          m.position.set(s * 0.43, -0.13, FZ + 0.004);
          m.scale.y = 0.7;
          G.add(m);
          return m;
        })
      : [];
    // mouths (one shown at a time)
    const M = new THREE.Group();
    M.position.set(0, -0.3, FZ + 0.005);
    G.add(M);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.024, 8, 24, Math.PI * 0.8), mouthM);
    smile.rotation.z = Math.PI + Math.PI * 0.1;
    M.add(smile);
    const flat = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.14, 4, 8), mouthM);
    flat.rotation.z = Math.PI / 2;
    M.add(flat);
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 24, Math.PI * 0.7), mouthM);
    frown.rotation.z = Math.PI * 0.15;
    frown.position.y = -0.08;
    M.add(frown);
    const open = new THREE.Group();
    M.add(open);
    {
      const o = new THREE.Mesh(sph(0.13), mouthM);
      o.scale.set(1.15, 1, 0.25);
      open.add(o);
      const t = new THREE.Mesh(sph(0.08), tongueM);
      t.scale.set(1.2, 0.6, 0.3);
      t.position.set(0, -0.06, 0.02);
      open.add(t);
      const te = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.02), teethM);
      te.position.set(0, 0.085, 0.03);
      open.add(te);
      open.userData = {o, t, te};
    }
    const grin = new THREE.Group();
    M.add(grin);
    {
      const shape = new THREE.Shape();
      shape.moveTo(-0.2, 0.02);
      shape.quadraticCurveTo(0, 0.06, 0.2, 0.02);
      shape.quadraticCurveTo(0, -0.3, -0.2, 0.02);
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(shape, 16), mouthM);
      grin.add(gm);
      const te = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.01), teethM);
      te.position.set(0, -0.005, 0.006);
      grin.add(te);
      const tg = new THREE.Mesh(sph(0.06), tongueM);
      tg.scale.set(1.4, 0.5, 0.2);
      tg.position.set(0, -0.12, 0.004);
      grin.add(tg);
    }
    const mouths = {smile, flat, frown, open, grin};
    const id = (c.g.id * 0.6180339) % 1;

    function set(type = 'smile', T = 0) {
      // defaults
      let lid = 0.12,
        lidTilt = 0,
        browY = 0.3,
        browR = 0,
        browIn = 0,
        mouth = 'smile',
        eyeS = 1,
        look = 0,
        openS = 1;
      switch (type) {
        case 'smile':
          break;
        case 'grin':
          mouth = 'grin';
          lid = 0.18;
          browY = 0.33;
          break;
        case 'bliss':
        case 'closed':
          lid = 1;
          mouth = 'smile';
          browY = 0.33;
          break;
        case 'sleep':
          lid = 1;
          mouth = 'open';
          openS = 0.45;
          browY = 0.28;
          break;
        case 'shock':
          lid = 0;
          eyeS = 1.12;
          browY = 0.38;
          mouth = 'open';
          openS = 0.85;
          break;
        case 'shout':
          lid = 0.05;
          browR = 0.35;
          browIn = 0.03;
          mouth = 'open';
          openS = 1.2;
          break;
        case 'sad':
          lid = 0.3;
          lidTilt = -0.35;
          browR = -0.4;
          browY = 0.32;
          mouth = 'frown';
          break;
        case 'angry':
          lid = 0.38;
          lidTilt = 0.35;
          browR = 0.45;
          browY = 0.25;
          browIn = 0.03;
          mouth = 'flat';
          break;
        case 'intense':
          lid = 0.32;
          lidTilt = 0.2;
          browR = 0.3;
          browY = 0.27;
          mouth = 'grin';
          break;
        case 'tired':
          lid = 0.62;
          mouth = 'flat';
          browY = 0.28;
          browR = -0.15;
          break;
        default:
          break;
      }
      // blink: ~every 3 s, 0.12 s long, offset per character
      const bp = (T * 0.33 + id) % 1;
      if (lid < 1 && bp < 0.04) lid = 1;
      eyes.forEach((E, i) => {
        const s = i ? 1 : -1;
        E.ball.scale.set(eyeS, 1.3 * eyeS, 0.55);
        E.h1.visible = E.h2.visible = lid < 0.8;
        E.lidP.rotation.set(0, 0, 0);
        E.lidP.rotation.x = -(1 - lid) * 2.4;
        E.lidP.rotation.z = s * lidTilt;
        E.lidP.visible = lid > 0.02 || true;
        E.lidP.children[0].visible = lid > 0.1;
        E.lidP.children[1].visible = true;
      });
      brows.forEach((b, i) => {
        const s = i ? 1 : -1;
        b.position.set(s * (0.27 - browIn), browY, FZ + 0.01);
        b.rotation.z = -s * browR;
      });
      for (const k in mouths) mouths[k].visible = k === mouth;
      if (mouth === 'open') open.scale.set(1, openS, 1);
    }
    c.faceRig = {set, G, eyes, brows, mouths};
    c.faceM.map = blank(skin);
    set('smile', 0);
    return c.faceRig;
  }

  // mitten hands: palm + thumb at the bottom of each arm (arm pivot at shoulder, arm box spans y 0..-2)
  function hands(c) {
    const sk = skinMat(c.skin ?? 0xf6c89a);
    for (const [a, s] of [
      [c.RA, 1],
      [c.LA, -1]
    ]) {
      const h = new THREE.Group();
      h.position.set(0, -2.05, 0);
      a.add(h);
      const palm = new THREE.Mesh(sph(0.36, 20, 14), sk);
      palm.scale.set(1.05, 0.9, 0.85);
      palm.castShadow = true;
      h.add(palm);
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 4, 10), sk);
      th.position.set(-s * 0.02, 0.05, 0.36);
      th.rotation.x = 0.9;
      th.castShadow = true;
      h.add(th);
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.14, 4, 8), sk);
        f.position.set(s * (0.32 - i * 0.02), -0.18 - i * 0.02, 0.2 - i * 0.2);
        f.rotation.x = 0.2;
        f.castShadow = true;
        h.add(f);
      }
      a.userData.hand = h;
    }
  }
  return {add, hands, skinMat};
}
