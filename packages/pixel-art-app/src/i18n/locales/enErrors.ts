/**
 * The English error messages, shared by the editor and the code that raises the errors.
 *
 * `PixelArtError` fills these in for its English `message`, so the domain and storage code, which
 * also runs in the canvas server, needs no i18n library. The editor translates them by key.
 */
const enErrors = {
  frameSize: 'Frame width and height must each be 1–{{max, number}} pixels.',
  marginRange: 'Margins and spacing must be whole numbers from 0 to {{max, number}}.',
  noFramesFit: 'No complete frames fit. Reduce the frame size or margins.',
  cellRange: 'Choose a first and last cell in order, from 1 to {{max, number}}.',
  frameLimit_one: 'Select at most {{count, number}} frame at this size.',
  frameLimit_other: 'Select at most {{count, number}} frames at this size.',
  animationName: 'Use an animation name with 1–{{max, number}} characters.',
  chooseCells: 'Choose a first and last cell.',
  frameDelay: 'Use a frame delay of 0–{{max, number}} ms.',
  playCount: 'Use a play count of 0–{{max, number}} (0 loops forever).',
  animationLimit_one: 'Use at most {{count, number}} spritesheet animation.',
  animationLimit_other: 'Use at most {{count, number}} spritesheet animations.',
  animationNamesDistinct: 'Animation names must be distinct.',
  chooseSheetAnimation: 'Choose a sheet animation to export.',
  sheetNotEditable: 'This spritesheet cannot be changed right now.',
  pngTooLarge: 'Choose a PNG no larger than {{size, number}} MB.',
  pngInvalid: 'This file is not a valid PNG. Choose a static PNG spritesheet.',
  pngDimensions:
    'The PNG must fit within {{side, number}} pixels on each side and {{pixels, number}} pixels total.',
  pngAnimated: 'Animated PNGs are not supported. Choose a static sheet.',
  pngDecode: 'The PNG could not be decoded. Try exporting the sheet again.',
  pngMismatch: 'The decoded PNG does not match its declared dimensions.',
  pngUnreadable: 'This browser could not read the PNG pixels.',
  gifDelay: 'Frame delay must be a non-negative number of milliseconds.',
  gifNoFrames: 'A GIF needs at least one frame.',
  gifFrameLimit_one: 'A GIF supports at most {{count, number}} frame.',
  gifFrameLimit_other: 'A GIF supports at most {{count, number}} frames.',
  gifInvalidImage: 'Every GIF frame must be a valid pixel image.',
  gifFrameSize: 'Every GIF frame must have the same width and height.',
  gifScale: 'GIF scale must be one of {{scales}}',
  gifPlays: 'Plays must be 0 (forever) or a whole number up to {{max}}.',
  gifColors: 'GIF supports at most {{max, number}} colors across all frames.',
  gifTooLarge: 'The GIF would be larger than {{max}} bytes.',
  fileTooLarge: 'File is too large to be a pixel art document.',
  storageFull: 'Browser storage is full. Export the JSON or free space, then retry.',
  storageUnavailable: 'Browser storage is unavailable: {{detail}}',
  alreadyExists: 'Artwork {{id}} already exists; not overwriting it.',
  deletedSinceOpened: 'The saved artwork was deleted since it was opened.',
  changedSinceEdits: 'The saved artwork changed since these edits began.',
  changedBeforeDelete: 'The saved artwork changed; reopen it before deleting.',
  canvasDisconnected:
    'Lost connection to the canvas server; agent saves to this artwork are blocked until it reconnects.',
  canvasUnreachable: 'The canvas server is unreachable ({{detail}}).',
  canvasStatus: 'Canvas server responded {{status}}.',
  disconnected: 'Disconnected.',
};

export default enErrors;
