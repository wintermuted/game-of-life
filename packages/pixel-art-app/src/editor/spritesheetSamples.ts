import rpgWalk from '../assets/spritesheets/arikel-rpg-walk.png?no-inline';
import knight from '../assets/spritesheets/cryptkin-knight.png?no-inline';
import spacedSlime from '../assets/spritesheets/cryptkin-slime-idle-spaced.png?no-inline';
import slime from '../assets/spritesheets/cryptkin-slime.png?no-inline';
import eightDirection from '../assets/spritesheets/ronen-ness-eight-direction.png?no-inline';

export const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';

export interface AssetCredit {
  name: string;
  author: string;
  source: string;
}

export const CRYPTKIN_CREDIT: AssetCredit = {
  name: 'Cryptkin Free',
  author: 'callmenath',
  source: 'https://opengameart.org/content/cryptkin-free-animated-16x16-knight-and-slime',
};

export interface SpritesheetSample {
  id: string;
  name: string;
  url: string;
  credit: AssetCredit;
  width: number;
  height: number;
  first: number;
  last: number;
  margin?: number;
  gapX?: number;
  delayMs?: number;
  playsOnce?: boolean;
}

export const SPRITESHEET_SAMPLES: readonly SpritesheetSample[] = [
  {
    id: 'cryptkin-knight',
    name: 'Cryptkin knight (hurt)',
    url: knight,
    credit: CRYPTKIN_CREDIT,
    width: 16,
    height: 16,
    first: 13,
    last: 14,
    delayMs: 125,
    playsOnce: true,
  },
  {
    id: 'cryptkin-slime',
    name: 'Cryptkin slime (hop)',
    url: slime,
    credit: CRYPTKIN_CREDIT,
    width: 16,
    height: 16,
    first: 5,
    last: 8,
    delayMs: 125,
  },
  {
    id: 'cryptkin-slime-idle-spaced',
    name: 'Cryptkin slime (idle, with spacing)',
    url: spacedSlime,
    credit: CRYPTKIN_CREDIT,
    width: 16,
    height: 16,
    first: 1,
    last: 4,
    margin: 3,
    gapX: 2,
    delayMs: 200,
  },
  {
    id: 'arikel-rpg-walk',
    name: 'Four-direction RPG walk',
    url: rpgWalk,
    credit: {
      name: '2D RPG character walk spritesheet',
      author: 'arikel',
      source: 'https://opengameart.org/content/2d-rpg-character-walk-spritesheet',
    },
    width: 24,
    height: 32,
    first: 1,
    last: 8,
  },
  {
    id: 'ronen-ness-eight-direction',
    name: 'Eight-direction RPG character',
    url: eightDirection,
    credit: {
      name: 'RPG sprite - 8 direction human male 16x16',
      author: 'Ronen Ness (TheNess)',
      source: 'https://opengameart.org/content/rpg-sprite-8-direction-human-male-16x16',
    },
    width: 16,
    height: 16,
    first: 1,
    last: 6,
  },
];
