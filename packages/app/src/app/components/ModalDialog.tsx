import { useEffect, useEffectEvent, useRef, useState, type JSX, type ReactNode } from 'react';

/** Props for {@link ModalDialog}. */
interface ModalDialogProps {
  /** The `id` of the element that names the dialog, usually its title. */
  labelledBy: string;
  /** Called when the user presses Escape or clicks the backdrop outside the panel. */
  onClose: () => void;
  /** Extra classes for the panel, added after `wm-modal-panel`. */
  className?: string;
  /** The dialog's header, body and footer. */
  children: ReactNode;
}

/** The elements that can take keyboard focus, before the checks in {@link getTabbableElements}. */
const FOCUSABLE_SELECTOR =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]';

/**
 * Returns whether Tab skips a radio button because another button in its group is checked.
 */
function isSkippedRadio(element: HTMLElement, container: HTMLElement): boolean {
  if (!(element instanceof HTMLInputElement) || element.type !== 'radio') return false;
  if (element.checked || !element.name) return false;
  return Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]')).some(
    (radio) => radio.checked && radio.name === element.name && radio.form === element.form,
  );
}

/**
 * Returns the elements in a container that Tab can reach, in document order: enabled, shown and
 * not inert, with a tab index of 0 or more, and only the checked button of a radio group.
 */
function getTabbableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      !element.closest('[hidden], [inert]') &&
      !isSkippedRadio(element, container) &&
      // jsdom has no checkVisibility, so unit tests treat every element as shown.
      (typeof element.checkVisibility !== 'function' ||
        element.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true })),
  );
}

/**
 * Keeps Tab and Shift+Tab inside a dialog panel. When no control lies ahead of the focused
 * element in the direction of travel, moves focus to the panel's first control, or to its last
 * for Shift+Tab, or to the panel itself when it has no controls.
 *
 * @param panel - The dialog panel.
 * @param active - The focused element, inside the panel.
 * @param backwards - Whether focus moves backwards, as with Shift+Tab.
 * @returns Whether focus was moved, in which case the browser's own Tab movement must be prevented.
 */
function wrapTabFocus(panel: HTMLElement, active: Element, backwards: boolean): boolean {
  const tabbable = getTabbableElements(panel);
  const ahead = backwards ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  if (tabbable.some((element) => (active.compareDocumentPosition(element) & ahead) !== 0)) {
    return false;
  }
  const target = backwards ? tabbable[tabbable.length - 1] : tabbable[0];
  (target ?? panel).focus();
  return true;
}

/**
 * Makes everything outside a dialog inert, so the keyboard, the pointer and assistive technology
 * can't reach the page behind it. Marks the siblings of the dialog and of each of its ancestors
 * below `<body>`, and leaves alone elements that are already inert.
 *
 * @param dialog - The dialog's outermost element.
 * @returns A function that removes `inert` from the elements this call marked.
 */
function makeBackgroundInert(dialog: HTMLElement): () => void {
  const marked: Element[] = [];
  let node: Element = dialog;
  let parent = node.parentElement;
  while (parent && node !== document.body) {
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node || sibling.hasAttribute('inert')) continue;
      sibling.setAttribute('inert', '');
      marked.push(sibling);
    }
    node = parent;
    parent = node.parentElement;
  }
  return () => {
    for (const element of marked) element.removeAttribute('inert');
  };
}

/**
 * Shows a modal dialog over a dimmed backdrop and makes the page behind it inert. Opening it
 * moves focus to its first control, unless something inside already has focus, and Tab and
 * Shift+Tab wrap around inside it. Closing it returns focus to the element that had it before.
 * Escape, even after focus has left the dialog's controls, and clicks on the backdrop call
 * `onClose`.
 */
export function ModalDialog({
  labelledBy,
  onClose,
  className,
  children,
}: ModalDialogProps): JSX.Element {
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const closeOnOutsideEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const overlay = overlayRef.current;
    // Keys pressed inside the dialog are handled by the overlay's own listener.
    if (overlay && event.target instanceof Node && overlay.contains(event.target)) return;
    onClose();
  });

  useEffect(() => {
    const overlay = overlayRef.current;
    const panel = panelRef.current;
    if (!overlay || !panel) return;
    const restoreBackground = makeBackgroundInert(overlay);
    if (!panel.contains(document.activeElement)) {
      (getTabbableElements(panel)[0] ?? panel).focus();
    }
    // Focus drops to the body when the focused control is removed or disabled.
    const handleDocumentKeyDown = (event: KeyboardEvent): void => closeOnOutsideEscape(event);
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown);
      // The opener is inside the inert background, so restore it before focusing it.
      restoreBackground();
      const focusWasInDialog = !document.activeElement || document.activeElement === document.body;
      if (focusWasInDialog && opener?.isConnected) opener.focus();
    };
  }, [opener]);

  return (
    <div
      ref={overlayRef}
      className="wm-modal-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (event.key === 'Tab') {
          const panel = panelRef.current;
          if (!panel || event.altKey || event.ctrlKey || event.metaKey) return;
          const active = event.target instanceof Element ? event.target : panel;
          if (wrapTabFocus(panel, active, event.shiftKey)) event.preventDefault();
          return;
        }
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={panelRef}
        className={className ? `wm-modal-panel ${className}` : 'wm-modal-panel'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
