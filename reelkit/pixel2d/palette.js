// reelkit/pixel2d/palette.js — the one palette every pixel2d sprite, tile and UI piece draws from.
// Ramps go dark -> light. Keep new art on these colours so scenes stay consistent; add a ramp here rather than a stray hex.
export const PAL = {
  ink: '#21172a', // darkest outline / eyes
  inkSoft: '#3b2c45',
  white: '#fffaf2',

  skin: ['#9b5a43', '#d08a66', '#f0b58e', '#fbd6b5'], // light skin: shade3 .. highlight
  tan: ['#6e3f2c', '#a3633f', '#c98b5e', '#e0aa7c'],
  brown: ['#3d2219', '#5e3626', '#8a5539', '#a8704d'],
  blush: '#ef8f88',

  hairBrown: ['#3a2218', '#5f3823', '#86532f', '#a8703e'],
  hairBlonde: ['#7a5422', '#b9862f', '#e0b452', '#f5d98a'],
  hairBlack: ['#1c1622', '#2f2638', '#463a52', '#5e5070'],
  hairRed: ['#5c2216', '#8f3a22', '#bc5a2f', '#de8448'],
  hairGrey: ['#5e5868', '#8a8496', '#b7b1c2', '#dcd8e3'],

  red: ['#4f1424', '#8c1f30', '#c4323c', '#ec5b55', '#ff9a8a'],
  green: ['#13281f', '#1f4532', '#2f6b45', '#4b9a57', '#86c86c'],
  gold: ['#6b4216', '#a8701f', '#e0a83a', '#f7d774', '#fff3b8'],
  blue: ['#1a2348', '#2a3d78', '#3f63b0', '#6a95d8', '#a8cbf0'],
  purple: ['#24123f', '#47217a', '#7a3dc8', '#a96df0', '#dcb6ff'],
  pink: ['#6b1f4a', '#b0397a', '#e06aa8', '#f7a8cf'],
  teal: ['#123a3d', '#1f5c5c', '#2f8a80', '#5cc2a8'],
  grey: ['#2a2733', '#45404f', '#686272', '#948d9c', '#c3bdc8', '#e6e2ea'],
  wood: ['#2e1a14', '#4c2b1d', '#6e4029', '#935a37', '#b87a4c', '#d69c68'],
  woodLight: ['#6b4a2e', '#9a6c42', '#c39159', '#e0b47c'],
  cream: ['#8a7660', '#b9a184', '#dcc6a3', '#f1e3c6', '#fbf3e1'],
  wallGreen: ['#2c4038', '#3f5a4c', '#567862', '#729a7c'],
  wallRose: ['#5e3340', '#82485a', '#a86577', '#c98a96'],
  brick: ['#4a1f1d', '#7a3029', '#a3453a', '#c06650'],
  siding: ['#3c4a66', '#55688a', '#7189ab', '#93abc9'], // blue-grey house siding
  sidingCream: ['#7a6b58', '#a3937a', '#cbbb9c', '#e6d9bd'],
  sidingRed: ['#4b1d24', '#6e2b32', '#93404a', '#b45a63'],
  roof: ['#1f1a26', '#2f2836', '#463d4f', '#5e5468'],
  snow: ['#5a6a99', '#8395c4', '#b3c3e6', '#dbe5f7', '#f6f9ff'],
  ice: ['#3d5a7a', '#6c90b5', '#a6c6e0'],
  asphalt: ['#1d1d26', '#2b2a36', '#3b3a48', '#4d4c5c'],
  night: ['#0b0d1f', '#141936', '#1e2650', '#2c3870'],
  glass: ['#1c2440', '#2d3a63', '#4a5f91'],
  warm: ['#6b3a1c', '#c47a2c', '#f2b45a', '#ffe09a', '#fff6d6'], // lit window / lamp light
  led: ['#3b0f63', '#6d1fc0', '#a848ff', '#d79bff', '#f4e0ff'] // Tyler's purple
};

/** '#rrggbb' -> [r,g,b] */
export const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const hex = ([r, g, b]) =>
  '#' +
  [r, g, b]
    .map(v =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
/** darker, shifted toward purple: the selective-outline colour for a fill */
export function outlineOf(h, k = 0.42) {
  const [r, g, b] = rgb(h);
  return hex([r * k + 14, g * k + 6, b * k + 22]);
}
export const mix = (a, b, t) => {
  const A = rgb(a),
    B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
};
