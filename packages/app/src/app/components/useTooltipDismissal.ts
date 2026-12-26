import { useEffect } from 'react';

/** The attribute that hides a `.control-tooltip-trigger` tooltip until it's shown afresh. */
export const TOOLTIP_DISMISSED_ATTRIBUTE = 'data-tooltip-dismissed';

/** The attribute that keeps a minimap tooltip shown after the pointer leaves its trigger. */
export const TOOLTIP_HELD_ATTRIBUTE = 'data-tooltip-held';

const TRIGGER = '.control-tooltip-trigger';
const SHOWING = ':hover, :focus-visible, :has(:focus-visible)';
const SHOWN_TRIGGERS = `${TRIGGER}:hover, ${TRIGGER}:focus-visible, ${TRIGGER}:has(:focus-visible), ${TRIGGER}[${TOOLTIP_HELD_ATTRIBUTE}]`;
const CONTROL = 'a[href], button, input, select, summary, textarea, [role="button"]';
// The minimap's tooltips open above it or across it, away from their buttons.
const HOLD_AREA = '.grid-overlay-minimap';

/** Returns whether a press on a trigger landed outside its box, on its `::before` or `::after`. */
function isOnTooltip(trigger: Element, event: PointerEvent): boolean {
  const box = trigger.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return x < box.left || x > box.right || y < box.top || y > box.bottom;
}

/** Returns the enabled control under the pointer, or `null` when there isn't one. */
function controlAt(event: PointerEvent): HTMLElement | null {
  const control = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>(CONTROL);
  return control && !control.matches(':disabled') ? control : null;
}

/**
 * Hides `.control-tooltip-trigger` tooltips without moving the pointer or focus: every shown one
 * when Escape is pressed, and one that's pressed on. A press on a tooltip clicks the control it
 * covered, if any, rather than its trigger, so a tooltip never blocks the control under it. Each
 * shows again once the pointer and keyboard focus have both left its trigger. Leaves the key press
 * alone, so a menu or dialog still closes on the same Escape.
 *
 * A minimap tooltip opens away from its button, so it stays while a mouse or pen crosses the
 * minimap toward it, until the pointer reaches another trigger or leaves the minimap, or keyboard
 * focus moves to another trigger.
 */
export function useTooltipDismissal(): void {
  useEffect(() => {
    const dismissed = new Set<Element>();
    let pendingCheck: number | undefined;
    let coveredControl: HTMLElement | null = null;
    let held: Element | null = null;

    const release = (): void => {
      held?.removeAttribute(TOOLTIP_HELD_ATTRIBUTE);
      held = null;
    };
    const dismiss = (trigger: Element): void => {
      if (trigger === held) release();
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
    // doesn't click the trigger. A main-button press that started on the tooltip clicks the
    // control under it when it's released there.
    const handlePointerDown = (event: PointerEvent): void => {
      coveredControl = null;
      const { target } = event;
      if (target instanceof Element && target.matches(TRIGGER) && isOnTooltip(target, event)) {
        dismiss(target);
        if (event.button === 0) coveredControl = controlAt(event);
      }
    };
    const handlePointerUp = (event: PointerEvent): void => {
      const control = coveredControl;
      coveredControl = null;
      if (control && event.target instanceof Node && control.contains(event.target)) {
        control.click();
      }
    };
    // Touch has no hover to keep, so only a mouse or pen holds a tooltip.
    const handlePointerOver = (event: PointerEvent): void => {
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return;
      const trigger = event.target.closest(TRIGGER);
      if (trigger === held) return;
      if (trigger?.closest(HOLD_AREA) && !trigger.hasAttribute(TOOLTIP_DISMISSED_ATTRIBUTE)) {
        release();
        held = trigger;
        held.setAttribute(TOOLTIP_HELD_ATTRIBUTE, '');
      } else if (trigger || !held?.closest(HOLD_AREA)?.contains(event.target)) {
        release();
      }
    };
    const handlePointerOut = (event: PointerEvent): void => {
      if (event.relatedTarget === null) release();
      scheduleCheck();
    };
    // The focused trigger's tooltip would open in the held one's place, under it.
    const handleFocusIn = (event: FocusEvent): void => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest(TRIGGER);
      if (trigger && trigger !== held) release();
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', scheduleCheck, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', scheduleCheck, true);
      window.clearTimeout(pendingCheck);
      release();
      for (const trigger of dismissed) trigger.removeAttribute(TOOLTIP_DISMISSED_ATTRIBUTE);
    };
  }, []);
}
