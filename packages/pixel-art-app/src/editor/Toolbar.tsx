import { useTranslation } from 'react-i18next';
import { Button, NumberStepper, ToggleGroup } from '@wintermuted/ui-react';
import { Eraser, Minus, Pencil, Plus, Redo2, Undo2 } from 'lucide-react';
import { MIN_ZOOM, PixelEditor, PixelTool } from './usePixelEditor';

const PENCIL_HOTKEY = 'B';
const ERASER_HOTKEY = 'E';
const UNDO_HOTKEY = 'Ctrl+Z';
const REDO_HOTKEY = 'Ctrl+Shift+Z';
const ZOOM_OUT_HOTKEY = '-';
const ZOOM_IN_HOTKEY = '+';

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
  const { t } = useTranslation();
  return (
    <div className="pixel-toolbar" role="toolbar" aria-label={t('toolbar.label')}>
      <ToggleGroup<PixelTool>
        label={t('toolbar.tool')}
        value={editor.tool}
        onChange={editor.setTool}
        options={[
          {
            value: 'pencil',
            label: t('toolbar.pencil'),
            icon: <Pencil size={16} />,
            title: t('toolbar.pencilTitle', { hotkey: PENCIL_HOTKEY }),
          },
          {
            value: 'eraser',
            label: t('toolbar.eraser'),
            icon: <Eraser size={16} />,
            title: t('toolbar.eraserTitle', { hotkey: ERASER_HOTKEY }),
          },
        ]}
      />
      <Button
        size="sm"
        variant="secondary"
        icon={<Undo2 size={16} className="mirror-in-rtl" />}
        onClick={editor.undo}
        disabled={!editor.canUndo}
        title={t('toolbar.undoTitle', { hotkey: UNDO_HOTKEY })}
      >
        {t('toolbar.undo')}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        icon={<Redo2 size={16} className="mirror-in-rtl" />}
        onClick={editor.redo}
        disabled={!editor.canRedo}
        title={t('toolbar.redoTitle', { hotkey: REDO_HOTKEY })}
      >
        {t('toolbar.redo')}
      </Button>
      <NumberStepper
        label={t('toolbar.zoom')}
        value={editor.zoom}
        min={MIN_ZOOM}
        max={editor.maxZoom}
        step={1}
        onChange={editor.setZoom}
        decreaseLabel={t('toolbar.zoomOut', { hotkey: ZOOM_OUT_HOTKEY })}
        increaseLabel={t('toolbar.zoomIn', { hotkey: ZOOM_IN_HOTKEY })}
        valueLabel={t('toolbar.zoomValue', { zoom: editor.zoom })}
        decreaseIcon={<Minus size={14} />}
        increaseIcon={<Plus size={14} />}
      />
      <span className="pixel-coordinates" aria-live="polite" data-testid="cursor-position">
        {t('toolbar.cursor', { x: editor.cursor.x, y: editor.cursor.y })}
      </span>
    </div>
  );
}
