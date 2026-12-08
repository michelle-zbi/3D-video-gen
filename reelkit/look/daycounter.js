// reelkit/look/daycounter.js — floating "days left" counters over characters' heads (2D overlay, projected every frame).
// Built for reels/grandma ("every lie costs one day"); reusable for any reel with a number/meter over a head.
//
//   import {makeDayCounter} from '/reelkit/look/daycounter.js';
//   const DC = makeDayCounter(E);
//   // inside a shot (pure function of lt):
//   DC.add(c, 29200, {style:'kid', lt, tick:{at:.8, to:29199}});      // ticks at lt=.8: pop + red "-1" floating up
//   DC.add(G, 41, {style:'warm'});                                      // grandma: warm glow
//   DC.mote(YOU, G, k, {strong:true});                                  // glowing "+1" travelling from one counter to the other (k 0..1)
//   // in E.run({... after(){ DC.draw(); }}) — after camfx, so projection uses the final camera; reset() calls DC.clear()
//
// Styles: kid (big cold-white glow), warm (amber), norm (soft white). Size follows the head's on-screen size (readable minimum).
// Options: style, lt, tick {at, to, label='-1', color}, roll {from, to, k} (rolling digits), alpha, scale, label (small text
// under the number, e.g. 'DAYS LEFT'), pulse 0..1 (extra glow), red 0..1 (tint), flicker (0..1 chance per frame of a glitch), up.
export function makeDayCounter(E) {
  const {THREE, camera, V, W, H} = E;
  const STY = {
    kid: {glow: '#9fe6ff', glow2: '#3fb6ff', fill: '#ffffff', k: 0.74, blur: 0.9, min: 46, max: 250},
    warm: {glow: '#ffb347', glow2: '#ff8a1a', fill: '#fff4dc', k: 0.7, blur: 0.8, min: 44, max: 240},
    norm: {glow: '#e8f3ff', glow2: null, fill: '#ffffff', k: 0.56, blur: 0.45, min: 36, max: 200}
  };
  let list = [],
    motes = [];
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => {
    x = clamp(x, 0, 1);
    return 1 - (1 - x) ** 3;
  };
  const mix = (a, b, t) => {
    const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
    const A = p(a),
      B = p(b);
    return (
      '#' +
      A.map((v, i) =>
        Math.round(v + (B[i] - v) * t)
          .toString(16)
          .padStart(2, '0')
      ).join('')
    );
  };
  function proj(p) {
    const v = p.clone().project(camera);
    return {x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, ok: v.z > -1 && v.z < 1};
  }
  // screen anchor over a character's head + head size in px
  function anchor(c, up = 1.0) {
    const s = c.g.scale.y,
      h = E.hp(c),
      cu = V(0, 1, 0).applyQuaternion(camera.quaternion);
    const a = proj(h),
      b = proj(h.clone().add(cu.clone().multiplyScalar(1.6 * s)));
    const t = proj(h.clone().add(cu.multiplyScalar((1.15 + 0.45 * up) * s)));
    return {x: t.x, y: t.y, head: Math.hypot(b.x - a.x, b.y - a.y), ok: a.ok};
  }
  function glowText(g, s, x, y, sz, st, {alpha = 1, red = 0, pulse = 0} = {}) {
    g.save();
    g.globalAlpha = alpha;
    g.font = `900 ${sz}px "Arial Black","Arial Rounded MT Bold",Arial`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const glow = red > 0 ? mix(st.glow, '#ff3030', red) : st.glow;
    g.shadowColor = glow;
    g.fillStyle = glow;
    g.shadowBlur = sz * st.blur * (1 + pulse);
    g.fillText(s, x, y);
    if (st.glow2 || pulse) {
      g.shadowColor = red > 0 ? '#ff2020' : st.glow2 || st.glow;
      g.shadowBlur = sz * (st.blur * 1.8 + pulse * 1.5);
      g.fillText(s, x, y);
    }
    g.shadowBlur = 0;
    g.lineWidth = Math.max(3, sz * 0.085);
    g.strokeStyle = 'rgba(14,18,32,.62)';
    g.strokeText(s, x, y);
    g.fillStyle = red > 0 ? mix(st.fill, '#ff4040', red) : st.fill;
    g.fillText(s, x, y);
    g.restore();
  }
  const DC = {
    STY,
    fmt,
    anchor,
    clear() {
      list = [];
      motes = [];
    },
    add(c, value, o = {}) {
      list.push({c, value, o});
    },
    mote(from, to, k, o = {}) {
      motes.push({from, to, k, o});
    },
    draw() {
      camera.updateMatrixWorld(true);
      const g = E.ox(),
        A = new Map();
      for (const {c, value, o} of list) {
        if (!c.g.visible) continue;
        const st = {...STY[o.style || 'norm'], ...(o.st || {})};
        const an = anchor(c, o.up ?? 1);
        A.set(c, an);
        if (!an.ok) continue;
        let val = value,
          pop = 0,
          red = o.red || 0,
          sz = clamp(an.head * st.k * (o.scale || 1), st.min, st.max);
        if (o.roll) val = o.roll.from + (o.roll.to - o.roll.from) * clamp(o.roll.k, 0, 1);
        const tk = o.tick,
          lt = o.lt ?? 0;
        if (tk && lt >= tk.at) {
          const d = lt - tk.at;
          val = tk.to;
          pop = Math.max(0, 1 - d / 0.35);
          if (!tk.color || tk.color === 'red') red = Math.max(red, Math.max(0, 1 - d / 0.8));
        }
        let s = fmt(val);
        if (o.flicker && E.hash(Math.floor(E.T * 14) + an.x) < o.flicker) s = s.replace(/\d/g, d => String((+d + 7) % 10));
        const k = 1 + 0.32 * pop * pop;
        const x = an.x,
          y = an.y - sz * 0.5;
        g.save();
        g.translate(x, y);
        g.scale(k, k);
        g.translate(-x, -y);
        glowText(g, s, x, y, sz, st, {alpha: o.alpha ?? 1, red, pulse: (o.pulse || 0) + pop * 0.6});
        if (o.label)
          glowText(g, o.label, x, y + sz * 0.62, Math.max(22, sz * 0.26), {...st, blur: 0.3, glow2: null}, {alpha: (o.alpha ?? 1) * 0.95});
        g.restore();
        if (tk && lt >= tk.at && lt < tk.at + 1.3) {
          // floating delta ("-1" red, "+1" gold)
          const d = (lt - tk.at) / 1.3,
            col = tk.color === 'gold' ? '#ffd24a' : '#ff3434';
          const dx = sz * (1.25 + 0.1 * d) + (s.length - 2) * sz * 0.18,
            dy = -sz * (0.15 + 1.2 * ease(d));
          glowText(
            g,
            tk.label || '-1',
            Math.min(W - sz * 0.45, x + dx),
            y + dy,
            sz * 0.62,
            {glow: col, glow2: col, fill: tk.color === 'gold' ? '#fff6cc' : '#ffdede', blur: 0.5},
            {alpha: Math.min(1, (1 - d) * 2.2)}
          );
        }
      }
      for (const {from, to, k, o} of motes) {
        const a = A.get(from) || anchor(from, 1),
          b = A.get(to) || anchor(to, 1);
        if (k <= 0 || k >= 1.0001) continue;
        const sa = clamp(a.head * 0.7, 40, 240),
          sb = clamp(b.head * 0.7, 40, 240);
        const P = t => {
          const ax = a.x,
            ay = a.y - sa * 0.5,
            bx = b.x,
            by = b.y - sb * 0.5,
            cx = (ax + bx) / 2,
            cy = Math.min(ay, by) - (o.arc ?? 220);
          const u = 1 - t;
          return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
        };
        const fade = Math.min(1, k * 6, (1 - k) * 6 + 0.25);
        if (o.strong) {
          for (let i = 9; i >= 1; i--) {
            const t = k - i * 0.028;
            if (t <= 0) continue;
            const [px, py] = P(t);
            g.save();
            g.globalAlpha = fade * (1 - i / 10) * 0.8;
            g.shadowColor = '#ffcf4a';
            g.shadowBlur = 24;
            g.fillStyle = '#fff2b0';
            g.beginPath();
            g.arc(px + Math.sin(i * 2.3 + k * 20) * 10, py + Math.cos(i * 1.7) * 10, 9 - i * 0.6, 0, 7);
            g.fill();
            g.restore();
          }
          const [px, py] = P(ease(k) * 0.15 + k * 0.85),
            sz = (o.size || 88) * (1 + 0.1 * Math.sin(k * 30));
          glowText(g, o.label || '+1', px, py, sz, {glow: '#ffcf4a', glow2: '#ff9a1a', fill: '#fffbe6', blur: 0.9}, {alpha: fade});
        } else {
          // the plant: a tiny mote, easy to miss
          const [px, py] = P(k);
          g.save();
          g.globalAlpha = fade * (o.alpha ?? 0.75);
          g.shadowColor = '#ffd36a';
          g.shadowBlur = 26;
          g.fillStyle = '#fff4c8';
          g.beginPath();
          g.arc(px, py, o.r || 6, 0, 7);
          g.fill();
          g.restore();
        }
      }
    }
  };
  return DC;
}
