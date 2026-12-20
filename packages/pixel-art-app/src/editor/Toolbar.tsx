import { Button, NumberStepper, ToggleGroup } from '@wintermuted/ui-react';
import { Eraser, Minus, Pencil, Plus, Redo2, Undo2 } from 'lucide-react';
import { MIN_ZOOM, PixelEditor, PixelTool } from './usePixelEditor';

/** Props for {@link Toolbar}. */
interface Props {
  /** The editor whose tool, undo history and zoom the toolbar controls. */
  editor: PixelEditor;
}

/**
 * Lets the user pick the pencil or eraser, undo and redo, and change the zoom, and shows the
 * cursor's pixel position.
 */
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
        max={editor.maxZoom}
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
