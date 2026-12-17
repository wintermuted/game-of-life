import { createHash, randomBytes } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { link, lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { MAX_DOCUMENT_JSON_LENGTH, isValidDocumentId } from '../src/domain';

export const ARTWORK_DIRECTORY = 'pixel-art';
export const DRAFT_DIRECTORY = '.drafts';
const SUFFIX = '.pixel.json';
export const MAX_FILE_BYTES = MAX_DOCUMENT_JSON_LENGTH + 4096;
export const MAX_EXPORT_BYTES = 32 * 1024 * 1024;
const EXPORT_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}@[1248]x\.gif$/;

export class CanvasFault extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'CanvasFault';
    this.code = code;
    this.status = status;
  }
}

export function contentRevision(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 32);
}

function isInside(base: string, candidate: string): boolean {
  const inside = relative(base, candidate);
  return inside === '' || (!inside.startsWith('..') && !isAbsolute(inside));
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

// Every path is re-derived from validated ids and re-checked against the real
// worktree path on each operation, so swapping a directory for a symlink or
// junction between calls cannot redirect reads or writes outside the worktree.
export class ArtworkFiles {
  readonly root: string;
  readonly directory: string;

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
        throw new CanvasFault('too_large', `Artwork ${id} exceeds ${MAX_FILE_BYTES} bytes.`);
      return await handle.readFile('utf8');
    } finally {
      await handle.close();
    }
  }

  // Writes go to a flushed sibling temp file that is then renamed (or hard-linked for
  // create-only) into place, so readers never observe a partial file. Node has no
  // openat/O_NOFOLLOW for directories, so the containing directory's identity is pinned
  // and re-verified around every step: if it is swapped for a link or junction, the temp
  // file is removed before any content is written and the write fails.
  async write(id: string, text: string, mode: 'create' | 'replace', draft = false): Promise<void> {
    if (Buffer.byteLength(text) > MAX_FILE_BYTES)
      throw new CanvasFault('too_large', 'Artwork is too large to save.');
    const path = (await this.target(id, draft, true)) as string;
    await this.commit(path, id, text, mode, `Artwork ${id} already exists; not overwriting it.`);
  }

  // Exports (GIFs) sit beside artwork but never use the .pixel.json suffix, so they are
  // invisible to listing and can never be mistaken for an artwork document.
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
    conflictMessage: string,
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

  // Content is written only after the new temp file is proven to sit in the pinned directory.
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

  async remove(id: string, draft = false): Promise<void> {
    const path = await this.target(id, draft, false);
    if (!path) return;
    await unlink(path).catch((error) => {
      if (errorCode(error) !== 'ENOENT') throw error;
    });
  }
}
