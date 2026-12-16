import { Button, NumberStepper, ToggleGroup } from '@wintermuted/ui-react';
import { Eraser, Minus, Pencil, Plus, Redo2, Undo2 } from 'lucide-react';
import { MAX_ZOOM, MIN_ZOOM, PixelEditor, PixelTool } from './usePixelEditor';

interface Props {
  editor: PixelEditor;
}

export default function Toolbar({ editor }: Props): React.JSX.Element {
  return (
    <div className="pixel-toolbar" role="toolbar" aria-label="Drawing tools">
      <ToggleGroup<PixelTool>
        label="Tool"
        value={editor.tool}
        onChange={editor.setTool}
        options={[
          { value: 'pencil', label: 'Pencil', icon: <Pencil size={16} />, title: 'Pencil (B)' },
          { value: 'eraser', label: 'Eraser', icon: <Eraser size={16} />, title: 'Eraser (E)' },
        ]}
      />
      <Button
        size="sm"
        variant="secondary"
        icon={<Undo2 size={16} />}
        onClick={editor.undo}
        disabled={!editor.canUndo}
        title="Undo (Ctrl+Z)"
      >
        Undo
      </Button>
      <Button
        size="sm"
        variant="secondary"
        icon={<Redo2 size={16} />}
        onClick={editor.redo}
        disabled={!editor.canRedo}
        title="Redo (Ctrl+Shift+Z)"
      >
        Redo
      </Button>
      <NumberStepper
        label="Zoom"
        value={editor.zoom}
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        step={1}
        onChange={editor.setZoom}
        decreaseLabel="Zoom out (-)"
        increaseLabel="Zoom in (+)"
        valueLabel={`${editor.zoom}×`}
        decreaseIcon={<Minus size={14} />}
        increaseIcon={<Plus size={14} />}
      />
      <span className="pixel-coordinates" aria-live="polite" data-testid="cursor-position">
        x {editor.cursor.x}, y {editor.cursor.y}
      </span>
    </div>
  );
}
