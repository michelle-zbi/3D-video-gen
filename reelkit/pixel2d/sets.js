// reelkit/pixel2d/sets.js — reusable holiday pixel sets. Each returns {S: stage, ...named spots in world px}.
//   hallway(P, {keepOut, towel})   upstairs hall: 3 doors on the back wall, runner, garland, banister, foyer tree below
//   street(P, {purple})            snowy cul-de-sac at night: 3 decorated houses (hero in the middle), yards, road
//   dining(P)                      dining room: window, fireplace + stockings, tree, long table, 4 chairs
//   bedroom(P)                     a teen's purple LED cave: desk + 3 monitors, ring light, gaming chair, fan, bed
import {PAL, mix} from './palette.js';
import * as T from './tiles.js';
import * as PR from './props.js';
import * as SP from './story_props.js';

const H = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export function hallway(P, o = {}) {
  const W = o.w || 320,
    WALL = 96,
    FLOOR = 160,
    BAN = 306;
  const spots = {};
  const S = P.stage(W, 480, b => {
    b.ground(g => {
      T.voidBand(g, 0, 0, W, WALL);
      T.wall(g, 0, WALL, W, FLOOR - WALL, {paper: PAL.wallRose});
      T.wood(g, 0, FLOOR, W, BAN - FLOOR + 6, {seed: 3, ramp: [PAL.wood[1], PAL.wood[2], PAL.wood[3], PAL.wood[4], PAL.wood[5]]});
      // wall's contact shadow on the floor
      g.hl(0, W - 1, FLOOR, mix(PAL.wood[1], PAL.ink, 0.3));
      g.dith(0, FLOOR + 1, W, 1, PAL.wood[1]);
      T.runner(g, 0, 200, W, 40);
      // foyer one floor down, seen over the banister (darker = further)
      T.wood(g, 0, BAN + 6, W, 480 - BAN - 6, {ramp: [PAL.wood[0], PAL.wood[1], PAL.wood[2], PAL.wood[3], PAL.wood[3]], seed: 9});
      T.stairs(g, 8, BAN + 8, 60, 9);
      g.r(0, BAN + 6, W, 3, PAL.ink);
      const rug = PR.rug(90, 40, PAL.green);
      g.ctx.drawImage(rug.c, 150, 410);
    });
    // doors on the back wall: bathroom, parents (wreath), Tyler (KEEP OUT)
    const doors = [
      {x: 54, d: PR.door({col: PAL.cream, w: 18, h: 32})},
      {x: 150, d: PR.door({col: PAL.wood, wreath: true, w: 18, h: 32})},
      {x: 252, d: PR.door({col: PAL.wood, sign: o.keepOut === false ? null : 'KEEP OUT', w: 18, h: 32})}
    ];
    for (const d of doors) b.decal(d.d, d.x, FLOOR);
    spots.tylerDoor = {x: 252, y: FLOOR};
    if (o.towel !== false) b.decal(PR.towel(), 252, FLOOR + 3);
    // purple light leaking under Tyler's door (emissive 1 px strip + a small pool)
    b.ground(g => {
      g.E.hl(244, 260, FLOOR - 4, PAL.led[3]);
      g.E.p(239, FLOOR - 2, PAL.led[2]);
      g.E.p(264, FLOOR - 2, PAL.led[2]);
    });
    // wall dressing
    b.decal(PR.frame('family'), 100, 134);
    b.decal(PR.frame('snow'), 200, 130);
    b.decal(PR.frame('dog'), 300, 136);
    for (const x of [100, 200, 300]) {
      b.decal(PR.sconce(), x, 117);
      b.light(x, 120, 24, '#ffd9a0', 0.35);
    }
    b.decal(PR.garland(W), 0, WALL + 3);
    b.prop(PR.sideTable(), 100, FLOOR + 12);
    b.prop(PR.plant(), 22, FLOOR + 12);
    b.prop(PR.banister(W), 0, BAN + 6);
    b.decal(PR.garland(W - 70, {bulbs: true}), 70, BAN - 12);
    // the foyer below: tree + presents + front door mat
    b.prop(PR.tree({w: 40, h: 62}), 262, 462);
    b.prop(PR.presents(), 222, 466);
    b.light(262, 430, 26, '#ffcf8a', 0.25);
    // twinkling bulbs on the garland
    const pts = [];
    for (let x = 4, i = 0; x < W; x += 6, i++)
      pts.push({x, y: WALL + 3 + 2 + Math.round(Math.sin(((x % 24) / 24) * Math.PI) * 3) + 2, dim: dimDot(PAL.green[2])});
    b.anim((t, add, api) => pts.forEach((p, i) => Math.floor(t * 2.5 + H(i) * 4) % 4 === 0 && api.emit(p.dim, p.x, p.y)));
  });
  return {S, W, WALL, FLOOR, BAN, ...spots, amb: '#bab2d6'};
}
const dimDot = col => ({c: null, e: dotCanvas(col), w: 1, h: 1, ax: 0, ay: 0});
function dotCanvas(col) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const x = c.getContext('2d');
  x.fillStyle = col;
  x.fillRect(0, 0, 1, 1);
  return c;
}

export function street(P, o = {}) {
  const W = o.w || 600,
    BASE = 250;
  const out = {};
  const S = P.stage(W, 480, b => {
    b.ground(g => {
      T.sky(g, 0, 0, W, 150);
      // far rooftops silhouette
      for (let x = 0; x < W; x += 1) {
        const h = 10 + Math.round(Math.abs(Math.sin(x * 0.031)) * 18 + (Math.floor(x / 37) % 3) * 6);
        g.vl(x, 150 - h, 149, PAL.night[1]);
        if (H(x * 3.1) > 0.985) g.E.p(x, 150 - h + 6, PAL.warm[3]);
      }
      // bare tree line silhouettes
      T.snow(g, 0, 150, W, 186, {seed: 5});
      // houses: left, hero, right (+ edges)
      out.L = T.house(g, -40, BASE, {
        w: 140,
        siding: PAL.sidingCream,
        lights: 'warm',
        shutter: PAL.red,
        doorCol: PAL.green,
        wins: [
          {x: 30, y: 22, view: 'warm'},
          {x: 110, y: 22, view: 'warm'},
          {x: 30, y: 58, view: 'warm'},
          {x: 110, y: 58, view: 'dark'}
        ]
      });
      out.HERO = T.house(g, 230, BASE, {
        w: 140,
        siding: PAL.siding,
        lights: 'multi',
        shutter: PAL.green,
        wins: [
          {x: 28, y: 22, view: 'warm'},
          // o.bigPurple (v2+): a larger purple window for close-ups; default keeps the v1 size
          {
            x: 112,
            y: o.bigPurple ? 25 : 22,
            w: o.bigPurple ? 24 : undefined,
            h: o.bigPurple ? 27 : undefined,
            view: o.purple === false ? 'warm' : 'purple',
            blinds: true,
            tape: true,
            curtains: false,
            shutters: true
          },
          {x: 28, y: 58, view: 'warm'},
          {x: 112, y: 58, view: 'warm'}
        ]
      });
      out.R = T.house(g, 440, BASE, {
        w: 150,
        siding: PAL.sidingRed,
        lights: 'blue',
        shutter: PAL.cream,
        doorCol: PAL.wood,
        wins: [
          {x: 28, y: 22, view: 'warm'},
          {x: 120, y: 22, view: 'warm'},
          {x: 30, y: 58, view: 'warm'},
          {x: 120, y: 58, view: 'warm'}
        ]
      });
      // yards: shovelled paths to the doors
      for (const h of [out.L, out.HERO, out.R]) {
        g.r(h.doorX - 7, BASE + 3, 14, 82, PAL.snow[2]);
        g.dith(h.doorX - 8, BASE + 3, 1, 82, PAL.snow[2]);
        g.dith(h.doorX + 7, BASE + 3, 1, 82, PAL.snow[2], 1);
        for (let y = BASE + 8; y < BASE + 84; y += 9) g.hl(h.doorX - 5, h.doorX + 4, y, PAL.snow[1]);
      }
      T.sidewalk(g, 0, 336, W, 14);
      g.r(0, 350, W, 3, PAL.grey[2]); // curb
      T.road(g, 0, 353, W, 72);
      T.snow(g, 0, 425, W, 55, {seed: 11});
      g.hl(0, W - 1, 425, PAL.snow[4]);
    });
    // yard props (y-sorted)
    b.prop(PR.snowman(), 186, 300);
    b.prop(PR.pine({h: 46, seed: 2}), 214, 262);
    b.prop(PR.pine({h: 40, seed: 5}), 396, 268);
    b.prop(PR.pine({h: 52, seed: 8}), 590, 270);
    b.prop(PR.pine({h: 44, seed: 3}), 14, 272);
    b.prop(PR.mailbox(), 270, 334);
    b.prop(PR.mailbox(), 470, 334);
    b.prop(PR.fence(64), 60, 330);
    b.prop(PR.fence(48), 330, 330);
    b.prop(PR.car(PAL.blue), 520, 330);
    for (const x of [130, 410]) {
      b.prop(PR.lampPost(), x, 438);
      b.light(x, 398, 20, '#ffd59a', 0.35);
      b.light(x, 438, 14, '#ffd59a', 0.25);
    }
    for (let i = 0; i < 6; i++) b.prop(PR.candyCane(), out.HERO.doorX + (i % 2 ? 12 : -12), BASE + 16 + Math.floor(i / 2) * 22);
    // o.deck (v3+): the whole cul-de-sac decked out (light-up reindeer, presents, lit fence garland, more trees)
    if (o.deck) {
      for (const [x, y] of [
        [70, 300],
        [96, 306],
        [560, 300]
      ])
        b.prop(SP.reindeer(), x, y);
      b.prop(PR.presents(), 140, 312);
      b.prop(PR.presents(), 420, 316);
      b.prop(PR.tree({w: 24, h: 36, seed: 4}), 30, 318);
      b.prop(PR.tree({w: 22, h: 32, seed: 7}), 600 - 26, 322);
      b.decal(PR.stringLights(64, {sag: 2, step: 4}), 60, 318);
      b.decal(PR.stringLights(48, {sag: 2, step: 4}), 330, 318);
    }
    // window light falling on the snow (small, soft)
  });
  const hw = out.HERO;
  // the purple window (wall-relative 112,22) in world px
  out.purpleWin = {x: hw.x + 112, y: hw.wy + 12};
  return {S, W, BASE, ...out, amb: '#55609a'};
}

export function dining(P, o = {}) {
  const W = 270,
    WALL = 92,
    FLOOR = 168;
  const TY = 304; // table anchor (bottom of legs)
  const S = P.stage(W, 480, b => {
    b.ground(g => {
      T.voidBand(g, 0, 0, W, WALL);
      T.wall(g, 0, WALL, W, FLOOR - WALL, {paper: PAL.wallGreen});
      T.wood(g, 0, FLOOR, W, 480 - FLOOR, {ramp: PAL.woodLight.concat([PAL.cream[2]]), seed: 7, len: 32});
      g.hl(0, W - 1, FLOOR, mix(PAL.woodLight[0], PAL.ink, 0.3));
      g.dith(0, FLOOR + 1, W, 1, PAL.woodLight[0]);
      const rug = PR.rug(170, 120, PAL.red);
      g.ctx.drawImage(rug.c, 50, 222);
    });
    b.decal(PR.windowS({w: 34, h: 30, view: 'night'}), 135, 150);
    b.decal(PR.wreath({r: 7}), 135, 116);
    b.decal(PR.clock(), 218, 124);
    b.decal(PR.frame('family'), 74, 130);
    b.prop(PR.fireplace(), 34, FLOOR + 6);
    for (const [x, c] of [
      [18, PAL.red],
      [34, PAL.green],
      [50, PAL.red]
    ])
      b.prop(PR.stocking(c), x, FLOOR - 29, {z: 40});
    b.light(34, FLOOR + 2, 20, '#ffb060', 0.3);
    b.prop(PR.tree({w: 38, h: 60}), 236, FLOOR + 40);
    b.prop(PR.presents(), 226, FLOOR + 50);
    b.prop(PR.plant(), 190, FLOOR + 12);
    b.prop(PR.garland(W), 0, WALL + 3, {z: -1000});
    // table and chairs
    const t = PR.table(150, 34);
    b.prop(t, 135, TY);
    b.prop(PR.chair('down'), 100, TY - 41, {z: -1});
    b.prop(PR.chair('down'), 170, TY - 41, {z: -1});
    // dishes on the cloth
    // things on the cloth sort just in front of the table (z lifts them past its anchor)
    const on = (s, x, y) => b.prop(s, x, y, {z: TY - y + 0.5, sh: 0});
    on(PR.ham(), 135, TY - 26);
    for (const x of [100, 170]) on(PR.plate('peas'), x, TY - 34);
    for (const x of [100, 170]) on(PR.plate('ham'), x, TY - 16);
    for (const x of [72, 198]) on(PR.candle(), x, TY - 24);
    on(PR.present({w: 7, h: 6, col: PAL.green, rib: PAL.gold}), 112, TY - 23);
  });
  return {
    S,
    W,
    WALL,
    FLOOR,
    TY,
    seatFar: [
      [100, TY - 40],
      [170, TY - 40]
    ],
    seatNear: [
      [100, TY + 8],
      [170, TY + 8]
    ],
    amb: '#c9bfd8'
  };
}

export function bedroom(P, o = {}) {
  const W = 270,
    WALL = 100,
    FLOOR = 176;
  const S = P.stage(W, 480, b => {
    b.ground(g => {
      T.voidBand(g, 0, 0, W, WALL, '#120c1c');
      T.wall(g, 0, WALL, W, FLOOR - WALL, {
        paper: [PAL.purple[0], PAL.purple[0], PAL.purple[1], mix(PAL.purple[1], PAL.purple[2], 0.4)],
        panel: PAL.grey,
        crown: PAL.grey
      });
      // LED strip under the crown (emissive)
      for (let x = 0; x < W; x++) {
        const c = [PAL.led[3], PAL.pink[3], PAL.led[2]][Math.floor(x / 9) % 3];
        g.p(x, WALL + 3, c);
        g.E.p(x, WALL + 3, c);
      }
      // carpet
      g.r(0, FLOOR, W, 480 - FLOOR, PAL.blue[1]);
      for (let j = FLOOR; j < 480; j++)
        for (let i = 0; i < W; i++) if (H(i * 1.7 + j * 9.3) > 0.94) g.p(i, j, mix(PAL.blue[1], PAL.blue[2], 0.5));
      const rg = PR.rug(110, 60, PAL.purple, {medallion: false});
      g.ctx.drawImage(rg.c, 66, 250);
      g.hl(0, W - 1, FLOOR, PAL.grey[0]);
      // posters
      g.r(20, 112, 22, 30, PAL.blue[1]);
      g.r(22, 114, 18, 26, PAL.teal[2]);
      g.r(26, 120, 10, 10, PAL.gold[3]);
      g.r(226, 110, 26, 22, PAL.red[1]);
      g.r(228, 112, 22, 18, PAL.ink);
      g.r(232, 116, 14, 4, PAL.red[3]);
    });
    b.decal(PR.windowS({w: 26, h: 24, view: 'purple', blinds: true, tape: true, curtains: false}), 190, 150);
    b.prop(PR.bed(), 30, 300);
    b.prop(PR.desk(110), 120, 206);
    for (const [x, y] of [
      [86, 190],
      [120, 187],
      [154, 190]
    ])
      b.prop(PR.monitor(), x, y, {z: 1});
    b.prop(PR.ringLight(), 184, 222);
    b.prop(PR.pizzaBox(), 86, 300);
    b.prop(PR.pizzaBox(), 92, 294);
    b.prop(PR.pizzaBox(), 170, 320);
    b.decal(PR.towel(), 64, 478);
    for (const [x, y] of [
      [86, 186],
      [120, 184],
      [154, 186]
    ])
      b.light(x, y + 4, 22, '#a060ff', 0.35);
    b.light(184, 200, 18, '#fff4e8', 0.3);
  });
  return {S, W, WALL, FLOOR, chair: [120, 234], fan: [92, 262], amb: '#7a6cb0'};
}

/** v2+: the wall behind Tyler for a front-facing close-up (180x320 world): purple paint, two LED strips, posters,
 *  taped window, the dark desk edge at the bottom. Put the bust and monitorBack()s in front with P.screen. */
export function tylerWall(P, o = {}) {
  const W = o.w || 180,
    Hh = o.h || 320;
  const S = P.stage(W, Hh, b => {
    b.ground(g => {
      g.r(0, 0, W, Hh, mix(PAL.purple[0], PAL.purple[1], 0.55));
      for (let x = 0; x < W; x += 12) g.vl(x, 0, Hh - 1, mix(PAL.purple[0], PAL.purple[1], 0.3));
      for (const y of o.strips || [70, 178]) {
        g.hl(0, W - 1, y - 1, PAL.grey[0]);
        for (let x = 0; x < W; x++) {
          const c = [PAL.led[3], PAL.pink[3], PAL.led[2]][Math.floor(x / 10) % 3];
          g.p(x, y, c);
          g.E.p(x, y, c);
        }
      }
      // posters
      g.r(14, 92, 30, 40, PAL.blue[1]);
      g.r(16, 94, 26, 36, PAL.teal[2]);
      g.r(22, 100, 14, 14, PAL.gold[3]);
      g.hl(20, 38, 120, PAL.white);
      g.hl(20, 32, 124, PAL.white);
      g.r(128, 96, 34, 26, PAL.red[1]);
      g.r(130, 98, 30, 22, PAL.ink);
      g.r(134, 104, 22, 5, PAL.red[3]);
      g.hl(134, 150, 113, PAL.grey[4]);
      // hexagon light panels either side of the chair (emissive, flat colour: no bloom)
      const hex = (x, y, c) => {
        const rows = ['.####.', '######', '######', '######', '.####.'];
        g.grid(rows, {'#': PAL.grey[1]}, x - 1, y - 1);
        g.grid(
          ['.##.', '####', '####', '.##.'].map(r => r),
          {'#': c},
          x,
          y
        );
        g.E.grid(['.##.', '####', '####', '.##.'], {'#': c}, x, y);
      };
      [
        [52, 92, PAL.led[3]],
        [58, 98, PAL.pink[3]],
        [52, 104, PAL.led[2]],
        [122, 90, PAL.pink[3]],
        [128, 96, PAL.led[3]],
        [122, 102, PAL.led[2]],
        [128, 108, PAL.pink[3]]
      ].forEach(([x, y, c]) => hex(x, y, c));
      // shelf with figures + a tiny tree
      g.r(96, 132, 30, 2, PAL.wood[3]);
      g.r(99, 126, 3, 6, PAL.red[3]);
      g.r(105, 125, 3, 7, PAL.green[3]);
      g.grid(['..#..', '.###.', '#####', '..#..'], {'#': PAL.green[2]}, 112, 128);
      g.E.p(114, 127, PAL.gold[4]);
      g.r(120, 127, 4, 5, PAL.blue[3]);
      // desk edge
      g.r(0, 228, W, Hh - 228, PAL.grey[0]);
      g.hl(0, W - 1, 228, PAL.grey[2]);
      for (let x = 0; x < W; x++) {
        const c = [PAL.led[3], PAL.pink[3]][Math.floor(x / 8) % 2];
        g.p(x, 231, c);
        g.E.p(x, 231, c);
      }
    });
    b.decal(PR.windowS({w: 28, h: 30, view: 'purple', blinds: true, tape: true, curtains: false, sill: false}), 152, 60);
  });
  return {S, W, amb: '#6a5a9e'};
}
