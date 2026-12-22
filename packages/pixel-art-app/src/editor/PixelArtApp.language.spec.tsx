import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@wintermuted/ui-react';
import { createPixelDocument, serializePixelDocument } from '../domain';
import i18n from '../i18n/config';
import { LocalPixelLibrary } from '../storage/localLibrary';
import { BrowserArtworkStore } from '../storage/store';
import { MemoryStorage } from '../test/memoryStorage';
import PixelArtApp from './PixelArtApp';

const initial = createPixelDocument({ id: 'lang-0000001', name: 'Smoke' });

/** Renders the editor on an empty in-memory library and returns that library's storage. */
function setup(): MemoryStorage {
  const storage = new MemoryStorage();
  const store = new BrowserArtworkStore(new LocalPixelLibrary(storage));
  render(
    <ThemeProvider storageKey="pixel-art-test-theme">
      <PixelArtApp store={store} initialDocument={initial} confirm={() => true} />
    </ThemeProvider>,
  );
  return storage;
}

/** Picks Spanish in the editor's language picker. */
async function pickSpanish(): Promise<void> {
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Change language' }), 'es');
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
  localStorage.clear();
});

describe('Pixel Art Builder messages after a language switch', () => {
  test('a notice on screen switches to the new language', async () => {
    setup();
    const source = createPixelDocument({ id: 'import-00002', name: 'Sprite', width: 5, height: 7 });
    await act(async () => {
      fireEvent.change(screen.getByTestId('import-input'), {
        target: { files: [new File([serializePixelDocument(source)], 'sprite.pixel.json')] },
      });
    });
    expect(
      await screen.findByText('Imported "Sprite" as a new artwork. Save to keep it.'),
    ).toBeInTheDocument();

    await pickSpanish();

    expect(
      await screen.findByText('Se importó «Sprite» como obra nueva. Guarda para conservarla.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Imported "Sprite"/)).not.toBeInTheDocument();
  });

  test('an error on screen and the reason inside it switch to the new language', async () => {
    const storage = setup();
    const canvas = screen.getByTestId('pixel-canvas');
    fireEvent.pointerDown(canvas, { clientX: 18, clientY: 18, button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    storage.failWrites = true;
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('storage-error')).toHaveTextContent(
      'Save failed; your edits are still open. Browser storage is full. Export the JSON or free ' +
        'space, then retry.',
    );

    await pickSpanish();

    expect(screen.getByTestId('storage-error')).toHaveTextContent(
      'No se pudo guardar; tus ediciones siguen abiertas. El almacenamiento del navegador está ' +
        'lleno. Exporta el JSON o libera espacio y vuelve a intentarlo.',
    );
  });
});
