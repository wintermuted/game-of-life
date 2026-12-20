import rpgWalk from '../assets/spritesheets/arikel-rpg-walk.png?no-inline';
import knight from '../assets/spritesheets/cryptkin-knight.png?no-inline';
import spacedSlime from '../assets/spritesheets/cryptkin-slime-idle-spaced.png?no-inline';
import slime from '../assets/spritesheets/cryptkin-slime.png?no-inline';
import eightDirection from '../assets/spritesheets/ronen-ness-eight-direction.png?no-inline';

/** The URL of the CC0 1.0 public domain dedication, which the bundled sample assets use. */
export const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';

/** The attribution for a third-party asset. */
export interface AssetCredit {
  /** The asset's title. */
  name: string;
  /** The asset's creator. */
  author: string;
  /** The URL of the page the asset was downloaded from. */
  source: string;
}

/** The credit for the Cryptkin knight and slime spritesheets. */
export const CRYPTKIN_CREDIT: AssetCredit = {
  name: 'Cryptkin Free',
  author: 'callmenath',
  source: 'https://opengameart.org/content/cryptkin-free-animated-16x16-knight-and-slime',
};

/** A bundled spritesheet the user can import, with the grid and animation it starts with. */
export interface SpritesheetSample {
  /** A stable id, used as the sample picker's value. */
  id: string;
  /** The name shown in the picker and given to the imported artwork. */
  name: string;
  /** The URL of the bundled PNG. */
  url: string;
  /** The attribution shown while the sample is loaded. */
  credit: AssetCredit;
  /** The width of each cell, in pixels. */
  width: number;
  /** The height of each cell, in pixels. */
  height: number;
  /** The animation's first cell, 1-based in reading order. */
  first: number;
  /** The animation's last cell, 1-based in reading order. */
  last: number;
  /** The margin on every side of the grid, in pixels. Defaults to `0`. */
  margin?: number;
  /** The horizontal gap between cells, in pixels. Defaults to `0`. */
  gapX?: number;
  /** How long each frame shows, in milliseconds. Defaults to the app's default frame delay. */
  delayMs?: number;
  /** Whether the animation plays once instead of looping forever. */
  playsOnce?: boolean;
}

/** The bundled sample spritesheets, in the order the picker lists them. */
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
