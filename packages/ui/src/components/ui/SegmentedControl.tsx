import { ToggleGroup } from '@wintermuted/ui-react';
import type { ReactElement } from 'react';

/** One choice in a {@link SegmentedControl}. */
interface SegmentedOption {
  /** The value passed to `onChange` when this option is picked. */
  value: string;
  /** The text shown on the option. */
  label: string;
  /** Whether the option can't be picked. Defaults to `false`. */
  disabled?: boolean;
}

/** Props for {@link SegmentedControl}. */
interface SegmentedControlProps {
  /** The choices to show, in display order. */
  options: SegmentedOption[];
  /** The value of the option that is currently selected. */
  selectedValue: string;
  /** Called when the user picks an option, with its value. */
  onChange: (value: string) => void;
  /** The accessible label for the group of options. */
  ariaLabel: string;
}

/** Lets the user pick one option from a row of toggle buttons. */
function SegmentedControl({
  options,
  selectedValue,
  onChange,
  ariaLabel,
}: SegmentedControlProps): ReactElement {
  return (
    <ToggleGroup options={options} value={selectedValue} onChange={onChange} label={ariaLabel} />
  );
}

export type { SegmentedOption };
export default SegmentedControl;
