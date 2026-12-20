import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { Accordion } from '@wintermuted/ui-react';

/** Props for {@link DisclosureSection}. */
export interface DisclosureSectionProps {
  /** The heading text shown in the section's toggle. */
  title: string;
  /** Content shown in the section body while it is open. */
  children: ReactNode;
  /** Content shown beside the heading, such as a button. Omit for none. */
  headerAction?: ReactNode;
  /** Whether the section starts open. Defaults to `true`. */
  defaultOpen?: boolean;
  /** Extra class names for the outer element. Defaults to none. */
  className?: string;
}

/** Shows a titled section that the user can expand and collapse. */
export function DisclosureSection({
  title,
  children,
  headerAction,
  defaultOpen = true,
  className = '',
}: DisclosureSectionProps): ReactElement {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const headingId = useId();
  return (
    <div
      className={`diagnostics-section${headerAction ? ' diagnostics-section-with-action' : ''}${className ? ` ${className}` : ''}`}
    >
      <Accordion
        className="diagnostics-disclosure"
        open={defaultOpen}
        onToggle={(event) => setIsOpen(event.currentTarget.open)}
        title={
          <h4 id={headingId} className="diagnostics-section-heading">
            {title}
          </h4>
        }
      >
        {headerAction ? null : children}
      </Accordion>
      {headerAction && <div className="diagnostics-section-action">{headerAction}</div>}
      {headerAction && (
        <div hidden={!isOpen} role="group" aria-labelledby={headingId}>
          {children}
        </div>
      )}
    </div>
  );
}
