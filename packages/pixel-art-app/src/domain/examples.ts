import {
  PIXEL_DOCUMENT_FORMAT,
  LEGACY_PIXEL_DOCUMENT_VERSION,
  Pixel,
  PixelDocument,
  assertPixelDocument,
} from './document';
import elliotWalk from './sprites/elliot-walk.pixel.json';
import knightAttack from './sprites/knight-attack.pixel.json';
import knightIdle from './sprites/knight-idle.pixel.json';
import knightWalk from './sprites/knight-walk.pixel.json';
import slimeHop from './sprites/slime-hop.pixel.json';
import slimeIdle from './sprites/slime-idle.pixel.json';

/**
 * Builds a single-frame example from text rows.
 *
 * Rows are read top to bottom; `.` is transparent and every other character maps to a color.
 *
 * @param id - The example's document id.
 * @param name - The example's display name.
 * @param palette - The `#rrggbb` color for each character used in `rows`.
 * @param rows - The image rows, all the same length.
 * @throws `Error` if the rows differ in length or use a character missing from `palette`.
 */
function fromRows(
  id: string,
  name: string,
  palette: Record<string, string>,
  rows: readonly string[],
): PixelDocument {
  const width = rows[0]?.length ?? 0;
  const pixels: Pixel[] = rows.flatMap((row, y) => {
    if (row.length !== width) throw new Error(`Example ${id} row ${y} is not ${width} wide.`);
    return [...row].map((key) => {
      if (key === '.') return null;
      const color = palette[key];
      if (!color) throw new Error(`Example ${id} uses unknown color key "${key}".`);
      return color;
    });
  });
  return assertPixelDocument({
    format: PIXEL_DOCUMENT_FORMAT,
    // Examples are authored as single images and load as one-frame artwork.
    version: LEGACY_PIXEL_DOCUMENT_VERSION,
    id,
    name,
    width,
    height: rows.length,
    pixels,
  });
}

/** Read-only starter artwork shown in the gallery. Opening one makes an editable copy. */
export const EXAMPLE_DOCUMENTS: readonly PixelDocument[] = [
  fromRows('example-heart', 'Heart', { r: '#e5484d', p: '#ff9592' }, [
    '.rr...rr.',
    'rprr.rrrr',
    'rpprrrrrr',
    'rrrrrrrrr',
    '.rrrrrrr.',
    '..rrrrr..',
    '...rrr...',
    '....r....',
  ]),
  fromRows('example-smiley', 'Smiley', { y: '#f2cc0c', k: '#1f2328' }, [
    '..yyyy..',
    '.yyyyyy.',
    'yykyykyy',
    'yyyyyyyy',
    'ykyyyyky',
    'yykkkkyy',
    '.yyyyyy.',
    '..yyyy..',
  ]),
  fromRows('example-invader', 'Space invader', { g: '#3fb950' }, [
    '..g.....g..',
    '...g...g...',
    '..ggggggg..',
    '.gg.ggg.gg.',
    'ggggggggggg',
    'g.ggggggg.g',
    'g.g.....g.g',
    '...gg.gg...',
  ]),
  fromRows(
    'example-mushroom',
    'Mushroom',
    { r: '#da3633', w: '#ffffff', s: '#f0d9b5', k: '#1f2328' },
    [
      '...rrrr...',
      '..rrwwrr..',
      '.rrwwwwrr.',
      'rrrrwwrrrr',
      'rwwrrrrwwr',
      'rrrrrrrrrr',
      '...ssss...',
      '...sksk...',
      '...ssss...',
    ],
  ),
  fromRows('example-glider', 'Glider', { g: '#39d353' }, [
    '.....',
    '..g..',
    '...g.',
    '.ggg.',
    '.....',
  ]),
  fromRows('example-sword', 'Sword', { s: '#c9d1d9', y: '#d4a72c', h: '#8b5a2b' }, [
    '......ss',
    '.....sss',
    '....sss.',
    'y..sss..',
    '.yyss...',
    '..hy....',
    '.h..y...',
    'h.......',
  ]),
  fromRows('example-potion', 'Potion', { c: '#8b5a2b', g: '#c9d1d9', p: '#a371f7', w: '#ffffff' }, [
    '..ccc..',
    '..ggg..',
    '..g.g..',
    '.gg.gg.',
    'g.....g',
    'gpppppg',
    'gpwpppg',
    'gpppppg',
    '.ggggg.',
  ]),
  fromRows('example-tree', 'Pine tree', { l: '#2da44e', d: '#1a7f37', t: '#8b5a2b' }, [
    '....l....',
    '...lll...',
    '..lldll..',
    '...lll...',
    '..lllll..',
    '.llldlll.',
    '..lllll..',
    '.lllllll.',
    'lllldllll',
    '....t....',
    '....t....',
  ]),
  // Animated JRPG sprites, all CC0 (public domain). See README "Example credits".
  // Knight and slime: "Cryptkin Free" by callmenath, https://opengameart.org/content/cryptkin-free-animated-16x16-knight-and-slime
  // Elliot: "Elliot RPG" from OpenGameArt, https://opengameart.org/content/elliot-rpg
  ...[knightIdle, knightWalk, knightAttack, slimeIdle, slimeHop, elliotWalk].map((sprite) =>
    assertPixelDocument(sprite),
  ),
];
