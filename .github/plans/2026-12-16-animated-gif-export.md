# Animated GIF Export for Pixel Art Builder

## Overview

Let the Pixel Art Builder produce animated GIFs. Phase 1 adds a dependency-free GIF encoder and builds animations from several saved, same-size artworks, both in the editor and through a Copilot canvas action. Phase 2 adds real frames to the artwork format with a frame editor, playback preview, and GIF export of a single animated artwork.

Tracked in [#166](https://github.com/wintermuted/game-of-life/issues/166), with one sub-issue per work item: 1 → #167, 2 → #168, 3 → #169, 4 → #170, 5 → #171, 6 → #172, 7 → #173, 8 → #174, 9 → #175.

**Status: complete.** All nine work items shipped. See [Outcome](#outcome) for how the result differs from the plan.

## Phases

### Phase 1: GIF from Saved Artworks

1. **GIF encoder** (`gif-encoder`): add `packages/pixel-art-app/src/domain/gif.ts`, modelled on `png.ts`, with no new dependencies.
   - Reuse `rasterizeRgba` and `PNG_SCALES` for scaling.
   - Build one global palette across all frames, with one slot reserved for transparency. Throw a clear error above 255 opaque colours.
   - LZW compression, NETSCAPE2.0 loop extension (infinite or a set count), and a per-frame Graphic Control Extension for delay and transparency.
   - Delays in milliseconds, rounded to 10 ms units and clamped to at least 20 ms.
   - Require every frame to have the same dimensions. Export `encodeGif` and `gifFileName` from `domain/index.ts`.
   - Tests in `gif.spec.ts`: header and logical screen, palette size, loop block, frame count, delays, transparency index, too-many-colours error, mismatched-size error, and a round-trip decode check of the pixel indices.
2. **Editor sequence export** (`gif-sequence-export`): add an "Export GIF" flow in the Library panel.
   - Choose saved artworks with the same dimensions as frames, reorder them, set a shared frame delay, scale, and loop setting, then download the `.gif`.
   - Show a live preview of the sequence before export.
   - Report encoder errors (colour limit, mismatched sizes) through the existing session error path.
   - Component tests for selection, ordering, disabled states, and the download call.
3. **Copilot canvas action** (`gif-canvas-action`): add an `export_gif` action to `.github/extensions/pixel-art-builder/extension.json`.
   - Input: ordered artwork `ids`, `delayMs`, `scale`, `loop`, and an output `name`.
   - Write the result to `pixel-art/<name>.gif` in the worktree using the existing worktree-locking helpers. Refuse to overwrite unless explicitly requested.
   - Implement in the canvas provider and server, sharing the encoder from `domain/gif.ts`.
   - Tests for the action's validation and output file.

### Phase 2: Animated Artwork

4. **Animated document format** (`animated-document-format`): bump `PixelDocument` to version 2 in `domain/document.ts`.
   - Add `frames` (each with pixels and `delayMs`) and a `loop` setting.
   - Use a compact layout (a per-document colour palette with per-pixel indices) so multi-frame 128×128 documents fit within the size limit. Revisit `MAX_DOCUMENT_JSON_LENGTH`.
   - Load version 1 files as one-frame animations. Always save version 2.
   - Validation, serialization, and migration tests.
5. **Frame-aware storage and canvas** (`frame-storage-canvas`): update `storage/localLibrary.ts`, `storage/store.ts`, `canvas/canvasStore.ts`, the canvas server, and the `create_asset`/`save_asset` input schemas to accept frames.
   - Thumbnails show the first frame.
   - Existing saved artwork keeps loading.
6. **Frame editing and history** (`frame-editing-history`): extend `usePixelEditor.ts` and `domain/history.ts` with the active frame and add, duplicate, delete, and reorder operations. Undo and redo cover frame operations and drawing on any frame.
7. **Frame strip and playback UI** (`frame-strip-ui`): add a frame strip with thumbnails, per-frame delay inputs, play/pause preview, and an optional onion-skin overlay of the previous frame. Keep files under 500 lines by splitting views and hooks.
8. **Animated GIF export** (`animated-gif-export`): add "Export GIF" in `DocumentPanel.tsx` for the current animation using the existing scale choices. Let the `export_gif` canvas action accept a single animated `documentId`.

### Phase 3: Finish

9. **Docs and verification** (`docs-verification`): update the pixel art README and repo instructions, verify GIF output in the live app and the Copilot canvas, and mark this plan complete.

## Relevant Files

| File                                                     | Purpose                                  |
| -------------------------------------------------------- | ---------------------------------------- |
| `packages/pixel-art-app/src/domain/png.ts`               | Existing encoder and rasterizer to reuse |
| `packages/pixel-art-app/src/domain/gif.ts`               | New GIF encoder                          |
| `packages/pixel-art-app/src/domain/document.ts`          | Artwork format, validation, migration    |
| `packages/pixel-art-app/src/domain/history.ts`           | Undo/redo                                |
| `packages/pixel-art-app/src/editor/LibraryPanel.tsx`     | Sequence export entry point              |
| `packages/pixel-art-app/src/editor/DocumentPanel.tsx`    | Single-artwork export                    |
| `packages/pixel-art-app/src/editor/usePixelEditor.ts`    | Editor state and frame operations        |
| `packages/pixel-art-app/src/editor/useArtworkSession.ts` | Save, import, and export orchestration   |
| `packages/pixel-art-app/src/storage/localLibrary.ts`     | Browser library storage                  |
| `packages/pixel-art-app/src/canvas/canvasStore.ts`       | Copilot canvas store                     |
| `.github/extensions/pixel-art-builder/extension.json`    | Canvas action schemas                    |
| `.github/extensions/pixel-art-builder/provider.mjs`      | Canvas action handlers                   |
| `.github/extensions/pixel-art-builder/server.mjs`        | Canvas server backend                    |

## Verification

- Encoder tests prove valid GIF structure, timing, transparency, looping, and errors for unsupported input.
- Exported GIFs open and animate correctly in a browser.
- The `export_gif` canvas action writes a working file to `pixel-art/`.
- Version 1 artwork still loads after the format change, and undo/redo works across frames.

## Decisions

- Phased delivery: sequence export first, then frame editing on the same encoder.
- In-house GIF encoder with no new dependencies, matching the PNG approach.
- Include a Copilot canvas action that writes GIFs to `pixel-art/`.
- Tickets: a parent tracking issue plus one sub-issue per work item.

## Notes

- GIF limits: at most 255 opaque colours per animation, 10 ms timing units, and browsers slow frames under 20 ms.
- Animated PNG is a possible later addition if the colour limit becomes a problem.
- Lint, typecheck, and build are left to CI.

## Outcome

- **Format.** Version 2 stores `plays` (the planned `loop` setting; 0 loops forever), a first-use `palette` and, per frame, `delayMs` plus hex `rows` (2 digits per pixel, 4 above 255 colours). Documents allow 1–64 frames and 262,144 pixels in total; the JSON limit rose to 2,000,000 characters. Editor and agent inputs may give frames as colour `pixels`.
- **Canvas action.** Instead of a separate `documentId`, `export_gif` adds every frame of each artwork in `ids`. With one id and no `delayMs`/`plays`, it exports the artwork exactly as saved. `create_asset` accepts `frames` and `plays`.
- **Backend files.** The canvas backend lives in `packages/pixel-art-app/canvas-server/` (`plugin.ts`, `gifExport.ts`, `files.ts`), not in the extension's `provider.mjs`/`server.mjs`.
- **UI.** The GIF sequence builder is its own panel below the Library. The Frames panel sits under the canvas, and the Artwork panel's PNG export now writes the current frame.
- **Verification.** Exported GIFs were decoded in Chrome with `ImageDecoder` (frame count, delays, colours, transparency, loop count). `create_asset` with frames and `export_gif` were run through the Copilot canvas; 118 Vitest tests pass.
