import { describe, expect, test } from 'vitest';
import { getPopoverAnchor } from '@game-of-life/ui-controls';

function iconAt(direction: 'ltr' | 'rtl'): HTMLElement {
  const icon = document.createElement('span');
  icon.style.direction = direction;
  document.body.append(icon);
  icon.getBoundingClientRect = () => new DOMRect(100, 40, 20, 10);
  return icon;
}

describe('getPopoverAnchor', () => {
  test('starts past the right edge of an icon in left-to-right text', () => {
    expect(getPopoverAnchor(iconAt('ltr'))).toStrictEqual({ left: 128, top: 45 });
  });

  test('starts past the left edge of an icon in right-to-left text', () => {
    expect(getPopoverAnchor(iconAt('rtl'))).toStrictEqual({ left: 92, top: 45 });
  });
});
