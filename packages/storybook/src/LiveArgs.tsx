import type { Args } from '@storybook/react-vite';
import { useState, type ReactElement } from 'react';

/** Merges an update into a story's args. */
export type UpdateArgs<TArgs extends Args> = (update: Partial<TArgs>) => void;

/** Renders a story from its current args and an args updater. */
export type LiveArgsRender<TArgs extends Args> = (
  args: TArgs,
  updateArgs: UpdateArgs<TArgs>,
) => ReactElement;

/** Props for {@link LiveArgs}. */
export interface LiveArgsProps<TArgs extends Args> {
  /** The args Storybook passed to the story. */
  args: TArgs;
  /** Called with each update so Storybook's Controls show it. */
  updateStoryArgs: UpdateArgs<TArgs>;
  /** Renders the story. */
  render: LiveArgsRender<TArgs>;
}

/**
 * Returns whether two args objects hold the same values for the same keys.
 *
 * @param left - The first args object.
 * @param right - The second args object.
 * @returns True when both objects have identical keys and `Object.is`-equal values.
 */
function haveSameArgs<TArgs extends Args>(left: TArgs, right: TArgs): boolean {
  const leftKeys = Object.keys(left);
  return (
    leftKeys.length === Object.keys(right).length &&
    leftKeys.every((key) => Object.is(left[key], right[key]))
  );
}

/**
 * Renders a story with its args plus any updates made since Storybook last
 * supplied args.
 */
export function LiveArgs<TArgs extends Args>({
  args,
  updateStoryArgs,
  render,
}: LiveArgsProps<TArgs>): ReactElement {
  const [local, setLocal] = useState<{ source: TArgs; overrides: Partial<TArgs> }>({
    source: args,
    overrides: {},
  });
  const overrides = haveSameArgs(local.source, args) ? local.overrides : {};
  const updateArgs: UpdateArgs<TArgs> = (update) => {
    setLocal((current) => ({
      source: args,
      overrides: {
        ...(haveSameArgs(current.source, args) ? current.overrides : {}),
        ...update,
      },
    }));
    updateStoryArgs(update);
  };
  return render({ ...args, ...overrides }, updateArgs);
}
