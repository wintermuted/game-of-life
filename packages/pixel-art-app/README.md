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
- **View** options: show transparent pixels as a checkerboard, as nothing (see-through),
  or against a chosen background color, and show or hide the grid lines (8× and up).
  They are remembered in browser storage and never change the artwork or its PNG.
- Pointer capture with coalesced samples and line interpolation, so fast strokes
  stay continuous and are clipped at the canvas edge.
- One undo/redo entry per stroke that actually changed pixels, and per frame edit.
- Layout uses Wintermuted UI components without restyling them: Artwork, artwork-source
  tabs and Frames are cards; Color, View (with the theme picker) and Keyboard shortcuts
  are collapsible sections in the right rail. The Artwork card holds name, Save/New/Import
  and one Export row (size plus PNG, GIF and JSON). Library, Examples and Combine share one
  tabbed card; the Library tab shows a count when recoverable drafts exist. Icon buttons
  have tooltips, and confirmations appear as a toast that hides after 6 seconds; errors
  and warnings stay as alerts until dismissed.
- **Frames** panel for animation: add a blank frame, duplicate, reorder or delete frames
  (at least one always remains), set each frame's delay and the play count, toggle onion
  skin (the previous frame shows faintly behind transparent pixels) and preview playback
  in the main canvas (drawing or editing a frame stops it). With a single frame only Add
  and Duplicate show; animation settings appear once there are two or more frames.
  Undo and redo jump to the frame they changed. A document holds 1–64 frames and at most
  262,144 pixels in total (16 full 128×128 frames).
- Browser-local library: save, list, reopen, delete. Unsaved edits are backed up
  as drafts keyed by document ID and can be recovered after a reload.
- Visible storage errors (for example a full quota): edits stay open, and the
  alert offers retry and a JSON backup export.
- JSON export/import (import always creates a new ID, so it never overwrites).
- Transparent PNG export of the current frame at 1×, 2×, 4× or 8×, encoded from the
  document — never from the editor viewport, cursor, view background, grid lines or zoom.
- **Export GIF** in the Artwork panel encodes every frame with its own delay and the
  artwork's play count, at the chosen export scale.
- **Combine** tab: pick saved, same-size artworks (repeats allowed; each adds all
  of its frames), reorder them, set one frame delay, scale and play count, watch the live preview and
  download `<name>@<scale>x.gif`. The in-house encoder (`src/domain/gif.ts`) shares
  one palette across frames, so an animation can use at most 255 colors; delays are
  stored in 10 ms steps with a 20 ms minimum. Frames come from saved artwork, so save
  edits before adding them.
- **Examples** tab with 14 bundled, read-only examples (`src/domain/examples.ts`) with
  thumbnails, including six looping JRPG sprite animations (`src/domain/sprites/`).
  Opening one loads an unsaved copy with a new ID, so saving never
  changes the example. The examples appear in both the browser app and the canvas.

#### Example credits

Open **Asset credits** in the editor header to see the creator, source, and license
for each imported animation. The animated sprites are CC0 (public domain).

- Knight and slime: [Cryptkin Free](https://opengameart.org/content/cryptkin-free-animated-16x16-knight-and-slime)
  by [callmenath](https://callmenath.itch.io).
- Elliot: [Elliot RPG](https://opengameart.org/content/elliot-rpg) by software_atelier.

### Import a spritesheet

1. Choose **Artwork → Import → PNG spritesheet**. Pick a local static PNG, or
   use **Or try a sample** to preview a bundled JRPG sheet with its grid and
   frame range already set. Bundle credits and CC0 licenses are in **Asset credits**.
2. Set the frame width and height, and adjust **Margins and spacing** if the
   sheet needs them. The grid skips incomplete edge cells without cropping the PNG.
3. Click or tap the first and last frames of one animation on the full sheet,
   or enter their cell numbers. The sheet stays in view while the settings
   scroll, and the selected range is highlighted. Cells are numbered left to
   right, then top to bottom, including empty cells. Set the frame delay and
   plays, then choose **Import frames** to open the selection as new artwork, or
   **Edit sheet** to open the entire PNG with that selection as its first animation.

The source PNG stays local. Imports support files up to 8 MB, at most 4,096 pixels
per side and 4,194,304 pixels in total. Selected frames must meet the existing
artwork frame and pixel limits. If selected pixels have partial transparency,
confirm conversion to either fully transparent (below 50% opacity) or fully
opaque. Packed atlases are not supported.

### Edit and save a spritesheet

**Edit sheet** supports sheets up to 512 × 512 pixels. It keeps all pixels in
their original positions, including margins, spacing and pixels outside the grid.
Use the main canvas to draw or erase normally. In **Sheet animations**, choose
**Add animation** or **Edit animation** to drag across a range, tap its two ends,
or enter its first and last cell numbers. When editing an existing animation,
drag its highlighted range to move it without changing its length. Give each animation a distinct
name and timing, then choose **Save animation**. The preview plays the selected
animation without changing the sheet, and **Export GIF** exports only that range.

**Save** stores the sheet and its animations in the Library. **JSON** exports a
reopenable project with the same data. **Sheet PNG** exports just the whole image
at its original size, without selection outlines, grid lines or animation data.
If the source uses partial transparency, confirm conversion for the entire sheet
before opening it for editing.

### Keyboard

| Key                       | Action                       |
| ------------------------- | ---------------------------- |
| Arrows (Shift = 8 pixels) | Move the cursor              |
| Space / Enter             | Paint or erase at the cursor |
| B or P / E                | Pencil / eraser              |
| + / −                     | Zoom in / out                |
| Ctrl+Z, Ctrl+Shift+Z or Y | Undo, redo                   |
| Ctrl+S                    | Save                         |

## `.pixel.json` format (version 2)

```json
{
  "format": "game-of-life.pixel-art",
  "version": 2,
  "id": "3f2b0c9e-1d6a-4c55-9a0e-6f1f6a2b7c10",
  "name": "Blink",
  "width": 3,
  "height": 2,
  "plays": 0,
  "palette": ["#ff0000", "#00ff00"],
  "frames": [
    { "delayMs": 100, "rows": ["010002", "000000"] },
    { "delayMs": 250, "rows": ["000000", "020001"] }
  ]
}
```

- `id`: 8–64 lowercase letters, digits or hyphens; stable across saves.
- `name`: 1–80 characters, single-spaced, no control characters.
- `width`/`height`: integers 1–128.
- `plays`: how many times the animation plays, 0–65,536; `0` loops forever.
- `palette`: distinct opaque lowercase `#rrggbb` colors in first-use order.
- `frames`: 1–64 frames, each with `delayMs` (integer 0–655,350) and `height` `rows`.
  A row is a lowercase hex string with one code per pixel from the left: `0` is
  transparent and `n` is `palette[n - 1]`. Codes are 2 hex digits, or 4 when the
  palette has more than 255 colors.
- A spritesheet adds `sheet: { grid, animations }` and stores its entire bitmap in
  exactly one frame with dimensions up to 512 × 512. `grid` contains `width`,
  `height`, `marginX`, `marginY`, `gapX` and `gapY`. `animations` holds up to 32
  named ranges of complete cells, each with `name`, `first`, `last`, `delayMs` and
  `plays`. Cell numbers are one-based in row-major order.
- Version 1 files (a single `pixels` array of `width × height` colors or `null`,
  row-major from the top-left) still load as one frame with a 100 ms delay that
  loops forever, and are saved as version 2. Editor and agent inputs may give each
  version 2 frame a `pixels` array instead of `rows`.
- Unknown fields, other versions, sparse arrays and alpha/uppercase colors are
  rejected. Files are limited to 2,000,000 characters.

Validation lives in `src/domain/` and has no React, DOM or storage dependencies,
so every store and transfer path uses the same strict rules.

## Storage

Browser artwork is stored in `localStorage` under `pixel-art:v1:doc:<id>` as
`{ revision, document }`. Each save writes a new revision; saves are create-only
for new artwork and otherwise require the revision the edits started from, so a stale
recovered draft or an older tab's edits are rejected once a newer save exists.
The browser check-then-write is not atomic across tabs: it detects revisions that
have already changed but does not coordinate truly simultaneous saves. The canvas
store (below) serializes UI and agent writes for a stronger guarantee.
Drafts (`pixel-art:v1:draft:<id>`) keep their base revision; if the saved
artwork changed since, saving reports a conflict and offers **Save as copy**.
Corrupt entries are skipped and reported rather than breaking the library.

If `localStorage` is unavailable, the editor still works for the current tab and
shows an error; export JSON to keep work.

## Copilot canvas (phase 2)

The project extension `.github/extensions/pixel-art-builder/` opens the same
editor as a Copilot app canvas that saves to this worktree instead of the browser.

**Setup.** Run `npm install` in this worktree (Node.js 22.12+). The extension is
declared in `extension.json`, so it stays dormant until the canvas is opened. Open
it from chat ("open the Pixel Art Builder canvas") or with
`open_canvas({ canvasId: "pixel-art-builder", input: { documentId? } })`.

**How it runs.** `extension.mjs` forwards to `provider.mjs`, which starts one
`server.mjs` child per worktree (guarded by `node_modules/.pixel-art-canvas.lock`).
The child runs Vite in `copilot-canvas` mode on `127.0.0.1:<random port>` with the
backend in `canvas-server/` (loaded through Vite, so it shares `src/domain/`).
The server exits when the last canvas panel closes; reopening or reloading the
extension starts a new one, and panels rehydrate.

**Data.**

- Artwork: `pixel-art/<id>.pixel.json` at the worktree root (commit what you want
  to keep). Revisions are content hashes.
- GIF exports from `export_gif`: `pixel-art/<name>@<scale>x.gif`. They never use the
  `.pixel.json` suffix, so they are not listed as artwork.
- Recoverable drafts: `pixel-art/.drafts/<id>.pixel.json` (git-ignored), written as
  `{ baseRevision, document }` while a panel has unsaved edits.
- Writes go to a flushed temp file that is renamed (or hard-linked for create-only)
  into place. A leftover `pixel-art/.tmp-*` file is an interrupted write and can be
  deleted.
- The canvas never reads or writes browser `localStorage` artwork. Move work between
  the browser app and the canvas explicitly with **Export JSON** / **Import JSON**
  (imports always get a new ID).

**Recovery.** After a crash or closed panel, open the canvas and use the
**Recoverable drafts** list. A draft keeps the revision it started from, so if the
artwork changed since, saving it reports a conflict and **Save as copy** keeps both.
Agent saves never delete drafts; a panel save removes only the draft that panel
wrote, and a failure to remove it is reported as a warning on a successful save. To
recover by hand, the `document` field of a draft file is a valid `.pixel.json`.

**Safety.**

- Loopback only. Each panel gets a random token in the URL fragment; every API call,
  including the event stream (read with `fetch`, not `EventSource`), sends that token
  and panel id as headers (never in a request URL), plus the expected `Host`, same
  `Origin` and a JSON body of at most about 4 MB. `/` and `index.html` return 404 on
  the canvas origin,
  and Vite file serving is limited to this package, `ui-grid/src` and
  `node_modules`, so the rest of the worktree (including `pixel-art/`) is not
  readable over HTTP.
- IDs are validated; the artwork and draft directories must be real directories
  inside the worktree, and links or junctions (or swaps during a read) are refused.
  Writes pin the directory's identity and re-check it around the temp-file create,
  link/rename and result; a swap aborts the write before any content is written.
  Node has no `openat`, so a swap in the instant before a rename can only make the
  rename fail.
- One writable panel per artwork: the first panel showing an ID holds its lease;
  others are read-only for it (they can **Save as copy**). A disconnected owner
  keeps the lease until its panel is closed.
- One serial queue orders every UI and agent write. Creates are create-only and
  replaces must match the current revision. Each panel sends one state report at a
  time (always the latest), so an older report cannot overwrite a newer one.
- Before an agent `save_asset`, the owning panel is paused (new edits blocked) and
  each of its event-stream connections must acknowledge once, quoting its
  server-assigned connection ID, with its current state. Duplicate or unknown
  acknowledgements are refused. The save is
  rejected if any client has unsaved or in-progress edits (`panel_dirty`), or does
  not answer or disconnects first (`panel_stale`). Clean panels reload the new
  revision before editing resumes; a panel that has diverged gets a conflict prompt
  instead of losing edits.

**Agent actions.** Each takes JSON input validated against `extension.json`.

| Action         | Input                                                      | Result                                                              |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| `list_assets`  | `{}`                                                       | `{ entries: [{ id, name, width, height, revision }], invalidKeys }` |
| `read_asset`   | `{ id }`                                                   | `{ document, revision }`                                            |
| `create_asset` | `{ name, id?, width?, height?, pixels?, frames?, plays? }` | `{ document, revision }` (create-only)                              |
| `save_asset`   | `{ id, document, expectedRevision }`                       | `{ document, revision }`                                            |
| `export_gif`   | `{ ids, name, delayMs?, scale?, plays?, overwrite? }`      | `{ path, name, width, height, frames, delayMs, plays, bytes }`      |

Documents in `read_asset`, `save_asset` and results use colored `frames[].pixels`
(not the stored `rows`). `create_asset` takes `pixels` for one frame or `frames`
(`[{ pixels, delayMs? }]`, delay default 100), not both.

`export_gif` reads the saved files (not unsaved panel edits) and adds every frame of each
artwork in `ids` order (repeats allowed). Without `delayMs` each frame keeps its saved
delay (the result reports `delayMs: null`); without `plays` a single artwork uses its own
play count and a sequence loops forever. Scale defaults to 4×.
It refuses to replace an existing GIF unless `overwrite` is `true`.

Error codes include `conflict`, `invalid_artwork`, `invalid_id`, `not_found`,
`panel_dirty`, `panel_stale`, `not_owner` and `unsupported_gif` (mismatched frame
sizes, more than 256 frames or more than 255 colors).

Canvas HTTP errors are `{ error: { code, message } }`. Errors the panel can show
also carry a catalog `key` and its `values` (and, for `invalidDocument`, the
`problems` as more keys and values), which the panel translates; it never shows
the English `message`. A save warning has the same `key`, `values` and `message`.

The canvas follows the host's light/dark mode (`data-color-mode`) for editor chrome
only; artwork colors are document data and are never recolored.

## Architecture

| Path                                 | Responsibility                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `src/domain/`                        | Document model/validator, frame edits, stroke history, PNG and GIF encoders (pure TS). |
| `src/storage/`                       | `ArtworkStore` interface, browser store, file helpers.                                 |
| `src/editor/`                        | React UI built with Wintermuted UI components and theme.                               |
| `src/main.tsx`                       | Browser entry: theme provider and browser store.                                       |
| `src/canvas/`                        | HTTP/SSE `ArtworkStore` used inside the Copilot canvas.                                |
| `src/canvas-main.tsx`, `canvas.html` | Canvas entry: panel credentials and host theme.                                        |
| `canvas-server/`                     | Node backend: contained atomic files, coordinator, HTTP API.                           |

Canvas geometry, hit-testing, colored-cell drawing and stroke line
interpolation come from `@game-of-life/ui-grid/canvas` (aliased to
`packages/ui-grid/src/canvas.ts`). That module has no Life or engine types, and
the Life grid itself uses the same helpers; nothing here imports `LifeGrid` or
the simulator.

## Testing

```bash
cd packages/pixel-art-app && npx vitest run
```

Tests cover strict validation, the version 2 palette/rows codec and version 1
migration, row-major coordinates, frame operations, one-entry-per-stroke history, PNG output decoded with Node's zlib (dimensions, orientation, RGB and
alpha on an asymmetric 3×2 fixture at every scale), GIF output decoded by an
independent LZW decoder in the test (palette, delays, loop block, transparency,
disposal, dictionary resets and error cases), the Frames and GIF panels, storage conflicts and
quota recovery, and pointer/keyboard smoke tests. Canvas tests (`canvas-server/`,
`src/canvas/`, `src/editor/sharedStore.spec.tsx`) cover path containment against
links and junctions, atomic and create-only writes, leases, pause/ack against
in-flight strokes, draft preservation, HTTP auth/origin/size checks, agent actions
and the extension's worktree lock. CI runs them when the extension changes.

## Out of scope

Simulation/board import, layers, selection, per-frame dimensions, tweening, sprite
sheets, animated GIF or PNG import, collaboration/accounts, multi-tab locking for the browser store, and
deployment.
