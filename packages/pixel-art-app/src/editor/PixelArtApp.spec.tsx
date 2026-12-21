import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@wintermuted/ui-react';
import { PixelDocument, createPixelDocument, serializePixelDocument } from '../domain';
import { LocalPixelLibrary } from '../storage/localLibrary';
import { BrowserArtworkStore } from '../storage/store';
import { MemoryStorage } from '../test/memoryStorage';
import PixelArtApp from './PixelArtApp';
import { VIEW_STORAGE_KEY } from './view';

const ZOOM = 16; // default zoom for a 32x32 document
const initial = createPixelDocument({ id: 'smoke-000001', name: 'Smoke' });

function setup(document: PixelDocument = initial) {
  const storage = new MemoryStorage();
  const store = new BrowserArtworkStore(new LocalPixelLibrary(storage));
  const confirm = vi.fn(() => true);
  render(
    <ThemeProvider storageKey="pixel-art-test-theme">
      <PixelArtApp store={store} initialDocument={document} confirm={confirm} />
    </ThemeProvider>,
  );
  return { storage, store, confirm };
}

async function savedPixels(store: BrowserArtworkStore, id = initial.id) {
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByTestId('document-meta')).toHaveTextContent('Saved'));
  const loaded = await store.load(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.value.document.frames[0].pixels;
}

const at = (x: number, y: number) => ({ clientX: x * ZOOM + 2, clientY: y * ZOOM + 2 });

describe('Pixel Art Builder', () => {
  test('edits a whole sheet and saves new animations without painting during cell selection', async () => {
    const sheet: PixelDocument = {
      ...initial,
      sheet: {
        grid: { width: 16, height: 16, marginX: 0, marginY: 0, gapX: 0, gapY: 0 },
        animations: [{ name: 'Idle', first: 1, last: 2, delayMs: 100, plays: 0 }],
      },
    };
    const { store } = setup(sheet);
    const user = userEvent.setup();
    const canvas = screen.getByTestId('pixel-canvas');
    const viewport = screen.getByRole('application', { name: /spritesheet canvas/i });
    const location = (x: number, y: number) => ({ clientX: x * 8 + 2, clientY: y * 8 + 2 });
    fireEvent.pointerDown(canvas, { ...location(1, 17), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    await user.click(screen.getByRole('button', { name: 'Add animation' }));
    await user.type(screen.getByLabelText('Animation name'), 'Walk');
    fireEvent.pointerDown(canvas, { ...location(7, 23), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...location(7, 23), pointerId: 1 });
    fireEvent.pointerDown(canvas, { ...location(19, 23), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...location(19, 23), pointerId: 1 });
    expect(viewport).toHaveAccessibleName(/space selects a cell/i);
    expect(screen.getByLabelText('First cell')).toHaveValue(3);
    expect(screen.getByLabelText('Last cell')).toHaveValue(4);
    await user.click(screen.getByRole('button', { name: 'Save animation' }));
    expect(screen.getByLabelText('Animation')).toHaveDisplayValue('Walk');
    expect(screen.getByRole('img', { name: 'Walk preview' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
    expect(canvas).toHaveAttribute('width', '256');

    const pixels = await savedPixels(store, sheet.id);
    expect(pixels[17 * 32 + 1]).toBe('#1f6feb');
    expect(pixels[23 * 32 + 7]).toBeNull();
    const stored = await store.load(sheet.id);
    expect(stored.ok && stored.value.document.sheet?.animations).toStrictEqual([
      sheet.sheet?.animations[0],
      { name: 'Walk', first: 3, last: 4, delayMs: 100, plays: 0 },
    ]);
  });

  test('dragging moves the animation range live, clamps it at the edge, and restores it on cancel', async () => {
    setup({
      ...initial,
      sheet: {
        grid: { width: 16, height: 16, marginX: 0, marginY: 0, gapX: 0, gapY: 0 },
        animations: [{ name: 'Walk', first: 1, last: 2, delayMs: 100, plays: 0 }],
      },
    });
    const canvas = screen.getByTestId('pixel-canvas');
    const point = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0 });
    const cell1 = point(24, 24);
    const cell2 = point(152, 24);
    const cell4 = point(152, 152);
    await userEvent.click(screen.getByRole('button', { name: 'Edit animation' }));
    const first = screen.getByLabelText('First cell');
    const last = screen.getByLabelText('Last cell');
    fireEvent.pointerDown(canvas, cell1);
    fireEvent.pointerMove(canvas, cell4);
    expect(first).toHaveValue(3);
    expect(last).toHaveValue(4);
    fireEvent.pointerCancel(canvas, cell4);
    expect(first).toHaveValue(1);
    expect(last).toHaveValue(2);

    fireEvent.pointerDown(canvas, cell1);
    fireEvent.pointerUp(canvas, cell4);
    expect(first).toHaveValue(3);
    expect(last).toHaveValue(4);
    fireEvent.pointerDown(canvas, cell2);
    fireEvent.pointerMove(canvas, cell1);
    fireEvent.pointerUp(canvas, cell1);
    expect(first).toHaveValue(1);
    expect(last).toHaveValue(2);
    await userEvent.click(screen.getByRole('button', { name: 'Save animation' }));
    expect(screen.getByText(/Cells 1–2/)).toBeVisible();
  });

  test('credits each bundled animation and sample and returns to the unsaved editor', async () => {
    const { confirm } = setup();
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(0, 0), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    const trigger = screen.getByRole('button', { name: 'Asset credits' });
    await userEvent.click(trigger);

    expect(screen.getByRole('heading', { name: 'Asset credits' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();

    const credits = [
      ['Knight idle', 'callmenath'],
      ['Knight walk', 'callmenath'],
      ['Knight attack', 'callmenath'],
      ['Slime idle', 'callmenath'],
      ['Slime hop', 'callmenath'],
      ['Elliot walk', 'software_atelier'],
      ['Cryptkin knight (hurt)', 'callmenath'],
      ['Cryptkin slime (hop)', 'callmenath'],
      ['Cryptkin slime (idle, with spacing)', 'callmenath'],
      ['Four-direction RPG walk', 'arikel'],
      ['Eight-direction RPG character', 'Ronen Ness (TheNess)'],
    ];
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toStrictEqual(
      credits.map(([name]) => name),
    );
    for (const [index, credit] of screen.getAllByRole('definition').entries()) {
      expect(credit).toHaveTextContent(credits[index][1]);
      expect(within(credit).getByRole('link', { name: 'CC0 1.0 (public domain)' })).toHaveAttribute(
        'href',
        'https://creativecommons.org/publicdomain/zero/1.0/',
      );
    }

    await userEvent.click(screen.getByRole('button', { name: 'Back to editor' }));
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(confirm).not.toHaveBeenCalled();
  });

  test('view options hide the grid and backdrop without changing the artwork', async () => {
    localStorage.removeItem(VIEW_STORAGE_KEY);
    const { store } = setup();
    const view = within(screen.getByRole('group', { name: 'View' }));
    await userEvent.click(view.getByRole('button', { name: 'Hide' }));
    await userEvent.click(view.getByRole('button', { name: 'Color' }));
    expect(view.getByTestId('background-color')).toHaveTextContent('#ffffff');
    expect(JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}')).toStrictEqual({
      background: 'color',
      backgroundColor: '#ffffff',
      gridLines: false,
    });

    // Hit-testing still lands on the same pixel without the grid gap.
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(3, 2), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    const pixels = await savedPixels(store);
    expect(pixels.flatMap((pixel, index) => (pixel ? [index] : []))).toStrictEqual([2 * 32 + 3]);

    await userEvent.click(view.getByRole('button', { name: 'None' }));
    expect(view.queryByTestId('background-color')).toBeNull();
    localStorage.removeItem(VIEW_STORAGE_KEY);
  });
  test('a fast pointer drag paints a continuous line and undoes as one stroke', async () => {
    const { store } = setup();
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(0, 0), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas, { ...at(6, 3), pointerId: 1 });
    // Captured pointer leaving the canvas keeps painting up to the edge.
    fireEvent.pointerMove(canvas, { clientX: -40, clientY: 3 * ZOOM + 2, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    const pixels = await savedPixels(store);
    const painted = pixels.flatMap((pixel, index) => (pixel ? [index] : []));
    expect(painted).toContain(0);
    expect(painted).toContain(3 * 32 + 6);
    // Every column of the off-canvas segment back to x=0 on row 3 is filled.
    for (let x = 0; x <= 6; x++) expect(painted).toContain(3 * 32 + x);
    expect(painted.length).toBeGreaterThanOrEqual(12);
    expect(new Set(pixels.filter(Boolean))).toStrictEqual(new Set(['#1f6feb']));

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect((await savedPixels(store)).every((pixel) => pixel === null)).toBe(true);
  });

  test('keyboard moves the cursor, paints, erases, zooms and undoes', async () => {
    const { store } = setup();
    const viewport = screen.getByTestId('pixel-viewport');
    viewport.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowDown} ');
    expect(screen.getByTestId('cursor-position')).toHaveTextContent('x 2, y 1');
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift} ');
    expect(screen.getByTestId('cursor-position')).toHaveTextContent('x 10, y 1');
    let pixels = await savedPixels(store);
    expect(pixels[32 + 2]).toBe('#1f6feb');
    expect(pixels[32 + 10]).toBe('#1f6feb');

    viewport.focus();
    await userEvent.keyboard('e ');
    pixels = await savedPixels(store);
    expect(pixels[32 + 10]).toBeNull();

    viewport.focus();
    await userEvent.keyboard('{Control>}z{/Control}');
    pixels = await savedPixels(store);
    expect(pixels[32 + 10]).toBe('#1f6feb');

    viewport.focus();
    await userEvent.keyboard('-');
    expect(screen.getByTestId('pixel-canvas')).toHaveAttribute('width', String(32 * (ZOOM - 1)));
  });

  test('storage failures stay visible, keep edits, and recover on retry', async () => {
    const { storage, store } = setup();
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    storage.failWrites = true;
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('storage-error')).toHaveTextContent(/storage is full/);
    expect(screen.getByTestId('document-meta')).toHaveTextContent('Unsaved');

    storage.failWrites = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    await waitFor(() => expect(screen.queryByTestId('storage-error')).not.toBeInTheDocument());
    const loaded = await store.load(initial.id);
    expect(loaded.ok && loaded.value.document.frames[0].pixels[33]).toBe('#1f6feb');
  });

  test('a recovered stale draft cannot overwrite newer work and can be saved as a copy', async () => {
    const storage = new MemoryStorage();
    const store = new BrowserArtworkStore(new LocalPixelLibrary(storage));
    const savedA = await store.save(initial, { expectedRevision: null });
    if (!savedA.ok) throw new Error(savedA.error);
    const draft = {
      ...initial,
      frames: [
        {
          ...initial.frames[0],
          pixels: initial.frames[0].pixels.map((_, i) => (i === 0 ? '#aa00ff' : null)),
        },
      ],
    };
    await store.saveDraft(draft, savedA.value.revision);
    const newerB = {
      ...initial,
      frames: [
        {
          ...initial.frames[0],
          pixels: initial.frames[0].pixels.map((_, i) => (i === 1 ? '#bbbbbb' : null)),
        },
      ],
    };
    const savedB = await store.save(newerB, { expectedRevision: savedA.value.revision });
    if (!savedB.ok) throw new Error(savedB.error);
    await store.saveDraft(draft, savedA.value.revision);

    render(
      <ThemeProvider storageKey="pixel-art-test-theme">
        <PixelArtApp store={store} initialDocument={initial} confirm={() => true} />
      </ThemeProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Recover draft Smoke' }));
    // Recovering is async; wait until its revision is in place so Save is checked against it.
    expect(await screen.findByText(/Recovered unsaved draft/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('storage-error')).toHaveTextContent(/changed since/);
    expect((await store.load(initial.id)).ok && (await store.load(initial.id))).toMatchObject({
      value: savedB.value,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Save as copy' }));
    await waitFor(() => expect(screen.getByTestId('document-meta')).toHaveTextContent('Saved'));
    const listing = await store.list();
    expect(listing.ok && listing.value.entries.map((entry) => entry.name).sort()).toStrictEqual([
      'Smoke',
      'Smoke (copy)',
    ]);
  });

  test('imports JSON as a new artwork ID and rejects invalid files visibly', async () => {
    setup();
    const input = screen.getByTestId('import-input') as HTMLInputElement;
    const source = createPixelDocument({
      id: 'import-00001',
      name: 'Imported',
      width: 5,
      height: 7,
    });
    await act(async () => {
      fireEvent.change(input, {
        target: { files: [new File([serializePixelDocument(source)], 'a.pixel.json')] },
      });
    });
    await waitFor(() => expect(screen.getByTestId('document-meta')).toHaveTextContent('5 × 7 px'));
    expect(screen.getByLabelText('Name')).toHaveValue('Imported');

    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(['{"format":1}'], 'bad.json')] } });
    });
    expect(await screen.findByTestId('storage-error')).toHaveTextContent(/Import failed/);
    expect(screen.getByTestId('document-meta')).toHaveTextContent('5 × 7 px');
  });

  test('creates documents with independently chosen dimensions', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'New' }));
    const width = screen.getByLabelText('Width (pixels)');
    const height = screen.getByLabelText('Height (pixels)');
    await userEvent.clear(width);
    await userEvent.type(width, '129');
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
    await userEvent.clear(width);
    await userEvent.type(width, '128');
    await userEvent.clear(height);
    await userEvent.type(height, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByTestId('document-meta')).toHaveTextContent('128 × 3 px');
  });

  test('gallery opens an example as an unsaved copy that never overwrites the example', async () => {
    const { store } = setup();
    await userEvent.click(screen.getByRole('tab', { name: 'Examples' }));
    const examples = within(screen.getByRole('list', { name: 'Example artwork' }));
    expect(examples.getAllByRole('button')).toHaveLength(14);

    await userEvent.click(screen.getByRole('button', { name: 'Open example Space invader' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Space invader');
    expect(screen.getByTestId('document-meta')).toHaveTextContent('11 × 8 px');
    expect(screen.getByTestId('document-meta')).not.toHaveTextContent('Saved');

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByTestId('document-meta')).toHaveTextContent('Saved'));
    const listed = await store.list();
    if (!listed.ok) throw new Error(listed.error);
    const ids = listed.value.entries.map((entry) => entry.id);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe('example-invader');
    expect(ids[0]).not.toBe(initial.id);
  });
  test('confirmations appear as a toast that dismisses itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      await user.click(screen.getByRole('tab', { name: 'Examples' }));
      await user.click(screen.getByRole('button', { name: 'Open example Glider' }));
      const toast = screen.getByText(/Opened the "Glider" example/).closest('.wm-toast');
      expect(toast).toBeVisible();
      act(() => vi.advanceTimersByTime(6000));
      expect(toast).not.toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });
});
