import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@wintermuted/ui-react';
import { createPixelDocument } from '../domain';
import { downloadBlob } from '../storage/files';
import { LocalPixelLibrary } from '../storage/localLibrary';
import { BrowserArtworkStore } from '../storage/store';
import { MemoryStorage } from '../test/memoryStorage';
import GifExportPanel from './GifExportPanel';

vi.mock('../storage/files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../storage/files')>()),
  downloadBlob: vi.fn(),
}));

function artwork(id: string, name: string, size: number, color: (index: number) => string | null) {
  const blank = createPixelDocument({ id, name, width: size, height: size });
  const pixels = blank.frames[0].pixels.map((_, index) => color(index));
  return { ...blank, frames: [{ ...blank.frames[0], pixels }] };
}

async function setup() {
  const store = new BrowserArtworkStore(new LocalPixelLibrary(new MemoryStorage()));
  const documents = [
    artwork('walk-frame-1', 'Walk 1', 2, (index) => (index === 0 ? '#ff0000' : null)),
    artwork('walk-frame-2', 'Walk 2', 2, (index) => (index === 3 ? '#00ff00' : null)),
    artwork('big-artwork', 'Big', 3, () => '#0000ff'),
    artwork(
      'rainbow-a1',
      'Rainbow A',
      16,
      (index) => `#00${(index % 200).toString(16).padStart(2, '0')}00`,
    ),
    artwork(
      'rainbow-b1',
      'Rainbow B',
      16,
      (index) => `#0000${(index % 200).toString(16).padStart(2, '0')}`,
    ),
  ];
  for (const document of documents) await store.save(document, { expectedRevision: null });
  const listing = await store.list();
  if (!listing.ok) throw new Error(listing.error);
  render(
    <ThemeProvider storageKey="pixel-art-test-theme">
      <GifExportPanel store={store} entries={listing.value.entries} />
    </ThemeProvider>,
  );
  return within(screen.getByRole('region', { name: 'Combine GIF' }));
}

async function addFrame(panel: ReturnType<typeof within>, name: string) {
  const select = panel.getByLabelText('Artwork');
  const option = within(select).getByRole('option', { name: new RegExp(`^${name} `) });
  await userEvent.selectOptions(select, option);
  await userEvent.click(panel.getByRole('button', { name: 'Add to GIF' }));
}

beforeEach(() => {
  vi.mocked(downloadBlob).mockClear();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

describe('GIF export panel', () => {
  test('builds an ordered same-size sequence and downloads it as a GIF', async () => {
    const panel = await setup();
    const exportButton = panel.getByRole('button', { name: 'Export combined GIF' });
    expect(exportButton).toBeDisabled();

    await addFrame(panel, 'Walk 1');
    const options = within(panel.getByLabelText('Artwork')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toStrictEqual([
      'Walk 1 (2×2)',
      'Walk 2 (2×2)',
    ]);
    await addFrame(panel, 'Walk 2');
    await userEvent.click(panel.getByRole('button', { name: 'Move frame 2 up' }));
    const frames = within(panel.getByRole('list', { name: 'GIF frames' })).getAllByRole('listitem');
    expect(frames.map((frame) => frame.textContent)).toStrictEqual(['1. Walk 2', '2. Walk 1']);

    await waitFor(() => expect(panel.getByAltText('Animated GIF preview')).toBeInTheDocument());
    await userEvent.clear(panel.getByLabelText('GIF name'));
    await userEvent.type(panel.getByLabelText('GIF name'), 'Walk Cycle');
    await userEvent.selectOptions(panel.getByLabelText('GIF scale'), '2');
    await userEvent.click(panel.getByRole('button', { name: 'Export combined GIF' }));

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1));
    const [blob, fileName] = vi.mocked(downloadBlob).mock.calls[0];
    expect(fileName).toBe('walk-cycle@2x.gif');
    expect(blob.type).toBe('image/gif');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a');
    expect([bytes[6] | (bytes[7] << 8), bytes[8] | (bytes[9] << 8)]).toStrictEqual([4, 4]);

    await userEvent.click(panel.getByRole('button', { name: 'Clear frames' }));
    expect(panel.queryByRole('list', { name: 'GIF frames' })).toBeNull();
    expect(panel.getByRole('button', { name: 'Export combined GIF' })).toBeDisabled();
  });

  test('reports the colour limit and blocks export', async () => {
    const panel = await setup();
    await addFrame(panel, 'Rainbow A');
    await addFrame(panel, 'Rainbow B');
    expect(await panel.findByTestId('gif-error')).toHaveTextContent('at most 255 colors');
    expect(panel.getByRole('button', { name: 'Export combined GIF' })).toBeDisabled();
    await userEvent.click(panel.getByRole('button', { name: 'Remove frame 2' }));
    await waitFor(() => expect(panel.queryByTestId('gif-error')).toBeNull());
    expect(panel.getByRole('button', { name: 'Export combined GIF' })).toBeEnabled();
  });
});
