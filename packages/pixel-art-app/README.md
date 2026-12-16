# Pixel Art Builder

A standalone browser editor for small, transparent pixel art. It is a separate
Nx/Vite application (`@game-of-life/pixel-art-app`) and is **not** part of the
Game of Life app, Storybook, or the GitHub Pages deployment.

```bash
npm run dev:pixel-art          # http://localhost:3100
```

## Features (phase 1)

- Fixed-size, fully transparent documents: default 32×32; width and height are
  chosen independently from 1–128 when the artwork is created and never change.
- Zero-based coordinates with `0,0` in the top-left; pixels are stored row-major.
- Pencil and eraser, a 12-color palette and a custom RGB/hex color picker.
- Integer zoom (1×–32×) and native scrolling; the keyboard cursor scrolls into view.
- Pointer capture with coalesced samples and line interpolation, so fast strokes
  stay continuous and are clipped at the canvas edge.
- One undo/redo entry per stroke that actually changed pixels.
- Browser-local library: save, list, reopen, delete. Unsaved edits are backed up
  as drafts keyed by document ID and can be recovered after a reload.
- Visible storage errors (for example a full quota): edits stay open, and the
  alert offers retry and a JSON backup export.
- JSON export/import (import always creates a new ID, so it never overwrites).
- Transparent PNG export at 1×, 2×, 4× or 8×, encoded from the document — never
  from the editor viewport, cursor, checkerboard or zoom.

### Keyboard

| Key                       | Action                       |
| ------------------------- | ---------------------------- |
| Arrows (Shift = 8 pixels) | Move the cursor              |
| Space / Enter             | Paint or erase at the cursor |
| B or P / E                | Pencil / eraser              |
| + / −                     | Zoom in / out                |
| Ctrl+Z, Ctrl+Shift+Z or Y | Undo, redo                   |
| Ctrl+S                    | Save                         |

## `.pixel.json` format (version 1)

```json
{
  "format": "game-of-life.pixel-art",
  "version": 1,
  "id": "3f2b0c9e-1d6a-4c55-9a0e-6f1f6a2b7c10",
  "name": "Hero",
  "width": 3,
  "height": 2,
  "pixels": ["#ff0000", null, "#00ff00", null, null, "#0000ff"]
}
```

- `id`: 8–64 lowercase letters, digits or hyphens; stable across saves.
- `name`: 1–80 characters, single-spaced, no control characters.
- `width`/`height`: integers 1–128.
- `pixels`: exactly `width × height` entries, row-major from the top-left; each
  entry is an opaque lowercase `#rrggbb` color or `null` (transparent).
- Unknown fields, other versions, sparse arrays and alpha/uppercase colors are
  rejected. Files are limited to 1,000,000 characters.

Validation lives in `src/domain/` and has no React, DOM or storage dependencies,
so every store and transfer path uses the same strict rules.

## Storage

Browser artwork is stored in `localStorage` under `pixel-art:v1:doc:<id>` as
`{ revision, document }`. Each save writes a new revision; saves are create-only
for new artwork and otherwise require the revision the edits started from, so a
second tab (or a stale recovered draft) cannot silently overwrite newer work.
Drafts (`pixel-art:v1:draft:<id>`) keep their base revision; if the saved
artwork changed since, saving reports a conflict and offers **Save as copy**.
Corrupt entries are skipped and reported rather than breaking the library.

If `localStorage` is unavailable, the editor still works for the current tab and
shows an error; export JSON to keep work.

## Architecture

| Path           | Responsibility                                                   |
| -------------- | ---------------------------------------------------------------- |
| `src/domain/`  | Document model/validator, stroke history, PNG encoder (pure TS). |
| `src/storage/` | `ArtworkStore` interface, browser store, file helpers.           |
| `src/editor/`  | React UI built with Wintermuted UI components and theme.         |
| `src/main.tsx` | Browser entry: theme provider and browser store.                 |

Canvas geometry, hit-testing, colored-cell drawing and stroke line
interpolation come from `@game-of-life/ui-grid/canvas` (aliased to
`packages/ui-grid/src/canvas.ts`). That module has no Life or engine types, and
the Life grid itself uses the same helpers; nothing here imports `LifeGrid` or
the simulator.

## Testing

```bash
cd packages/pixel-art-app && npx vitest run
```

Tests cover strict validation, row-major coordinates, one-entry-per-stroke
history, PNG output decoded with Node's zlib (dimensions, orientation, RGB and
alpha on an asymmetric 3×2 fixture at every scale), storage conflicts and
quota recovery, and pointer/keyboard smoke tests.

## Out of scope

Simulation/board import, layers, selection, animation, sprite sheets, PNG
import, collaboration/accounts and deployment.
