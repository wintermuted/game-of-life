import { createHash, randomBytes } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { link, lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { MAX_DOCUMENT_JSON_LENGTH, isValidDocumentId } from '../src/domain';
import { PixelArtError } from '../src/i18n/PixelArtError';

/** The worktree-relative directory that holds artwork documents and exports. */
export const ARTWORK_DIRECTORY = 'pixel-art';
/** The directory inside {@link ARTWORK_DIRECTORY} that holds unsaved panel drafts. */
export const DRAFT_DIRECTORY = '.drafts';
const SUFFIX = '.pixel.json';
/** The largest artwork or draft file read or written, in UTF-8 bytes. */
export const MAX_FILE_BYTES = MAX_DOCUMENT_JSON_LENGTH + 4096;
/** The largest export file written, in bytes (32 MiB). */
export const MAX_EXPORT_BYTES = 32 * 1024 * 1024;
const EXPORT_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}@[1248]x\.gif$/;

/**
 * An expected canvas server failure, reported to callers with a stable code and HTTP status.
 *
 * Faults a canvas panel can show carry a translatable message, which the panel shows in the
 * reader's language. Faults only agents see carry English text.
 */
export class CanvasFault extends Error {
  /** The machine-readable failure code, such as `'conflict'` or `'invalid_id'`. */
  readonly code: string;
  /** The HTTP status to respond with. */
  readonly status: number;
  /** The explanation as a message the panel translates, when it has one. */
  readonly localized?: PixelArtError;

  /**
   * Creates a fault.
   *
   * @param code - The machine-readable failure code.
   * @param message - The explanation: a translatable message for faults a panel can show, or
   * English text for faults only agents see.
   * @param status - The HTTP status. Defaults to `400`.
   */
  constructor(code: string, message: string | PixelArtError, status = 400) {
    super(typeof message === 'string' ? message : message.message);
    this.name = 'CanvasFault';
    this.code = code;
    this.status = status;
    if (typeof message !== 'string') this.localized = message;
  }
}

/** Returns a file's revision: the first 32 lowercase hex digits of its SHA-256 hash. */
export function contentRevision(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 32);
}

/** Returns whether a path is the base directory or inside it. */
function isInside(base: string, candidate: string): boolean {
  const inside = relative(base, candidate);
  return inside === '' || (!inside.startsWith('..') && !isAbsolute(inside));
}

/** Returns a Node.js file system error's code, such as `'ENOENT'`, if it has one. */
function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

/**
 * Reads and writes artwork, draft and export files under a worktree.
 *
 * Every path is re-derived from validated ids and re-checked against the real
 * worktree path on each operation, so swapping a directory for a symlink or
 * junction between calls cannot redirect reads or writes outside the worktree.
 */
export class ArtworkFiles {
  /** The absolute worktree path. */
  readonly root: string;
  /** The absolute path of the artwork directory inside `root`. */
  readonly directory: string;

  /**
   * Creates a file store. No files are touched until a method is called.
   *
   * @param root - The worktree path, resolved against the current directory.
   */
  constructor(root: string) {
    this.root = resolve(root);
    this.directory = join(this.root, ARTWORK_DIRECTORY);
  }

  private async ensureDirectory(path: string, create: boolean): Promise<string | null> {
    const realRoot = await realpath(this.root);
    const expected = resolve(realRoot, relative(this.root, path));
    try {
      const stats = await lstat(path);
      if (stats.isSymbolicLink() || !stats.isDirectory())
        throw new CanvasFault(
          'unsafe_path',
          `${relative(this.root, path)} must be a real directory, not a link.`,
        );
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
      if (!create) return null;
      await mkdir(path);
    }
    const real = await realpath(path);
    if (real !== expected || !isInside(realRoot, real))
      throw new CanvasFault('unsafe_path', 'Artwork directories must stay inside this worktree.');
    return real;
  }

  private async base(draft: boolean, create: boolean): Promise<string | null> {
    const artwork = await this.ensureDirectory(this.directory, create);
    if (!artwork || !draft) return artwork;
    return this.ensureDirectory(join(this.directory, DRAFT_DIRECTORY), create);
  }

  private async target(id: string, draft: boolean, create: boolean): Promise<string | null> {
    if (!isValidDocumentId(id)) throw new CanvasFault('invalid_id', 'Artwork id is malformed.');
    const base = await this.base(draft, create);
    if (!base) return null;
    const path = join(base, `${id}${SUFFIX}`);
    if (dirname(path) !== base)
      throw new CanvasFault('unsafe_path', 'Artwork id resolves outside the artwork directory.');
    try {
      const stats = await lstat(path);
      if (stats.isSymbolicLink() || !stats.isFile())
        throw new CanvasFault('unsafe_path', `Artwork ${id} is not a regular file.`);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
    }
    return path;
  }

  /**
   * Lists the valid ids of saved artwork or drafts, sorted. Returns `[]` if the directory
   * does not exist.
   *
   * @param draft - Whether to list drafts instead of saved artwork.
   * @throws `CanvasFault` `'unsafe_path'` if a directory is a link or outside the worktree.
   */
  async listIds(draft: boolean): Promise<string[]> {
    const base = await this.base(draft, false);
    if (!base) return [];
    const names = await readdir(base);
    return names
      .filter((name) => name.endsWith(SUFFIX))
      .map((name) => name.slice(0, -SUFFIX.length))
      .filter(isValidDocumentId)
      .sort();
  }

  /**
   * Reads an artwork or draft file as text.
   *
   * @param id - The artwork id.
   * @param draft - Whether to read the draft instead of the saved artwork. Defaults to `false`.
   * @returns The file text, or `null` if the file does not exist.
   * @throws `CanvasFault` `'invalid_id'` if the id is malformed, `'unsafe_path'` if the path
   * is a link or changes while opened, or `'too_large'` if the file exceeds
   * {@link MAX_FILE_BYTES}.
   */
  async read(id: string, draft = false): Promise<string | null> {
    const path = await this.target(id, draft, false);
    if (!path) return null;
    let handle;
    try {
      handle = await open(path, 'r');
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return null;
      throw error;
    }
    try {
      const [opened, linked] = await Promise.all([handle.stat(), lstat(path)]);
      if (!opened.isFile() || opened.ino !== linked.ino || opened.dev !== linked.dev)
        throw new CanvasFault('unsafe_path', `Artwork ${id} changed while it was opened.`);
      if (opened.size > MAX_FILE_BYTES)
        throw new CanvasFault(
          'too_large',
          new PixelArtError('artworkTooLarge', { id, max: MAX_FILE_BYTES }),
        );
      return await handle.readFile('utf8');
    } finally {
      await handle.close();
    }
  }

  /**
   * Writes an artwork or draft file atomically, creating directories as needed.
   *
   * Writes go to a flushed sibling temp file that is then renamed (or hard-linked for
   * create-only) into place, so readers never observe a partial file. Node has no
   * openat/O_NOFOLLOW for directories, so the containing directory's identity is pinned
   * and re-verified around every step: if it is swapped for a link or junction, the temp
   * file is removed before any content is written and the write fails.
   *
   * @param id - The artwork id.
   * @param text - The file contents.
   * @param mode - `'create'` to fail if the file exists, or `'replace'` to overwrite it.
   * @param draft - Whether to write the draft instead of the saved artwork. Defaults to `false`.
   * @throws `CanvasFault` `'too_large'` if the text exceeds {@link MAX_FILE_BYTES},
   * `'conflict'` (409) if creating and the file exists, `'invalid_id'` if the id is
   * malformed, or `'unsafe_path'` if a path is a link or changes during the write.
   */
  async write(id: string, text: string, mode: 'create' | 'replace', draft = false): Promise<void> {
    if (Buffer.byteLength(text) > MAX_FILE_BYTES)
      throw new CanvasFault('too_large', new PixelArtError('saveTooLarge'));
    const path = (await this.target(id, draft, true)) as string;
    await this.commit(path, id, text, mode, new PixelArtError('alreadyExists', { id }));
  }

  /**
   * Writes an export file atomically into the artwork directory, like `write`.
   *
   * Exports (GIFs) sit beside artwork but never use the .pixel.json suffix, so they are
   * invisible to listing and can never be mistaken for an artwork document.
   *
   * @param fileName - The file name, such as `cat-walk@4x.gif`: a lowercase slug of up to
   * 80 characters, `@`, a scale of 1, 2, 4 or 8, and `x.gif`.
   * @param bytes - The file contents.
   * @param mode - `'create'` to fail if the file exists, or `'replace'` to overwrite it.
   * @returns The worktree-relative path, such as `pixel-art/cat-walk@4x.gif`.
   * @throws `CanvasFault` `'invalid_input'` if the file name is malformed, `'too_large'` if
   * the bytes exceed {@link MAX_EXPORT_BYTES}, `'conflict'` (409) if creating and the file
   * exists, or `'unsafe_path'` if a path is a link or changes during the write.
   */
  async writeExport(
    fileName: string,
    bytes: Uint8Array,
    mode: 'create' | 'replace',
  ): Promise<string> {
    if (!EXPORT_PATTERN.test(fileName))
      throw new CanvasFault('invalid_input', 'Export file name is malformed.');
    if (bytes.byteLength > MAX_EXPORT_BYTES)
      throw new CanvasFault('too_large', `Exports are limited to ${MAX_EXPORT_BYTES} bytes.`);
    const base = (await this.base(false, true)) as string;
    const path = join(base, fileName);
    if (dirname(path) !== base)
      throw new CanvasFault('unsafe_path', 'Export resolves outside the artwork directory.');
    try {
      const stats = await lstat(path);
      if (stats.isSymbolicLink() || !stats.isFile())
        throw new CanvasFault('unsafe_path', `${fileName} is not a regular file.`);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
    }
    await this.commit(
      path,
      'export',
      bytes,
      mode,
      `${ARTWORK_DIRECTORY}/${fileName} already exists; pass overwrite to replace it.`,
    );
    return `${ARTWORK_DIRECTORY}/${fileName}`;
  }

  private async commit(
    path: string,
    label: string,
    data: string | Uint8Array,
    mode: 'create' | 'replace',
    conflictMessage: string | PixelArtError,
  ): Promise<void> {
    const directory = dirname(path);
    const pinned = await lstat(directory, { bigint: true });
    const temp = join(directory, `.tmp-${label}-${randomBytes(6).toString('hex')}`);
    const handle = await open(temp, 'wx');
    try {
      const identity = await this.fillTemp(handle, directory, pinned, temp, data);
      await this.assertPinned(directory, pinned, temp, identity);
      if (mode === 'create') {
        try {
          await link(temp, path);
        } catch (error) {
          if (errorCode(error) === 'EEXIST')
            throw new CanvasFault('conflict', conflictMessage, 409);
          throw error;
        }
      } else {
        await rename(temp, path);
      }
      await this.assertPinned(directory, pinned, path, identity);
    } finally {
      await unlink(temp).catch(() => undefined);
    }
  }

  /** Content is written only after the new temp file is proven to sit in the pinned directory. */
  private async fillTemp(
    handle: FileHandle,
    directory: string,
    pinned: BigIntStats,
    temp: string,
    data: string | Uint8Array,
  ): Promise<BigIntStats> {
    try {
      const identity = await handle.stat({ bigint: true });
      await this.assertPinned(directory, pinned, temp, identity);
      await handle.writeFile(data);
      await handle.sync();
      return identity;
    } finally {
      await handle.close();
    }
  }

  private async assertPinned(
    directory: string,
    pinned: BigIntStats,
    file: string,
    identity: BigIntStats,
  ): Promise<void> {
    const [now, real, placed] = await Promise.all([
      lstat(directory, { bigint: true }),
      realpath(directory),
      lstat(file, { bigint: true }),
    ]);
    if (
      now.isSymbolicLink() ||
      !now.isDirectory() ||
      now.ino !== pinned.ino ||
      now.dev !== pinned.dev ||
      real !== directory ||
      placed.ino !== identity.ino ||
      placed.dev !== identity.dev
    )
      throw new CanvasFault('unsafe_path', 'The artwork directory changed during the write.');
  }

  /**
   * Deletes an artwork or draft file. Does nothing if it does not exist.
   *
   * @param id - The artwork id.
   * @param draft - Whether to delete the draft instead of the saved artwork. Defaults to `false`.
   * @throws `CanvasFault` `'invalid_id'` if the id is malformed, or `'unsafe_path'` if the
   * path is a link.
   */
  async remove(id: string, draft = false): Promise<void> {
    const path = await this.target(id, draft, false);
    if (!path) return;
    await unlink(path).catch((error) => {
      if (errorCode(error) !== 'ENOENT') throw error;
    });
  }
}
