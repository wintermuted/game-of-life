import type { Args } from '@storybook/react-vite';
import type { ReactElement } from 'react';
import { useArgs } from 'storybook/preview-api';
import { LiveArgs, type LiveArgsRender } from './LiveArgs';

/**
 * Returns a story render function for controlled components that update their
 * args from callbacks.
 *
 * Updates go to Storybook's `useArgs`, which keeps Controls in sync in the
 * Storybook UI, and to React state, because `useArgs` has no effect when Vitest
 * runs the stories. The React state lives in a child component so that its
 * re-renders don't call Storybook hooks outside a story function.
 *
 * @param render - Renders the story from its current args and an args updater.
 *   It may call React hooks.
 * @returns A render function for a story's `render` property.
 */
export function withLiveArgs<TArgs extends Args>(
  render: LiveArgsRender<TArgs>,
): (args: TArgs) => ReactElement {
  return function StoryWithLiveArgs(args: TArgs): ReactElement {
    const [, updateStoryArgs] = useArgs<TArgs>();
    return <LiveArgs args={args} updateStoryArgs={updateStoryArgs} render={render} />;
  };
}
