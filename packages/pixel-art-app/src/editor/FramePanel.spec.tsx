import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@wintermuted/ui-react';
import { createPixelDocument } from '../domain';
import { downloadBlob } from '../storage/files';
import { LocalPixelLibrary } from '../storage/localLibrary';
import { BrowserArtworkStore } from '../storage/store';
import { MemoryStorage } from '../test/memoryStorage';
import PixelArtApp from './PixelArtApp';

vi.mock('../storage/files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../storage/files')>()),
  downloadBlob: vi.fn(),
}));

const initial = createPixelDocument({ id: 'frames-00001', name: 'Blink', width: 4, height: 2 });
const BLUE = '#1f6feb';

function setup() {
  const store = new BrowserArtworkStore(new LocalPixelLibrary(new MemoryStorage()));
  render(
    <ThemeProvider storageKey="pixel-art-test-theme">
      <PixelArtApp store={store} initialDocument={initial} confirm={() => true} />
    </ThemeProvider>,
  );
  const frames = within(screen.getByRole('region', { name: /^Frames/ }));
  return { store, frames };
}

function strip(frames: ReturnType<typeof within>) {
  return within(frames.getByRole('list', { name: 'Frames' })).getAllByRole('button');
}

function selected(frames: ReturnType<typeof within>): number {
  return strip(frames).findIndex((button) => button.getAttribute('aria-pressed') === 'true') + 1;
}

let cursorX = 0;

// Paints row 0 with the keyboard; the cursor stays put across frame changes.
async function paintAt(x: number) {
  const viewport = screen.getByTestId('pixel-viewport');
  viewport.focus();
  const key = x < cursorX ? '{ArrowLeft}' : '{ArrowRight}';
  for (let step = 0; step < Math.abs(x - cursorX); step++) await userEvent.keyboard(key);
  cursorX = x;
  await userEvent.keyboard(' ');
}

async function saved(store: BrowserArtworkStore) {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByTestId('document-meta')).toHaveTextContent('Saved'));
  const loaded = await store.load(initial.id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.value.document;
}

const painted = (pixels: readonly (string | null)[]) =>
  pixels.flatMap((pixel, index) => (pixel ? [index] : []));

beforeEach(() => {
  vi.mocked(downloadBlob).mockClear();
  cursorX = 0;
});

describe('frame editing', () => {
  test('adds, duplicates, reorders, deletes and undoes frames, then saves them', async () => {
    const { store, frames } = setup();
    expect(frames.queryByRole('button', { name: 'Delete frame' })).toBeNull();
    expect(frames.queryByLabelText('Frame delay (ms)')).toBeNull();
    await paintAt(0);

    await userEvent.click(frames.getByRole('button', { name: 'Add frame' }));
    expect(strip(frames)).toHaveLength(2);
    expect(selected(frames)).toBe(2);
    await paintAt(1);

    await userEvent.click(frames.getByRole('button', { name: 'Duplicate frame' }));
    expect(selected(frames)).toBe(3);
    await paintAt(2);
    await userEvent.click(frames.getByRole('button', { name: 'Move frame earlier' }));
    expect(selected(frames)).toBe(2);
    expect((await saved(store)).frames.map((frame) => painted(frame.pixels))).toStrictEqual([
      [0],
      [1, 2],
      [1],
    ]);

    await userEvent.click(frames.getByRole('button', { name: 'Delete frame' }));
    expect(strip(frames)).toHaveLength(2);
    expect(selected(frames)).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(strip(frames)).toHaveLength(3);
    expect(selected(frames)).toBe(2);

    const delay = frames.getByLabelText('Frame delay (ms)');
    await userEvent.clear(delay);
    await userEvent.type(delay, '250{Enter}');
    await userEvent.selectOptions(frames.getByLabelText('Plays'), '3');
    await userEvent.clear(delay);
    await userEvent.type(delay, '-5{Enter}');
    expect(frames.getByText(/whole number from 0/)).toBeInTheDocument();

    const document = await saved(store);
    expect(document.plays).toBe(3);
    expect(document.frames.map((frame) => frame.delayMs)).toStrictEqual([100, 250, 100]);
    expect(
      document.frames.every((frame) => frame.pixels.filter(Boolean).every((p) => p === BLUE)),
    ).toBe(true);
  });

  test('previews playback, toggles onion skin and exports the animation as a GIF', async () => {
    const { frames } = setup();
    await paintAt(0);
    expect(frames.queryByRole('button', { name: 'Play' })).toBeNull();
    await userEvent.click(frames.getByRole('button', { name: 'Add frame' }));
    await paintAt(3);
    await userEvent.selectOptions(frames.getByLabelText('Plays'), '2');

    const onion = frames.getByRole('button', { name: 'Onion skin' });
    await userEvent.click(onion);
    expect(onion).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(frames.getByRole('button', { name: 'Play' }));
    expect(frames.getByTestId('playback-status')).toHaveTextContent(/Previewing frame \d of 2/);
    // Drawing on the canvas ends the preview.
    fireEvent.pointerDown(screen.getByTestId('pixel-viewport'));
    expect(frames.queryByTestId('playback-status')).toBeNull();
    await userEvent.click(frames.getByRole('button', { name: 'Play' }));
    await userEvent.click(frames.getByRole('button', { name: 'Pause' }));
    expect(frames.queryByTestId('playback-status')).toBeNull();

    const artwork = within(screen.getByRole('region', { name: 'Artwork' }));
    await act(async () => {
      await userEvent.click(artwork.getByRole('button', { name: 'Export GIF' }));
    });
    expect(downloadBlob).toHaveBeenCalledTimes(1);
    const [blob, fileName] = vi.mocked(downloadBlob).mock.calls[0];
    expect(fileName).toBe('blink@4x.gif');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const text = String.fromCharCode(...bytes);
    expect(text.startsWith('GIF89a')).toBe(true);
    // Two graphic control blocks and a loop block that repeats once more after the first play.
    expect(bytes.filter((byte, index) => byte === 0x21 && bytes[index + 1] === 0xf9)).toHaveLength(
      2,
    );
    const loop = text.indexOf('NETSCAPE2.0') + 11;
    expect([bytes[loop + 2], bytes[loop + 3]]).toStrictEqual([1, 0]);
  });
});
