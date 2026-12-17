import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@wintermuted/ui-react';
import { createPixelDocument } from '../domain';
import { LocalPixelLibrary } from '../storage/localLibrary';
import { BrowserArtworkStore, StoreEvent } from '../storage/store';
import { MemoryStorage } from '../test/memoryStorage';
import PixelArtApp from './PixelArtApp';

const ZOOM = 16;
const initial = createPixelDocument({ id: 'shared-000001', name: 'Shared' });
const at = (x: number, y: number) => ({ clientX: x * ZOOM + 2, clientY: y * ZOOM + 2 });

// A browser store that also speaks the shared-store protocol the canvas server uses.
class SharedStore extends BrowserArtworkStore {
  listener: ((event: StoreEvent) => void) | null = null;
  acks: { requestId: string; dirty: boolean; documentId: string }[] = [];

  subscribe(listener: (event: StoreEvent) => void): () => void {
    this.listener = listener;
    return () => (this.listener = null);
  }

  reportState(): void {}

  async acknowledgePause(requestId: string, state: { documentId: string; dirty: boolean }) {
    this.acks.push({ requestId, ...state });
  }

  emit(event: StoreEvent): void {
    act(() => this.listener?.(event));
  }
}

async function setup() {
  const store = new SharedStore(new LocalPixelLibrary(new MemoryStorage()));
  const saved = await store.save(initial, { expectedRevision: null });
  if (!saved.ok) throw new Error(saved.error);
  render(
    <ThemeProvider storageKey="pixel-art-test-theme">
      <PixelArtApp
        store={store}
        initialDocument={initial}
        initialRevision={saved.value.revision}
        confirm={() => true}
      />
    </ThemeProvider>,
  );
  await waitFor(() => expect(store.listener).not.toBeNull());
  return { store, revision: saved.value.revision };
}

const meta = () => screen.getByTestId('document-meta');

describe('Pixel Art Builder with a shared store', () => {
  test('a pause during a stroke reports in-flight edits and blocks new ones until resume', async () => {
    const { store } = await setup();
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(0, 0), button: 0, pointerId: 1 });
    store.emit({ type: 'pause', requestId: 'r1', id: initial.id });
    expect(store.acks).toStrictEqual([{ requestId: 'r1', dirty: true, documentId: initial.id }]);
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    store.emit({ type: 'resume', requestId: 'r1' });
    await act(async () => undefined);
    await userUndo();

    store.emit({ type: 'pause', requestId: 'r2', id: initial.id });
    expect(store.acks[1]).toStrictEqual({ requestId: 'r2', dirty: false, documentId: initial.id });
    fireEvent.pointerDown(canvas, { ...at(1, 1), button: 0, pointerId: 2 });
    fireEvent.pointerUp(canvas, { pointerId: 2 });
    expect(meta()).toHaveTextContent('Saved');

    store.emit({ type: 'resume', requestId: 'r2' });
    await waitFor(() => {
      fireEvent.pointerDown(canvas, { ...at(1, 1), button: 0, pointerId: 3 });
      fireEvent.pointerUp(canvas, { pointerId: 3 });
      expect(meta()).toHaveTextContent('Unsaved changes');
    });
  });

  test('a clean editor reloads external changes; a dirty one keeps its edits and offers a copy', async () => {
    const { store, revision } = await setup();
    const external = await store.save(
      {
        ...initial,
        name: 'Agent edit',
        frames: [
          {
            ...initial.frames[0],
            pixels: initial.frames[0].pixels.map((_, i) => (i === 0 ? '#ff0000' : null)),
          },
        ],
      },
      { expectedRevision: revision },
    );
    if (!external.ok) throw new Error(external.error);
    store.emit({
      type: 'asset-changed',
      id: initial.id,
      revision: external.value.revision,
      origin: 'agent',
    });
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Agent edit'));
    expect(meta()).toHaveTextContent('Saved');

    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { ...at(2, 2), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    store.emit({
      type: 'asset-changed',
      id: initial.id,
      revision: 'f'.repeat(32),
      origin: 'agent',
    });
    expect(screen.getByTestId('storage-error')).toHaveTextContent('changed elsewhere');
    expect(screen.getByRole('button', { name: 'Save as copy' })).toBeInTheDocument();
    expect(meta()).toHaveTextContent('Unsaved changes');
  });

  test('a panel without the writable lease says so', async () => {
    const { store } = await setup();
    store.emit({ type: 'ownership', writable: false });
    expect(screen.getByTestId('read-only')).toHaveTextContent('Another canvas panel is editing');
    store.emit({ type: 'ownership', writable: true });
    expect(screen.queryByTestId('read-only')).toBeNull();
  });
});

async function userUndo(): Promise<void> {
  await waitFor(() => expect(meta()).toHaveTextContent('Unsaved changes'));
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(meta()).toHaveTextContent('Saved'));
}
