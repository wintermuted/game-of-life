import { createHash, randomBytes } from 'node:crypto';
import { link, lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { MAX_DOCUMENT_JSON_LENGTH, isValidDocumentId } from '../src/domain';

export const ARTWORK_DIRECTORY = 'pixel-art';
export const DRAFT_DIRECTORY = '.drafts';
const SUFFIX = '.pixel.json';
export const MAX_FILE_BYTES = MAX_DOCUMENT_JSON_LENGTH + 4096;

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
  // create-only) into place, so readers never observe a partial file.
  async write(id: string, text: string, mode: 'create' | 'replace', draft = false): Promise<void> {
    if (Buffer.byteLength(text) > MAX_FILE_BYTES)
      throw new CanvasFault('too_large', 'Artwork is too large to save.');
    const path = (await this.target(id, draft, true)) as string;
    const temp = join(dirname(path), `.tmp-${id}-${randomBytes(6).toString('hex')}`);
    const handle = await open(temp, 'wx');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      if (mode === 'create') {
        try {
          await link(temp, path);
        } catch (error) {
          if (errorCode(error) === 'EEXIST')
            throw new CanvasFault(
              'conflict',
              `Artwork ${id} already exists; not overwriting it.`,
              409,
            );
          throw error;
        }
      } else {
        await rename(temp, path);
      }
    } finally {
      await unlink(temp).catch(() => undefined);
    }
  }

  async remove(id: string, draft = false): Promise<void> {
    const path = await this.target(id, draft, false);
    if (!path) return;
    await unlink(path).catch((error) => {
      if (errorCode(error) !== 'ENOENT') throw error;
    });
  }
}
