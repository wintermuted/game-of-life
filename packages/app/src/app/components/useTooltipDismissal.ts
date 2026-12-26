import { useEffect } from 'react';

/** The attribute that hides a `.control-tooltip-trigger` tooltip until it's shown afresh. */
export const TOOLTIP_DISMISSED_ATTRIBUTE = 'data-tooltip-dismissed';

const TRIGGER = '.control-tooltip-trigger';
const SHOWING = ':hover, :focus-visible, :has(:focus-visible)';
const SHOWN_TRIGGERS = `${TRIGGER}:hover, ${TRIGGER}:focus-visible, ${TRIGGER}:has(:focus-visible)`;

/** Returns whether a press on a trigger landed outside its box, on its `::before` or `::after`. */
function isOnTooltip(trigger: Element, event: PointerEvent): boolean {
  const box = trigger.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x < box.left || x > box.right || y < box.top || y > box.bottom;
}

/**
 * Hides `.control-tooltip-trigger` tooltips without moving the pointer or focus: every shown one
 * when Escape is pressed, and one that's pressed on, without activating its trigger. Each shows
 * again once the pointer and keyboard focus have both left its trigger. Leaves the key press
 * alone, so a menu or dialog still closes on the same Escape.
 */
export function useTooltipDismissal(): void {
  useEffect(() => {
    const dismissed = new Set<Element>();
    let pendingCheck: number | undefined;

    const dismiss = (trigger: Element): void => {
      trigger.setAttribute(TOOLTIP_DISMISSED_ATTRIBUTE, '');
      dismissed.add(trigger);
    };
    const restoreLeftTriggers = (): void => {
      pendingCheck = undefined;
      for (const trigger of dismissed) {
        if (trigger.isConnected && trigger.matches(SHOWING)) continue;
        trigger.removeAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
        dismissed.delete(trigger);
      }
    };
    // Waits a tick, so :hover and :focus-visible describe where the pointer and focus went.
    const scheduleCheck = (): void => {
      if (dismissed.size === 0 || pendingCheck !== undefined) return;
      pendingCheck = window.setTimeout(restoreLeftTriggers);
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      for (const trigger of document.querySelectorAll(SHOWN_TRIGGERS)) dismiss(trigger);
    };
    // The tooltip hides at once, so the release lands on whatever is under it and the press
    // doesn't click the trigger.
    const handlePointerDown = (event: PointerEvent): void => {
      const { target } = event;
      if (target instanceof Element && target.matches(TRIGGER) && isOnTooltip(target, event)) {
        dismiss(target);
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointerout', scheduleCheck, true);
    document.addEventListener('focusout', scheduleCheck, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointerout', scheduleCheck, true);
      document.removeEventListener('focusout', scheduleCheck, true);
      window.clearTimeout(pendingCheck);
      for (const trigger of dismissed) trigger.removeAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
    };
  }, []);
}
