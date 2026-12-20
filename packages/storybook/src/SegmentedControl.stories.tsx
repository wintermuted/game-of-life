import { SegmentedControl } from '@game-of-life/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactElement } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { withLiveArgs } from './withLiveArgs';

const meta = {
  title: 'Product/Primitives/SegmentedControl',
  component: SegmentedControl,
  args: {
    ariaLabel: 'Edit tool',
    options: [
      { value: 'pencil', label: 'Pencil' },
      { value: 'eraser', label: 'Eraser' },
      { value: 'stamp', label: 'Stamp', disabled: true },
    ],
    selectedValue: 'pencil',
    onChange: fn(),
  },
  render: withLiveArgs(function Render(args, updateArgs): ReactElement {
    return (
      <SegmentedControl
        {...args}
        onChange={(selectedValue) => {
          args.onChange(selectedValue);
          updateArgs({ selectedValue });
        }}
      />
    );
  }),
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SelectTool: Story = {
  play: async ({ canvasElement }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Eraser' }));
    await waitFor(async (): Promise<void> => {
      await expect(canvas.getByRole('button', { name: 'Eraser' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    await expect(canvas.getByRole('button', { name: 'Stamp' })).toBeDisabled();
  },
};
