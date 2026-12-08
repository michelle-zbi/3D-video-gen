// reelkit/cast.js — cast OPTIONS (not a fixed family). A reel picks the archetypes it needs, renames them and restyles them
// through opts (skin, hair, hairColor, outfit kind + colours, shoes, scale, glasses). Characters that act are always ours:
// E.makeChar R6 rig + painted faces (face(c, 'smile'|'shock'|...)) + chars_detail hair/outfits.
//   import {castOption} from '/reelkit/cast.js';
//   const HER = castOption(E, 'girlfriend', {shirt: 0xe86a9a});      // any field below can be overridden
// Kinds: girlfriend, boyfriend, neighbor_man, neighbor_woman, kid, grandma, dad, mom (first harvest: reels/thermo, 2026-11-25)
const BASE = {
  girlfriend: {
    skin: 'TAN',
    hair: 'long_wavy',
    hairColor: 0x3a2214,
    outfit: 'cardigan',
    col: {cardigan: 0xe88aa8, shirt: 0xf4f0e8, pants: 0x3a3f5a},
    shoes: [0xf2f2f2, 'sneaker']
  },
  boyfriend: {
    skin: 'YEL',
    hair: 'messy',
    hairColor: 0x2a1a10,
    outfit: 'tshirt',
    col: {shirt: 0x2f8fd0, pants: 0x2b3550},
    shoes: [0x2a2a30, 'sneaker']
  },
  neighbor_man: {
    skin: 'BRN',
    hair: 'buzz',
    hairColor: 0x161616,
    outfit: 'hoodie',
    col: {hoodie: 0x6a6a72, pants: 0x2a2a33, strings: 0xffffff},
    shoes: [0x3a3a3a, 'sneaker'],
    scale: 1.05
  },
  neighbor_woman: {
    skin: 'PALE',
    hair: 'bun',
    hairColor: 0x8a4a22,
    outfit: 'cardigan',
    col: {cardigan: 0x4a7a9a, shirt: 0xf4f4f0, pants: 0x3a3a48},
    shoes: [0x2a2a2a, 'dress'],
    glasses: 'round'
  },
  kid: {
    skin: 'TAN',
    hair: 'messy',
    hairColor: 0x1a120c,
    outfit: 'tshirt',
    col: {shirt: 0xe8433a, pants: 0x2a3550},
    shoes: [0xe8433a, 'sneaker'],
    scale: 0.62
  },
  grandma: {
    skin: 'PALE',
    hair: 'curly',
    hairColor: 0xe8e8e4,
    outfit: 'cardigan',
    col: {cardigan: 0x8a3a5a, shirt: 0xf4f0e8, pants: 0x4a4a5a},
    shoes: [0x3a2a2a, 'dress'],
    glasses: 'rect',
    scale: 0.95
  },
  dad: {
    skin: 'TAN',
    hair: 'buzz',
    hairColor: 0x2a1a10,
    outfit: 'tshirt',
    col: {shirt: 0x2f6a4a, pants: 0x6a5a40},
    shoes: [0x3a2a1a, 'dress'],
    scale: 1.05
  },
  mom: {
    skin: 'TAN',
    hair: 'long_wavy',
    hairColor: 0x2a1a10,
    outfit: 'cardigan',
    col: {cardigan: 0xb8582a, shirt: 0xf4f0e8, pants: 0x3a3a4a},
    shoes: [0x2a2a2a, 'dress']
  }
};
export const CAST_KINDS = Object.keys(BASE);
export function castOption(E, kind, o = {}) {
  const b = BASE[kind];
  if (!b) throw new Error('castOption: unknown kind ' + kind + ' (' + CAST_KINDS.join(', ') + ')');
  const {D, SKIN, hash} = E;
  const s = {...b, ...o, col: {...b.col, ...(o.col || {})}};
  const skin = typeof s.skin === 'string' ? SKIN[s.skin] : s.skin;
  const shirt = s.col.shirt ?? s.col.hoodie ?? s.col.cardigan ?? 0x888888;
  const c = E.makeChar({skin, hair: 'none', shirt, pants: s.col.pants ?? 0x2a2a33, sleeves: true, scale: s.scale});
  if (s.hair && s.hair !== 'none') D.addHair(c, s.hair, s.hairColor, {seed: Math.floor(hash((s.hairColor || 0) + shirt) * 99)});
  if (s.outfit) D.addOutfit(c, s.outfit, s.col);
  if (s.shoes) D.addShoes(c, s.shoes[0], {style: s.shoes[1]});
  if (s.glasses) D.addGlasses(c, s.glasses, {color: s.glassesColor ?? 0x1a1a1a});
  c.kind = kind;
  c.name = o.name || kind;
  return c;
}
