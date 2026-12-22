import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Dialog,
  FieldGroup,
  Input,
  Select,
  Tooltip,
} from '@wintermuted/ui-react';
import { Braces, Download, FilePlus, FileUp, Film, Save } from 'lucide-react';
import { MAX_NAME_LENGTH, PNG_SCALES, PngScale } from '../domain';
import { causeMessage } from '../i18n/message';
import { readTextFile } from '../storage/files';
import SpritesheetImport from './SpritesheetImport';
import { ArtworkSession } from './useArtworkSession';
import { PixelEditor } from './usePixelEditor';

const SAVE_HOTKEY = 'Ctrl+S';

/** Props for {@link DocumentPanel}. */
interface Props {
  /** The editor holding the open artwork. */
  editor: PixelEditor;
  /** The session that saves, imports and exports the open artwork. */
  session: ArtworkSession;
  /** The name of the place artwork is saved to, in lowercase, shown in the Save button's tooltip. */
  place: string;
  /** Called when the user asks to create a new artwork. */
  onNew: () => void;
}

/**
 * Shows the open artwork's name, size and save state, and lets the user rename, save, create,
 * import and export it as PNG, GIF or JSON.
 */
export default function DocumentPanel({ editor, session, place, onNew }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const { document } = editor;
  const animated = document.frames.length > 1;
  const [name, setName] = useState(document.name);
  const [nameInvalid, setNameInvalid] = useState(false);
  const [scale, setScale] = useState<PngScale>(4);
  const [importMode, setImportMode] = useState<'choose' | 'png' | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(document.name);
    setNameInvalid(false);
  }, [document.id, document.name]);

  const commitName = () => {
    setNameInvalid(!editor.rename(name));
  };

  return (
    <Card aria-labelledby="document-heading">
      <CardHeader>
        <CardTitle id="document-heading">{t('document.heading')}</CardTitle>
        <span className="pixel-hint pixel-meta" data-testid="document-meta">
          {t('common.size', { width: document.width, height: document.height })}{' '}
          <Badge tone={editor.dirty ? 'warning' : 'success'}>
            {editor.dirty ? t('document.unsaved') : t('document.saved')}
          </Badge>
        </span>
      </CardHeader>
      <CardBody className="pixel-stack">
        <FieldGroup
          label={t('common.name')}
          htmlFor="document-name"
          error={nameInvalid ? t('document.nameInvalid', { max: MAX_NAME_LENGTH }) : undefined}
        >
          <Input
            id="document-name"
            value={name}
            maxLength={MAX_NAME_LENGTH + 20}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitName();
            }}
          />
        </FieldGroup>
        <div className="pixel-actions">
          <Tooltip text={t('document.saveTitle', { place, hotkey: SAVE_HOTKEY })}>
            <Button
              variant="primary"
              size="sm"
              icon={<Save size={16} />}
              onClick={() => void session.save()}
              disabled={session.busy}
            >
              {t('document.save')}
            </Button>
          </Tooltip>
          <Button variant="secondary" size="sm" icon={<FilePlus size={16} />} onClick={onNew}>
            {t('document.new')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<FileUp size={16} />}
            onClick={() => setImportMode('choose')}
          >
            {t('document.import')}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="pixel-sr-only"
            aria-label={t('document.importFile')}
            data-testid="import-input"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              try {
                session.importJson(await readTextFile(file));
              } catch (cause) {
                session.reportError({
                  key: 'messages.importFailed',
                  values: { detail: causeMessage(cause) },
                });
              }
            }}
          />
        </div>
        {importMode && (
          <Dialog
            open
            className={importMode === 'png' ? 'sheet-import-dialog' : undefined}
            title={importMode === 'choose' ? t('document.importChoose') : t('document.importSheet')}
            onClose={() => setImportMode(null)}
          >
            {importMode === 'choose' ? (
              <div className="pixel-actions">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setImportMode(null);
                    fileInput.current?.click();
                  }}
                >
                  {t('document.importJson')}
                </Button>
                <Button variant="secondary" onClick={() => setImportMode('png')}>
                  {t('document.importPng')}
                </Button>
              </div>
            ) : (
              <SpritesheetImport
                onImport={session.importArtwork}
                onClose={() => setImportMode(null)}
              />
            )}
          </Dialog>
        )}
        <hr className="wm-separator" />
        {!document.sheet && (
          <FieldGroup label={t('document.exportSize')} htmlFor="png-scale">
            <Select
              id="png-scale"
              value={String(scale)}
              onChange={(event) => setScale(Number(event.target.value) as PngScale)}
            >
              {PNG_SCALES.map((option) => (
                <option key={option} value={option}>
                  {t('document.exportScale', {
                    scale: option,
                    width: document.width * option,
                    height: document.height * option,
                  })}
                </option>
              ))}
            </Select>
          </FieldGroup>
        )}
        <div className="pixel-actions" role="group" aria-label={t('document.export')}>
          <Tooltip
            text={
              document.sheet
                ? t('document.sheetTitle')
                : animated
                  ? t('document.frameTitle', { frame: editor.frameIndex + 1 })
                  : t('document.transparentTitle')
            }
          >
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={16} />}
              aria-label={document.sheet ? t('document.exportSheetPng') : t('document.exportPng')}
              onClick={() => session.exportPng(document.sheet ? 1 : scale, editor.frameIndex)}
            >
              {document.sheet ? t('document.sheetPng') : t('common.png')}
            </Button>
          </Tooltip>
          {!document.sheet && (
            <Tooltip
              text={
                animated
                  ? t('document.gifAnimatedTitle', { count: document.frames.length })
                  : t('document.gifTitle')
              }
            >
              <Button
                variant="secondary"
                size="sm"
                icon={<Film size={16} />}
                aria-label={t('document.exportGif')}
                onClick={() => session.exportGif(scale)}
              >
                {t('common.gif')}
              </Button>
            </Tooltip>
          )}
          <Tooltip text={t('document.jsonTitle')}>
            <Button
              variant="ghost"
              size="sm"
              icon={<Braces size={16} />}
              aria-label={t('document.exportJson')}
              onClick={session.exportJson}
            >
              {t('common.json')}
            </Button>
          </Tooltip>
        </div>
      </CardBody>
    </Card>
  );
}
