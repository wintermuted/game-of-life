import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';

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

/** The elements that can take focus when a dialog opens, in document order. */
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shows a modal dialog over a dimmed backdrop. Opening it moves focus to its first focusable
 * element, unless something inside already has focus; closing it returns focus to the element
 * that had it before. Escape and clicks on the backdrop call `onClose`.
 */
export function ModalDialog({
  labelledBy,
  onClose,
  className,
  children,
}: ModalDialogProps): JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      (panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? panel).focus();
    }
    return () => {
      const focusWasInDialog = !document.activeElement || document.activeElement === document.body;
      if (focusWasInDialog && opener?.isConnected) opener.focus();
    };
  }, [opener]);

  return (
    <div
      className="wm-modal-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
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
