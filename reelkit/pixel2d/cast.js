// reelkit/pixel2d/cast.js — a reusable holiday family (original designs). Import and use, or makeChar() your own.
import {makeChar} from './chars.js';
import {PAL} from './palette.js';

export const CAST = {
  // you: home for the holidays, Santa hat, red knit sweater
  you: makeChar({
    skin: PAL.skin,
    hair: PAL.hairBrown,
    hairStyle: 'short',
    hat: 'santa',
    top: PAL.red,
    topStyle: 'xmas',
    pants: PAL.blue,
    shoes: PAL.wood[1],
    scarf: PAL.green
  }),
  // mom: red bob, glasses, green snowflake sweater
  mom: makeChar({
    skin: PAL.skin,
    hair: PAL.hairRed,
    hairStyle: 'bob',
    glasses: true,
    top: PAL.green,
    topStyle: 'snowflake',
    pants: PAL.wood,
    shoes: PAL.wood[0],
    phase: 0.3
  }),
  // dad: balding, beard, navy fair-isle sweater
  dad: makeChar({
    skin: PAL.skin,
    hair: PAL.hairBrown,
    hairStyle: 'bald',
    beard: PAL.hairBrown,
    top: PAL.blue,
    topStyle: 'fairisle',
    pants: PAL.grey,
    shoes: PAL.wood[0],
    phase: 0.55
  }),
  // little brother Tyler: messy hair, hoodie, gaming headset
  tyler: makeChar({
    skin: PAL.skin,
    hair: PAL.hairBlonde,
    hairStyle: 'messy',
    headset: true,
    top: PAL.grey,
    topStyle: 'hoodie',
    pants: PAL.grey,
    shoes: PAL.grey[1],
    phase: 0.1
  }),
  // aunt Deb: blonde bun, reindeer-antler headband, purple sweater
  deb: makeChar({
    skin: PAL.tan,
    hair: PAL.hairBlonde,
    hairStyle: 'bun',
    hat: 'antlers',
    top: PAL.purple,
    topStyle: 'stripe',
    stripe: PAL.pink[3],
    pants: PAL.wood,
    shoes: PAL.wood[0],
    phase: 0.8
  }),
  // grandpa: grey hair, glasses, red cardigan
  grandpa: makeChar({
    skin: PAL.skin,
    hair: PAL.hairGrey,
    hairStyle: 'short',
    glasses: true,
    beard: PAL.hairGrey,
    top: PAL.red,
    topStyle: 'plain',
    pants: PAL.wood,
    shoes: PAL.wood[0],
    phase: 0.4
  }),
  // neighbour kid: beanie, puffy blue coat
  kid: makeChar({
    skin: PAL.brown,
    hair: PAL.hairBlack,
    hairStyle: 'short',
    hat: 'beanie',
    hatCol: PAL.red,
    top: PAL.blue,
    topStyle: 'plain',
    pants: PAL.grey,
    shoes: PAL.wood[1],
    scarf: PAL.gold,
    phase: 0.2
  })
};
