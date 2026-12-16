// @vitest-environment node
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArtworkFiles, CanvasFault, MAX_FILE_BYTES } from './files';

// Lets a test swap the artwork directory at the moment a temp file is about to be opened.
const hooks = vi.hoisted(() => ({ beforeTempOpen: null as null | (() => Promise<void>) }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    open: async (...args: Parameters<typeof actual.open>) => {
      const hook = hooks.beforeTempOpen;
      if (hook && String(args[0]).includes('.tmp-')) {
        hooks.beforeTempOpen = null;
        await hook();
      }
      return actual.open(...args);
    },
  };
});

const ID = 'artwork-aaaa0001';
let root: string;
let outside: string;

async function fault(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(CanvasFault);
    return (error as CanvasFault).code;
  }
  throw new Error('expected a CanvasFault');
}

// Junctions need no privileges on Windows; elsewhere a directory symlink is equivalent.
async function linkDirectory(target: string, path: string): Promise<void> {
  await symlink(target, path, process.platform === 'win32' ? 'junction' : 'dir');
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'pixel-files-'));
  outside = await mkdtemp(join(tmpdir(), 'pixel-outside-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

describe('ArtworkFiles', () => {
  test('writes atomically, refuses to overwrite on create, and leaves no temp files', async () => {
    const files = new ArtworkFiles(root);
    await files.write(ID, 'one', 'create');
    expect(await fault(files.write(ID, 'two', 'create'))).toBe('conflict');
    expect(await files.read(ID)).toBe('one');
    await files.write(ID, 'three', 'replace');
    expect(await files.read(ID)).toBe('three');
    expect(await readdir(join(root, 'pixel-art'))).toStrictEqual([`${ID}.pixel.json`]);
  });

  test('rejects malformed ids that could escape the directory', async () => {
    const files = new ArtworkFiles(root);
    for (const id of ['../escape-1234', 'ABCDEFGHIJ', 'a/b-12345678', 'short', '..\\x-12345678'])
      expect(await fault(files.read(id))).toBe('invalid_id');
  });

  test('refuses an artwork directory redirected outside the worktree', async () => {
    await writeFile(join(outside, `${ID}.pixel.json`), 'secret');
    await linkDirectory(outside, join(root, 'pixel-art'));
    const files = new ArtworkFiles(root);
    expect(await fault(files.read(ID))).toBe('unsafe_path');
    expect(await fault(files.write(ID, 'x', 'replace'))).toBe('unsafe_path');
    expect(await fault(files.listIds(false))).toBe('unsafe_path');
  });

  test('refuses a redirected draft directory', async () => {
    await mkdir(join(root, 'pixel-art'));
    await linkDirectory(outside, join(root, 'pixel-art', '.drafts'));
    const files = new ArtworkFiles(root);
    expect(await fault(files.write(ID, 'x', 'replace', true))).toBe('unsafe_path');
    expect(await readdir(outside)).toStrictEqual([]);
  });

  test('a directory swapped for a link mid-write writes nothing outside the worktree', async () => {
    const files = new ArtworkFiles(root);
    await files.write(ID, 'one', 'create');
    hooks.beforeTempOpen = async () => {
      await rename(join(root, 'pixel-art'), join(root, 'moved'));
      await linkDirectory(outside, join(root, 'pixel-art'));
    };
    expect(await fault(files.write(ID, 'two', 'replace'))).toBe('unsafe_path');
    expect(await readdir(outside)).toStrictEqual([]);
    expect(await readFile(join(root, 'moved', `${ID}.pixel.json`), 'utf8')).toBe('one');
  });

  test('refuses a linked artwork file', async (context) => {
    await mkdir(join(root, 'pixel-art'));
    const target = join(outside, 'target.json');
    await writeFile(target, 'secret');
    try {
      await symlink(target, join(root, 'pixel-art', `${ID}.pixel.json`), 'file');
    } catch {
      context.skip(); // File symlinks need Developer Mode or admin rights on Windows.
    }
    const files = new ArtworkFiles(root);
    expect(await fault(files.read(ID))).toBe('unsafe_path');
    expect(await fault(files.write(ID, 'x', 'replace'))).toBe('unsafe_path');
  });

  test('bounds file sizes on read and write', async () => {
    const files = new ArtworkFiles(root);
    const huge = 'x'.repeat(MAX_FILE_BYTES + 1);
    expect(await fault(files.write(ID, huge, 'create'))).toBe('too_large');
    await mkdir(join(root, 'pixel-art'));
    await writeFile(join(root, 'pixel-art', `${ID}.pixel.json`), huge);
    expect(await fault(files.read(ID))).toBe('too_large');
  });
});
