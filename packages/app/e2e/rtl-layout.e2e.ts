// Checks that Play's parts that @wintermuted/ui-theme 2.4.0 places with physical properties mirror
// in right-to-left languages (#253): each count in the live cells leaderboard, the Cell Data
// section's Copy button and its border, and the toast's close button sit at the inline end of
// their boxes, on the right in English and on the left in en-Arab. It also checks that the Cell
// Data JSON reads left to right in both, inside its mirrored code sample (#315). Runs with
// `npx nx run @game-of-life/app:pseudo-locale`.
import { expect, test, type Locator } from '@playwright/test';

/** Where an element sits against the inline end of the box around it. */
interface InlineEndPlacement {
  /** Pixels between the element's inline end and its box's content edge. 0 when it sits there. */
  gap: number;
  /** The element's inline-start and inline-end border widths, in pixels. */
  borders: [number, number];
}

/** Measures `element` against the inline end of its closest ancestor matching `box`. */
async function measureInlineEnd(element: Locator, box: string): Promise<InlineEndPlacement> {
  return element.evaluate((node, selector) => {
    const px = (value: string): number => Number.parseFloat(value);
    const container = node.closest(selector);
    if (!container) throw new Error(`no ${selector} around ${node.className}`);
    const own = node.getBoundingClientRect();
    const outer = container.getBoundingClientRect();
    const style = getComputedStyle(node);
    const outerStyle = getComputedStyle(container);
    const rtl = style.direction === 'rtl';
    const gap = rtl
      ? own.left - (outer.left + px(outerStyle.borderLeftWidth) + px(outerStyle.paddingLeft))
      : outer.right - px(outerStyle.borderRightWidth) - px(outerStyle.paddingRight) - own.right;
    const left = px(style.borderLeftWidth);
    const right = px(style.borderRightWidth);
    return { gap, borders: rtl ? [right, left] : [left, right] };
  }, box);
}

test.use({ viewport: { width: 1280, height: 800 } });

for (const [lng, dir] of [
  ['en', 'ltr'],
  ['en-Arab', 'rtl'],
]) {
  test(`Play puts its counts, Copy and the toast's close button at the inline end in ${lng}`, async ({
    page,
  }) => {
    await page.goto(`play?lng=${lng}`);
    await expect(page.locator('html')).toHaveAttribute('dir', dir);

    const counts = page.locator('.wm-ranked-count');
    await counts.first().waitFor();
    for (const count of await counts.all()) {
      const { gap } = await measureInlineEnd(count, '.wm-ranked-item-header');
      expect
        .soft(Math.abs(gap), `${await count.textContent()} is ${gap} px from its row's end`)
        .toBeLessThan(1);
    }

    const copy = page.locator('.code-copy-btn');
    const copyPlacement = await measureInlineEnd(copy, '.code-sample');
    expect
      .soft(Math.abs(copyPlacement.gap), `Copy is ${copyPlacement.gap} px from the bar's end`)
      .toBeLessThan(1);
    expect
      .soft(copyPlacement.borders, "Copy's inline-start and inline-end borders")
      .toStrictEqual([1, 0]);

    // A speed change shows a short toast, so the close button has room to sit apart from the text.
    await page.keyboard.press('NumpadAdd');
    const dismiss = page.locator('.wm-toast-visible .wm-toast-dismiss');
    await dismiss.waitFor();
    const { gap } = await measureInlineEnd(dismiss, '.wm-toast');
    expect
      .soft(Math.abs(gap), `the close button is ${gap} px from the toast's end`)
      .toBeLessThan(1);
  });

  test(`Play shows the Cell Data JSON left to right in ${lng}`, async ({ page }) => {
    await page.goto(`play?lng=${lng}`);
    await expect(page.locator('html')).toHaveAttribute('dir', dir);

    const code = page.locator('.code-sample > pre');
    await code.locator('.code-block-line').first().waitFor();
    const layout = await code.evaluate((pre) => {
      const style = getComputedStyle(pre);
      const start =
        pre.getBoundingClientRect().left +
        Number.parseFloat(style.borderLeftWidth) +
        Number.parseFloat(style.paddingLeft);
      return {
        direction: style.direction,
        sampleDirection: getComputedStyle(pre.parentElement ?? pre).direction,
        offsets: [...pre.querySelectorAll('.code-block-line')].map(
          (line) =>
            Math.min(...[...line.children].map((part) => part.getBoundingClientRect().left)) -
            start,
        ),
      };
    });
    expect.soft(layout.direction, "the JSON's direction").toBe('ltr');
    expect.soft(layout.sampleDirection, "the code sample's direction").toBe(dir);
    expect
      .soft(
        Math.max(...layout.offsets.map(Math.abs)),
        `the JSON lines start ${layout.offsets.join(', ')} px from the block's left edge`,
      )
      .toBeLessThan(1);
  });
}
