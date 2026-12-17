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
- One undo/redo entry per stroke that actually changed pixels.
- Browser-local library: save, list, reopen, delete. Unsaved edits are backed up
  as drafts keyed by document ID and can be recovered after a reload.
- Visible storage errors (for example a full quota): edits stay open, and the
  alert offers retry and a JSON backup export.
- JSON export/import (import always creates a new ID, so it never overwrites).
- Transparent PNG export at 1×, 2×, 4× or 8×, encoded from the document — never
  from the editor viewport, cursor, view background, grid lines or zoom.
- **Animated GIF** panel: pick saved, same-size artworks as frames (repeats allowed),
  reorder them, set one frame delay, scale and play count, watch the live preview and
  download `<name>@<scale>x.gif`. The in-house encoder (`src/domain/gif.ts`) shares
  one palette across frames, so an animation can use at most 255 colors; delays are
  stored in 10 ms steps with a 20 ms minimum. Frames come from saved artwork, so save
  edits before adding them.
- Gallery of 8 bundled, read-only examples (`src/domain/examples.ts`) with
  thumbnails. Opening one loads an unsaved copy with a new ID, so saving never
  changes the example. The gallery appears in both the browser app and the canvas.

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
  `Origin` and a JSON body of at most about 2 MB. `/` and `index.html` return 404 on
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

| Action         | Input                                                 | Result                                                              |
| -------------- | ----------------------------------------------------- | ------------------------------------------------------------------- |
| `list_assets`  | `{}`                                                  | `{ entries: [{ id, name, width, height, revision }], invalidKeys }` |
| `read_asset`   | `{ id }`                                              | `{ document, revision }`                                            |
| `create_asset` | `{ name, id?, width?, height?, pixels? }`             | `{ document, revision }` (create-only)                              |
| `save_asset`   | `{ id, document, expectedRevision }`                  | `{ document, revision }`                                            |
| `export_gif`   | `{ ids, name, delayMs?, scale?, plays?, overwrite? }` | `{ path, name, width, height, frames, delayMs, plays, bytes }`      |

`export_gif` reads the saved files (not unsaved panel edits), uses `ids` as the frame
order (repeats allowed), and defaults to 100 ms, 4× and looping forever (`plays: 0`).
It refuses to replace an existing GIF unless `overwrite` is `true`.

Error codes include `conflict`, `invalid_artwork`, `invalid_id`, `not_found`,
`panel_dirty`, `panel_stale`, `not_owner` and `unsupported_gif` (mismatched frame
sizes or more than 255 colors).

The canvas follows the host's light/dark mode (`data-color-mode`) for editor chrome
only; artwork colors are document data and are never recolored.

## Architecture

| Path                                 | Responsibility                                                            |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `src/domain/`                        | Document model/validator, stroke history, PNG and GIF encoders (pure TS). |
| `src/storage/`                       | `ArtworkStore` interface, browser store, file helpers.                    |
| `src/editor/`                        | React UI built with Wintermuted UI components and theme.                  |
| `src/main.tsx`                       | Browser entry: theme provider and browser store.                          |
| `src/canvas/`                        | HTTP/SSE `ArtworkStore` used inside the Copilot canvas.                   |
| `src/canvas-main.tsx`, `canvas.html` | Canvas entry: panel credentials and host theme.                           |
| `canvas-server/`                     | Node backend: contained atomic files, coordinator, HTTP API.              |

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
alpha on an asymmetric 3×2 fixture at every scale), GIF output decoded by an
independent LZW decoder in the test (palette, delays, loop block, transparency,
disposal, dictionary resets and error cases), the GIF panel, storage conflicts and
quota recovery, and pointer/keyboard smoke tests. Canvas tests (`canvas-server/`,
`src/canvas/`, `src/editor/sharedStore.spec.tsx`) cover path containment against
links and junctions, atomic and create-only writes, leases, pause/ack against
in-flight strokes, draft preservation, HTTP auth/origin/size checks, agent actions
and the extension's worktree lock. CI runs them when the extension changes.

## Out of scope

Simulation/board import, layers, selection, frame-by-frame animation editing (planned
in `.github/plans/2026-12-16-animated-gif-export.md`), sprite sheets, PNG
import, collaboration/accounts, multi-tab locking for the browser store, and
deployment.
