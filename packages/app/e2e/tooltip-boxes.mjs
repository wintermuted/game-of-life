// Measures the boxes that tooltips draw on the board. The checks in board-tooltips.e2e.mjs and
// board-minimap.e2e.mjs use it against the production build, and pseudo-locale.e2e.ts against the
// build with the pseudo-locales, which production leaves out.

// Returns, for each tooltip trigger `locator` matches, its tooltip text, the box its `::after`
// draws in the window, and the boxes of the ancestors that clip it. A pseudo-element has no
// getBoundingClientRect(), so the box comes from its containing block, offsets and transform.
export function measureTooltips(locator) {
  return locator.evaluateAll((triggers) =>
    triggers.map((trigger) => {
      let block = trigger;
      while (block.parentElement && getComputedStyle(block).position === 'static') {
        block = block.parentElement;
      }
      const origin = block.getBoundingClientRect();
      const style = getComputedStyle(trigger, '::after');
      const shift = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
      const left = origin.left + block.clientLeft + parseFloat(style.left) + shift.e;
      const top = origin.top + block.clientTop + parseFloat(style.top) + shift.f;
      const clips = [];
      for (let node = trigger.parentElement; node !== document.body; node = node.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(node);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const { left: l, top: t, right: r, bottom: b } = node.getBoundingClientRect();
        clips.push({
          name: node.classList[0] ?? node.localName,
          left: l,
          top: t,
          right: r,
          bottom: b,
        });
      }
      return {
        name: trigger.dataset.tooltip,
        box: {
          left,
          top,
          right: left + parseFloat(style.width),
          bottom: top + parseFloat(style.height),
        },
        clips,
      };
    }),
  );
}

// Lists each measured tooltip that one of its ancestors cuts off.
export function findClippedTooltips(tooltips) {
  return tooltips.flatMap(({ name, box, clips }) =>
    clips
      .filter(
        (clip) =>
          box.left < clip.left - 0.5 ||
          box.top < clip.top - 0.5 ||
          box.right > clip.right + 0.5 ||
          box.bottom > clip.bottom + 0.5,
      )
      .map((clip) => `${name} is cut off by .${clip.name}`),
  );
}

// Whether two boxes overlap by more than half a pixel.
export function overlaps(a, b) {
  return (
    a.left < b.right - 0.5 &&
    b.left < a.right - 0.5 &&
    a.top < b.bottom - 0.5 &&
    b.top < a.bottom - 0.5
  );
}

// The triggers of the minimap's tooltips: its pan buttons' alone, and all of them.
export const MINIMAP_PAN_TOOLTIPS = '.grid-overlay-minimap-frame .control-tooltip-trigger';
export const MINIMAP_TOOLTIPS = '.grid-overlay-minimap .control-tooltip-trigger';

// Lists the problems with the tooltips of the minimap triggers `selector` matches on `board`, the
// page's `.Grid`: a tooltip that the board cuts off or that leaves the window, and one that covers
// another of the minimap's buttons.
export async function findMinimapTooltipProblems(page, board, selector = MINIMAP_TOOLTIPS) {
  const tooltips = await measureTooltips(board.locator(selector));
  if (tooltips.length === 0) return [`No tooltip trigger matches ${selector}`];
  const buttons = await board.locator('.grid-overlay-minimap button').evaluateAll((all) =>
    all.map((button) => {
      const { left, top, right, bottom } = button.getBoundingClientRect();
      const name = button.closest('.control-tooltip-trigger')?.dataset.tooltip;
      return { name, box: { left, top, right, bottom } };
    }),
  );
  const { width, height } = page.viewportSize();
  const problems = findClippedTooltips(tooltips);
  for (const { name, box } of tooltips) {
    if (box.left < -0.5 || box.top < -0.5 || box.right > width + 0.5 || box.bottom > height + 0.5) {
      problems.push(`${name} leaves the window`);
    }
    for (const other of buttons) {
      if (other.name !== name && overlaps(box, other.box)) {
        problems.push(`${name} covers ${other.name}`);
      }
    }
  }
  return problems;
}
