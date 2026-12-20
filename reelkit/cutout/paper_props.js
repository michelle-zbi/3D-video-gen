// reelkit/cutout/paper_props.js — flat, code-drawn paper props for cutout characters (reels/deadbulb, 2026-12-20).
// Same drawing language as cutout/chars.js: flat fill, thick ink line, white paper rim. A held prop is a plane parented to a
// cutout's arm (so it billboards and mirrors with the puppet). Text on a held prop would mirror when the puppet faces left,
// so these props carry no text; put readouts in the 2D overlay instead.
//
//   import {paperProp, hold, PAPER} from '/reelkit/cutout/paper_props.js';
//   const GUN = PAPER.testerGun(E);           // states: GUN.state('off'|'fine'|'dead')
//   hold(DAD, GUN);                           // into the front hand (RA), pointing along the arm; per frame after the pose
//   GUN.tip(V())                              // world position of the probe tip (after hold + CUT frame)
//   const PATCH = PAPER.reindeer(E); onTorso(LADY, PATCH, 0, 2.5, .9)   // sweater motif
import * as THREE from 'three';

const INK = '#1c1622';

/** A flat prop: rect [x0,y0,x1,y1] in units (y up), draw(g, state) in those units. states: list of state names (one texture each). */
export function paperProp(E, {rect, draw, states = ['default'], ppu = 220, z = 0.25, order = 7, label}) {
  const [x0, y0, x1, y1] = rect;
  const tex = {};
  for (const st of states) {
    const cv = document.createElement('canvas');
    cv.width = Math.round((x1 - x0) * ppu);
    cv.height = Math.round((y1 - y0) * ppu);
    const g = cv.getContext('2d');
    g.setTransform(ppu, 0, 0, -ppu, -x0 * ppu, y1 * ppu);
    g.lineJoin = g.lineCap = 'round';
    draw(g, st);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    tex[st] = t;
  }
  const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  geo.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const mat = new THREE.MeshBasicMaterial({map: tex[states[0]], alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false});
  mat.userData.noToon = true;
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = order;
  m.position.z = z;
  m.userData.paper = true;
  m.userData.cutout = true; // look/cutout.js prepass: alpha-cut, so the ink follows the drawing, not the plane
  const g = new THREE.Group();
  g.add(m);
  g.mesh = m;
  g.state = st => {
    if (tex[st]) mat.map = tex[st];
    return g;
  };
  g.tint = col => (mat.color.set(col), g);
  g.visible = false;
  if (label && E.handmade) E.handmade(g, label);
  if (E.transient) E.transient(g);
  return g;
}

// fill + ink + paper rim for the current path
function inked(g, fill, w = 0.06, rim = true) {
  if (rim) {
    g.strokeStyle = '#f7f1e3';
    g.lineWidth = w + 0.1;
    g.stroke();
  }
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  g.strokeStyle = INK;
  g.lineWidth = w;
  g.stroke();
}
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
function shade(g, fn, col = 'rgba(28,22,34,.22)') {
  g.save();
  g.clip();
  g.fillStyle = col;
  fn(g);
  g.restore();
}

/** Put a paper prop in a cutout's hand (RA = front arm). Call each frame after the arm pose. ang: extra rotation. */
export function hold(c, p, {arm = 'RA', ang = 0, dx = 0.05, dy = -1.72, scale = 1} = {}) {
  const A = c[arm];
  if (p.parent !== A) A.add(p);
  p.position.set(dx, dy, 0);
  p.rotation.set(0, 0, -Math.PI / 2 + ang);
  p.scale.setScalar(scale);
  p.mesh.position.z = arm === 'RA' ? 0.26 : -0.2;
  p.visible = true;
  return p;
}
/** Stick a flat motif on a cutout's torso (sweater pattern). x, y in root units. */
export function onTorso(c, p, x = 0, y = 2.5, s = 1) {
  if (p.parent !== c.root) c.root.add(p);
  p.position.set(x, y, 0);
  p.rotation.set(0, 0, 0);
  p.scale.setScalar(s);
  p.mesh.position.z = 0.04;
  p.mesh.renderOrder = 2.5;
  p.visible = true;
  return p;
}

export const PAPER = {
  /** Bulb tester gun (LightKeeper-style): grip at the origin, probe tip at +x. states off | fine | dead (the window light). */
  testerGun(E) {
    const p = paperProp(E, {
      rect: [-0.45, -0.95, 1.75, 0.65],
      states: ['off', 'fine', 'dead'],
      label: 'bulb tester gun',
      draw(g, st) {
        // grip
        g.beginPath();
        g.moveTo(-0.22, 0.2);
        g.lineTo(0.18, 0.2);
        g.lineTo(0.12, -0.78);
        g.quadraticCurveTo(-0.05, -0.86, -0.28, -0.76);
        g.closePath();
        inked(g, '#2a2a30');
        // trigger
        g.beginPath();
        g.moveTo(0.22, 0.05);
        g.quadraticCurveTo(0.42, -0.08, 0.3, -0.32);
        g.lineTo(0.2, -0.24);
        g.closePath();
        inked(g, '#c8c8c8', 0.045, false);
        // body
        rr(g, -0.32, 0.0, 1.55, 0.5, 0.16);
        inked(g, '#f28a1c');
        rr(g, -0.32, 0.0, 1.55, 0.5, 0.16);
        shade(g, x => x.fillRect(-0.4, -0.1, 1.8, 0.16));
        // nose cone + probe
        g.beginPath();
        g.moveTo(1.2, 0.42);
        g.lineTo(1.48, 0.33);
        g.lineTo(1.48, 0.17);
        g.lineTo(1.2, 0.08);
        g.closePath();
        inked(g, '#2a2a30', 0.05, false);
        g.beginPath();
        g.moveTo(1.46, 0.25);
        g.lineTo(1.68, 0.25);
        g.lineWidth = 0.07;
        g.strokeStyle = '#b8b8bc';
        g.stroke();
        // window light
        const col = st === 'fine' ? '#38e05a' : st === 'dead' ? '#ff3b3b' : '#3a3d44';
        rr(g, 0.42, 0.15, 0.48, 0.22, 0.06);
        inked(g, col, 0.04, false);
        if (st !== 'off') {
          g.fillStyle = 'rgba(255,255,255,.7)';
          g.fillRect(0.47, 0.27, 0.16, 0.05);
        }
        // grip stripes
        g.strokeStyle = 'rgba(255,255,255,.25)';
        g.lineWidth = 0.03;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(-0.17 + i * 0.02, -0.2 - i * 0.18);
          g.lineTo(0.1 - i * 0.01, -0.2 - i * 0.18);
          g.stroke();
        }
      }
    });
    p.tip = (v = new THREE.Vector3()) => {
      p.mesh.updateWorldMatrix(true, false);
      return p.mesh.localToWorld(v.set(1.68, 0.25, 0));
    };
    return p;
  },
  /** Phone held to the ear. */
  phone(E) {
    return paperProp(E, {
      rect: [-0.3, -0.55, 0.3, 0.55],
      label: 'phone',
      draw(g) {
        rr(g, -0.24, -0.5, 0.48, 1.0, 0.08);
        inked(g, '#22232a');
        rr(g, -0.19, -0.4, 0.38, 0.8, 0.04);
        g.fillStyle = '#5aa8ff';
        g.fill();
      }
    });
  },
  /** Clipboard with a form. */
  clipboard(E) {
    return paperProp(E, {
      rect: [-0.6, -0.8, 0.6, 0.8],
      label: 'clipboard',
      draw(g) {
        rr(g, -0.52, -0.72, 1.04, 1.44, 0.06);
        inked(g, '#a8743a');
        rr(g, -0.42, -0.62, 0.84, 1.16, 0.02);
        inked(g, '#fbf8ee', 0.035, false);
        g.strokeStyle = '#8a8a96';
        g.lineWidth = 0.035;
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.moveTo(-0.32, 0.36 - i * 0.16);
          g.lineTo(0.32 - (i % 2) * 0.18, 0.36 - i * 0.16);
          g.stroke();
        }
        rr(g, -0.22, 0.56, 0.44, 0.18, 0.04);
        inked(g, '#b8b8c0', 0.035, false);
        // red VIOLATION check
        g.strokeStyle = '#d8232a';
        g.lineWidth = 0.07;
        g.beginPath();
        g.moveTo(-0.3, -0.38);
        g.lineTo(-0.18, -0.5);
        g.lineTo(0.05, -0.22);
        g.stroke();
      }
    });
  },
  /** Duct tape roll (grey). */
  tape(E) {
    return paperProp(E, {
      rect: [-0.5, -0.5, 0.5, 0.5],
      label: 'duct tape roll',
      draw(g) {
        g.beginPath();
        g.arc(0, 0, 0.42, 0, Math.PI * 2);
        inked(g, '#9aa0a8');
        g.beginPath();
        g.arc(0, 0, 0.22, 0, Math.PI * 2);
        inked(g, '#d8c8a0', 0.045, false);
        g.beginPath();
        g.arc(0, 0, 0.14, 0, Math.PI * 2);
        g.fillStyle = '#efe7d6';
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.04;
        g.stroke();
        // loose end
        g.beginPath();
        g.moveTo(0.3, -0.3);
        g.lineTo(0.48, -0.48);
        g.lineTo(0.42, -0.5);
        g.lineTo(0.24, -0.36);
        g.closePath();
        inked(g, '#9aa0a8', 0.035, false);
      }
    });
  },
  /** One loose mini bulb (held between fingers). col: fill. */
  bulb(E, col = '#e8312a', label = 'loose bulb') {
    return paperProp(E, {
      rect: [-0.3, -0.2, 0.3, 0.9],
      label,
      draw(g) {
        rr(g, -0.12, -0.15, 0.24, 0.3, 0.04);
        inked(g, '#1f5a2a', 0.04);
        g.beginPath();
        g.moveTo(-0.14, 0.15);
        g.quadraticCurveTo(-0.24, 0.55, 0, 0.82);
        g.quadraticCurveTo(0.24, 0.55, 0.14, 0.15);
        g.closePath();
        inked(g, col, 0.045);
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.fillRect(-0.08, 0.35, 0.05, 0.22);
      }
    });
  },
  /** The spare-bulb baggie: a zip bag with three bulbs and a strip of clear tape. */
  baggie(E) {
    return paperProp(E, {
      rect: [-0.75, -0.6, 0.75, 0.6],
      label: 'spare bulb baggie',
      draw(g) {
        rr(g, -0.62, -0.5, 1.24, 0.98, 0.06);
        inked(g, 'rgba(220,236,244,.92)', 0.045);
        g.strokeStyle = '#d8232a';
        g.lineWidth = 0.05;
        g.beginPath();
        g.moveTo(-0.58, 0.34);
        g.lineTo(0.58, 0.34);
        g.stroke();
        const C = ['#e8312a', '#2fae4a', '#2f6ee8'];
        C.forEach((c, i) => {
          g.save();
          g.translate(-0.32 + i * 0.32, -0.15);
          g.rotate(-0.5 + i * 0.45);
          g.beginPath();
          g.moveTo(-0.09, -0.15);
          g.quadraticCurveTo(-0.16, 0.12, 0, 0.3);
          g.quadraticCurveTo(0.16, 0.12, 0.09, -0.15);
          g.closePath();
          inked(g, c, 0.035, false);
          rr(g, -0.08, -0.3, 0.16, 0.16, 0.03);
          inked(g, '#1f5a2a', 0.03, false);
          g.restore();
        });
        // two strips of packing tape across the corners (it's taped to the box)
        for (const [x, y, r] of [[-0.42, 0.36, 0.55], [0.42, -0.34, 0.55]]) {
          g.save();
          g.translate(x, y);
          g.rotate(r);
          rr(g, -0.36, -0.09, 0.72, 0.18, 0.02);
          inked(g, 'rgba(236,228,200,.96)', 0.03, false);
          g.restore();
        }
      }
    });
  },
  /** Reindeer head for a sweater (brown face, antlers, red nose). */
  reindeer(E) {
    return paperProp(E, {
      rect: [-0.75, -0.6, 0.75, 0.75],
      label: 'reindeer sweater motif',
      draw(g) {
        g.strokeStyle = '#6a3f1c';
        g.lineWidth = 0.09;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(s * 0.18, 0.2);
          g.lineTo(s * 0.45, 0.62);
          g.moveTo(s * 0.33, 0.43);
          g.lineTo(s * 0.62, 0.42);
          g.moveTo(s * 0.4, 0.53);
          g.lineTo(s * 0.32, 0.7);
          g.stroke();
        }
        g.beginPath();
        g.ellipse(0, -0.05, 0.3, 0.38, 0, 0, Math.PI * 2);
        inked(g, '#a8682e', 0.05, false);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(s * 0.33, 0.12, 0.14, 0.07, s * 0.5, 0, Math.PI * 2);
          inked(g, '#a8682e', 0.04, false);
          g.beginPath();
          g.arc(s * 0.11, 0.05, 0.05, 0, Math.PI * 2);
          g.fillStyle = INK;
          g.fill();
        }
        g.beginPath();
        g.arc(0, -0.27, 0.11, 0, Math.PI * 2);
        inked(g, '#e8232a', 0.04, false);
      }
    });
  }
};
