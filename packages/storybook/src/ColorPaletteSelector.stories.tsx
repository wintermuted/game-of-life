import { COLOR_PALETTES, ColorPaletteSelector, DEFAULT_PALETTE_ID } from '@game-of-life/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactElement } from 'react';
import { fn } from 'storybook/test';
import { withLiveArgs } from './withLiveArgs';

const meta = {
  title: 'Product/Primitives/ColorPaletteSelector',
  component: ColorPaletteSelector,
  args: {
    selectedPaletteId: DEFAULT_PALETTE_ID,
    disabled: false,
    onPaletteChange: fn(),
  },
  argTypes: {
    selectedPaletteId: {
      control: 'select',
      options: COLOR_PALETTES.map((palette) => palette.id),
    },
  },
  render: withLiveArgs(function Render(args, updateArgs): ReactElement {
    return (
      <ColorPaletteSelector
        {...args}
        onPaletteChange={(selectedPaletteId) => {
          args.onPaletteChange(selectedPaletteId);
          updateArgs({ selectedPaletteId });
        }}
      />
    );
  }),
} satisfies Meta<typeof ColorPaletteSelector>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
