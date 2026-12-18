import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { decodeSpritesheet } from '../storage/spritesheetPng';
import SpritesheetImport from './SpritesheetImport';

vi.mock('../storage/spritesheetPng', () => ({ decodeSpritesheet: vi.fn() }));

describe('PNG spritesheet import form', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('picks an ordered loop directly from the scaled full sheet', async () => {
    const data = new Uint8ClampedArray(64 * 32 * 4);
    for (let i = 0; i < 4; i++) data.set([i + 1, 0, 0, 255], (64 * 16 + 16 * i) * 4);
    vi.mocked(decodeSpritesheet).mockResolvedValue({
      width: 64,
      height: 32,
      data,
      colorSpace: 'srgb',
    });
    const onImport = vi.fn(() => true);
    const user = userEvent.setup();
    render(<SpritesheetImport onImport={onImport} onClose={() => undefined} />);
    await user.upload(
      screen.getByLabelText('PNG spritesheet'),
      new File(['test'], 'Walk.png', { type: 'image/png' }),
    );
    const sheet = await screen.findByRole('img', { name: 'Full spritesheet' });
    vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 128, 64));
    // Choose the second row in reverse by clicking its two ends.
    fireEvent.click(sheet, { clientX: 115, clientY: 62 });
    expect(screen.getByText('Cell 8 selected. Select the other end of the range.')).toBeVisible();
    fireEvent.click(sheet, { clientX: 20, clientY: 62 });
    expect(screen.getByLabelText('First cell')).toHaveValue(5);
    expect(screen.getByLabelText('Last cell')).toHaveValue(8);
    expect(screen.getByText('4 frames selected')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Import frames' }));
    expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        frames: ['#010000', '#020000', '#030000', '#040000'].map((color) =>
          expect.objectContaining({ pixels: [color, ...Array(255).fill(null)] }),
        ),
      }),
    );
  });

  test('loads the spaced sample with its preset and switches back to local-file defaults', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
    vi.mocked(decodeSpritesheet).mockResolvedValue({
      width: 76,
      height: 22,
      data: new Uint8ClampedArray(76 * 22 * 4),
      colorSpace: 'srgb',
    });

    const user = userEvent.setup();
    render(<SpritesheetImport onImport={() => true} onClose={() => undefined} />);

    await user.selectOptions(
      screen.getByLabelText('Or try a sample'),
      'cryptkin-slime-idle-spaced',
    );

    expect(await screen.findByText('4 frames selected')).toBeInTheDocument();
    expect(screen.getByLabelText('Left and right margin (px)')).toHaveValue(3);
    expect(screen.getByLabelText('Horizontal spacing (px)')).toHaveValue(2);
    expect(screen.getByRole('link', { name: 'CC0 1.0 (public domain)' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Import frames' })).toBeEnabled();

    await user.upload(
      screen.getByLabelText('PNG spritesheet'),
      new File(['test'], 'My sheet.png', { type: 'image/png' }),
    );
    expect(await screen.findByText('1 frame selected')).toBeInTheDocument();
    expect(screen.getByLabelText('Left and right margin (px)')).toHaveValue(0);
    expect(screen.queryByRole('link', { name: 'CC0 1.0 (public domain)' })).not.toBeInTheDocument();
  });

  test('keeps the original pixels and requires confirmation for alpha outside the selected cells', async () => {
    const data = new Uint8ClampedArray(33 * 16 * 4);
    data.set([1, 2, 3, 255], 4 * 16);
    data.set([0, 255, 0, 128], 4 * 32);
    vi.mocked(decodeSpritesheet).mockResolvedValue({
      width: 33,
      height: 16,
      data,
      colorSpace: 'srgb',
    });
    const onImport = vi.fn(() => true);
    const user = userEvent.setup();
    render(<SpritesheetImport onImport={onImport} onClose={() => undefined} />);
    await user.upload(
      screen.getByLabelText('PNG spritesheet'),
      new File(['test'], 'Complete\u0001\u007fSheet.png', { type: 'image/png' }),
    );
    const edit = await screen.findByRole('button', { name: 'Edit sheet' });
    expect(edit).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Import frames' })).toBeEnabled();
    await user.click(screen.getByRole('checkbox', { name: /convert partially transparent/i }));
    await user.click(edit);
    expect(onImport).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Complete Sheet',
        width: 33,
        height: 16,
        frames: [
          {
            delayMs: 100,
            pixels: [
              ...Array(16).fill(null),
              '#010203',
              ...Array(15).fill(null),
              '#00ff00',
              ...Array(495).fill(null),
            ],
          },
        ],
        sheet: {
          grid: { width: 16, height: 16, marginX: 0, marginY: 0, gapX: 0, gapY: 0 },
          animations: [{ name: 'Animation 1', first: 1, last: 1, delayMs: 100, plays: 0 }],
        },
      }),
    );
  });

  test('requires confirmation again when the selected cells change and keeps a declined import open', async () => {
    const data = new Uint8ClampedArray(32 * 16 * 4);
    data.set([255, 0, 0, 128], 0);
    vi.mocked(decodeSpritesheet).mockResolvedValue({
      width: 32,
      height: 16,
      data,
      colorSpace: 'srgb',
    });
    const onImport = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<SpritesheetImport onImport={onImport} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('PNG spritesheet'), {
      target: { files: [new File(['test'], 'My sheet.png', { type: 'image/png' })] },
    });
    const confirmAlpha = await screen.findByRole('checkbox', {
      name: /convert partially transparent/i,
    });
    const submit = screen.getByRole('button', { name: 'Import frames' });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Last cell'), { target: { value: '2' } });
    await user.click(confirmAlpha);
    const sheet = screen.getByRole('img', { name: 'Full spritesheet' });
    vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 32, 16));
    fireEvent.click(sheet, { clientX: 8, clientY: 8 });
    expect(confirmAlpha).not.toBeChecked();
    expect(screen.getByText('Cell 1 selected. Select the other end of the range.')).toBeVisible();
    await user.click(confirmAlpha);
    fireEvent.change(screen.getByLabelText('Last cell'), { target: { value: '2' } });
    expect(screen.getByText(/Select the other end of the range/)).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(submit).toBeDisabled();
    expect(confirmAlpha).not.toBeChecked();
    await user.click(confirmAlpha);

    await user.click(submit);
    expect(onClose).not.toHaveBeenCalled();
    const attempted = onImport.mock.calls[0][0];
    expect(attempted).toMatchObject({ name: 'My sheet', width: 16, height: 16, plays: 0 });
    expect(attempted.frames).toHaveLength(2);
    expect(attempted.frames[0].pixels[0]).toBe('#ff0000');
    expect(attempted.frames[1].pixels.every((pixel: unknown) => pixel === null)).toBe(true);

    await user.click(submit);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
