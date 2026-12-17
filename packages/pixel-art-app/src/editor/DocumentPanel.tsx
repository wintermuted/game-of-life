import { useEffect, useRef, useState } from 'react';
import { Button, FieldGroup, Input, Select } from '@wintermuted/ui-react';
import { Download, FilePlus, FileUp, Film, Save } from 'lucide-react';
import { MAX_NAME_LENGTH, PNG_SCALES, PngScale } from '../domain';
import { readTextFile } from '../storage/files';
import { ArtworkSession } from './useArtworkSession';
import { PixelEditor } from './usePixelEditor';

interface Props {
  editor: PixelEditor;
  session: ArtworkSession;
  storeLabel: string;
  onNew: () => void;
}

export default function DocumentPanel({
  editor,
  session,
  storeLabel,
  onNew,
}: Props): React.JSX.Element {
  const { document } = editor;
  const [name, setName] = useState(document.name);
  const [nameError, setNameError] = useState<string | undefined>();
  const [scale, setScale] = useState<PngScale>(4);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(document.name);
    setNameError(undefined);
  }, [document.id, document.name]);

  const commitName = () => {
    if (editor.rename(name)) setNameError(undefined);
    else setNameError(`Use 1-${MAX_NAME_LENGTH} characters without control characters.`);
  };

  return (
    <section className="pixel-panel" aria-labelledby="document-heading">
      <h2 id="document-heading" className="pixel-panel-title">
        Artwork
      </h2>
      <FieldGroup label="Name" htmlFor="document-name" error={nameError}>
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
      <p className="pixel-meta" data-testid="document-meta">
        {document.width} × {document.height} px ·{' '}
        <span className={editor.dirty ? 'pixel-dirty' : 'pixel-clean'}>
          {editor.dirty ? 'Unsaved changes' : 'Saved'}
        </span>
      </p>
      <div className="pixel-button-row">
        <Button
          variant="primary"
          size="sm"
          icon={<Save size={16} />}
          onClick={() => void session.save()}
          disabled={session.busy}
          title={`Save to ${storeLabel.toLowerCase()} (Ctrl+S)`}
        >
          Save
        </Button>
        <Button variant="secondary" size="sm" icon={<FilePlus size={16} />} onClick={onNew}>
          New
        </Button>
      </div>
      <h3 className="pixel-subtitle">Transfer</h3>
      <div className="pixel-button-row">
        <Button
          variant="secondary"
          size="sm"
          icon={<FileUp size={16} />}
          onClick={() => fileInput.current?.click()}
        >
          Import JSON
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Download size={16} />}
          onClick={session.exportJson}
        >
          Export JSON
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="pixel-sr-only"
          aria-label="Import pixel art JSON file"
          data-testid="import-input"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            try {
              session.importJson(await readTextFile(file));
            } catch (cause) {
              session.reportError(
                `Import failed: ${cause instanceof Error ? cause.message : String(cause)}`,
              );
            }
          }}
        />
      </div>
      <div className="pixel-export-row">
        <FieldGroup label="Export scale" htmlFor="png-scale">
          <Select
            id="png-scale"
            value={String(scale)}
            onChange={(event) => setScale(Number(event.target.value) as PngScale)}
          >
            {PNG_SCALES.map((option) => (
              <option key={option} value={option}>
                {option}× ({document.width * option} × {document.height * option})
              </option>
            ))}
          </Select>
        </FieldGroup>
        <Button
          variant="secondary"
          size="sm"
          icon={<Download size={16} />}
          title={document.frames.length > 1 ? `Exports frame ${editor.frameIndex + 1}` : undefined}
          onClick={() => session.exportPng(scale, editor.frameIndex)}
        >
          Export PNG
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Film size={16} />}
          onClick={() => session.exportGif(scale)}
        >
          Export GIF
        </Button>
      </div>
    </section>
  );
}
