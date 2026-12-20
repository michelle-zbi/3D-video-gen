// reelkit/pixel2d/ui.js — pixel UI drawn into the low-res buffer (same pixel size as the world).
//   P.ui.say({who:'MOM', face: MOM, mood:'smile', text:'...', lt, y: 64, cps: 40})   dialogue box with portrait, typed text
//   P.ui.stamp({text:'DAY 22', lt, y: 120, col: PAL.red[3], dur})                     big word that pops in (whole-pixel steps)
//   P.ui.box({x,y,w,h, lt, title}, g => ...)                                          a framed window; draw inside it
//   P.ui.emote(ctx, kind, t, x, y)  (used by P.char's emote option)
// Pure functions of lt. Captions stay the engine's (#word), so keep pixel UI above y ~ 290 or below the caption band.
import {PAL} from './palette.js';
import {text, textW, big} from './font.js';
import {painter, spr} from './sprite.js';

// whole-pixel pop: 0 -> overshoot -> 1 in steps
const popY = t => (t < 0 ? null : t < 0.05 ? 4 : t < 0.1 ? -2 : t < 0.15 ? -1 : 0);

export function makeUI(P) {
  let Q = [];
  const frameBox = (g, x, y, w, h, {fill = PAL.cream[4], edge = PAL.wood[2], inner = PAL.gold[3], shade = PAL.cream[2]} = {}) => {
    // dark rim, wood frame with gold inner line, cream paper (rounded 2px corners)
    g.r(x + 2, y, w - 4, h, PAL.ink);
    g.r(x, y + 2, w, h - 4, PAL.ink);
    g.r(x + 1, y + 1, w - 2, h - 2, PAL.ink);
    g.r(x + 2, y + 1, w - 4, h - 2, edge);
    g.r(x + 1, y + 2, w - 2, h - 4, edge);
    g.hl(x + 3, x + w - 4, y + 1, PAL.wood[4]);
    g.r(x + 3, y + 3, w - 6, h - 6, inner);
    g.r(x + 4, y + 4, w - 8, h - 8, fill);
    g.hl(x + 4, x + w - 5, y + h - 5, shade);
  };
  const emoteSpr = {};
  const mkEmote = kind => {
    if (emoteSpr[kind]) return emoteSpr[kind];
    let s;
    if (kind === 'sweat')
      s = spr(
        7,
        9,
        g => {
          g.grid(
            ['...1...', '..121..', '..121..', '.12221.', '.12231.', '.12221.', '..111..'],
            {1: PAL.blue[2], 2: PAL.blue[4], 3: PAL.white},
            0,
            1
          );
        },
        {ax: 3, ay: 8, outline: PAL.ink}
      );
    else
      s = spr(
        15,
        15,
        g => {
          // speech bubble
          g.r(2, 1, 11, 10, PAL.white);
          g.r(1, 2, 13, 8, PAL.white);
          g.r(6, 11, 3, 1, PAL.white);
          g.p(7, 12, PAL.white);
          g.hl(3, 12, 10, PAL.cream[3]);
          g.p(13, 9, PAL.cream[3]);
          const k = {
            '!': [['..#..', '..#..', '..#..', '..#..', '.....', '..#..'], PAL.red[2]],
            '?': [['.###.', '#...#', '...#.', '..#..', '.....', '..#..'], PAL.blue[2]],
            heart: [['##.##', '#####', '#####', '.###.', '..#..', '.....'], PAL.red[3]],
            '...': [['.....', '.....', '.....', '.....', '#.#.#', '.....'], PAL.ink],
            zz: [['####.', '..#..', '.#...', '####.', '...##', '...##'], PAL.blue[2]],
            anger: [['#.#.#', '.###.', '##.##', '.###.', '#.#.#', '.....'], PAL.red[2]],
            music: [['..##.', '..#.#', '..#..', '..#..', '###..', '##...'], PAL.purple[2]]
          }[kind] || [['.....'], PAL.ink];
          g.grid(k[0], {'#': k[1]}, 5, 3);
          if (kind === '!') (g.r(7, 3, 1, 4, PAL.red[2]), g.p(8, 4, PAL.red[3]));
        },
        {ax: 7, ay: 13, outline: PAL.ink}
      );
    return (emoteSpr[kind] = s);
  };

  const UI = {
    frameBox,
    begin() {
      Q = [];
    },
    emote(ctx, kind, t, x, y) {
      const dy = popY(t);
      if (dy === null) return;
      const s = mkEmote(kind);
      if (kind === 'sweat') {
        const fall = Math.floor((t % 0.9) / 0.15);
        ctx.drawImage(s.c, x + 6 - s.ax, y + 3 + Math.min(fall, 4) - s.ay);
        return;
      }
      const bob = t > 0.2 ? (Math.floor(t * 3) % 2) * -1 : 0;
      ctx.drawImage(s.c, x - s.ax + 1, y - 3 + dy + bob - s.ay);
    },
    say(o) {
      Q.push(['say', o]);
    },
    stamp(o) {
      Q.push(['stamp', o]);
    },
    box(o, fn) {
      Q.push(['box', o, fn]);
    },
    flush(ctx, B, T) {
      const g = painter(ctx);
      for (const [k, o, fn] of Q) {
        if (k === 'say') drawSay(g, B, o);
        if (k === 'stamp') drawStamp(g, B, o);
        if (k === 'box') {
          const dy = popY(o.lt ?? 1);
          if (dy === null || (o.dur && o.lt > o.dur)) continue;
          const {x, w, h} = o,
            y = o.y + dy;
          frameBox(g, x, y, w, h, o.style);
          if (o.title) {
            const tw = textW(o.title) + 8;
            g.r(x + 6, y - 5, tw, 11, PAL.ink);
            g.r(x + 7, y - 4, tw - 2, 9, PAL.red[2]);
            g.hl(x + 7, x + 5 + tw - 2, y - 4, PAL.red[3]);
            text(g, o.title, x + 10, y - 3, PAL.white, {shadow: PAL.red[0]});
          }
          fn(g.at(x + 5, y + 5), o.lt);
        }
      }
    }
  };

  function wrap(s, maxW) {
    const words = s.split(/\s+/),
      lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (textW(t) > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawSay(g, B, o) {
    const lt = o.lt ?? 1;
    const dy = popY(lt);
    if (dy === null || (o.dur && lt > o.dur)) return;
    const w = o.w || B.w - 16,
      x = o.x ?? Math.round((B.w - w) / 2),
      hasFace = !!o.face;
    const PW = 36;
    const tx = hasFace ? PW + 8 : 6,
      maxW = w - tx - 10;
    const lines = wrap(o.text.toUpperCase(), maxW);
    const h = Math.max(hasFace ? PW + 12 : 0, lines.length * 10 + 16);
    const y = (o.y ?? 40) + dy;
    frameBox(g, x, y, w, h);
    if (hasFace) {
      // portrait well
      g.r(x + 5, y + 5, PW, PW, PAL.ink);
      g.r(x + 6, y + 6, PW - 2, PW - 2, o.faceBg || PAL.blue[3]);
      g.r(x + 6, y + 6 + PW - 12, PW - 2, 10, o.faceBg2 || PAL.blue[2]);
      const pc = o.face.portrait(o.mood || 'smile', lt);
      g.ctx.drawImage(pc, x + 6, y + 6);
    }
    if (o.who) {
      const nw = textW(o.who) + 8;
      const nx = x + (hasFace ? 4 : 8),
        ny = y - 6;
      g.r(nx, ny, nw, 11, PAL.ink);
      g.r(nx + 1, ny + 1, nw - 2, 9, o.whoCol || PAL.green[2]);
      g.hl(nx + 1, nx + nw - 2, ny + 1, PAL.green[3]);
      text(g, o.who, nx + 4, ny + 2, PAL.white, {shadow: PAL.green[0]});
    }
    // typed text
    const cps = o.cps || 38;
    let n = Math.floor(Math.max(0, lt - 0.08) * cps);
    lines.forEach((ln, i) => {
      const s = ln.slice(0, Math.max(0, n));
      n -= ln.length + 1;
      text(g, s, x + tx, y + 9 + i * 10, PAL.inkSoft, {shadow: PAL.cream[2]});
    });
    if (n > 0 && Math.floor(lt * 3) % 2 === 0) {
      const ax = x + w - 12,
        ay = y + h - 10;
      g.hl(ax, ax + 4, ay, PAL.red[2]);
      g.hl(ax + 1, ax + 3, ay + 1, PAL.red[2]);
      g.p(ax + 2, ay + 2, PAL.red[2]);
    }
  }
  function drawStamp(g, B, o) {
    const lt = o.lt ?? 1;
    if (lt < 0 || (o.dur && lt > o.dur)) return;
    const dy = popY(lt) ?? 0;
    const w = textW(o.text) * 2;
    const x = o.x ?? Math.round((B.w - w) / 2),
      y = (o.y ?? 120) + dy;
    if (o.plate) {
      g.r(x - 6, y - 5, w + 12, 24, PAL.ink);
      g.r(x - 5, y - 4, w + 10, 22, o.plate);
    }
    big(g, o.text, x, y, o.col || PAL.white, {shade: o.shade || PAL.cream[2]});
  }
  return UI;
}
