import type { ReactElement, ReactNode } from 'react';

/** Props for {@link PatternLink} and custom {@link PatternLinkRenderer}s. */
export interface PatternLinkProps {
  /** The URL the link opens. */
  href: string;
  /** The CSS class for the link. */
  className?: string;
  /** The link content. */
  children: ReactNode;
  /** Called when the user clicks the link. */
  onClick?: () => void;
  /** Whether to hide a link that repeats a nearby link from assistive technology. */
  'aria-hidden'?: boolean;
  /** The tab order position. Use -1 to skip a link that repeats a nearby link. */
  tabIndex?: number;
}

/**
 * Renders a pattern link, so apps can swap the plain `<a>` for a router link.
 */
export type PatternLinkRenderer = (props: PatternLinkProps) => ReactNode;

/** Shows a plain `<a>` link to a pattern. */
export function PatternLink({ href, children, ...props }: PatternLinkProps): ReactElement {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
