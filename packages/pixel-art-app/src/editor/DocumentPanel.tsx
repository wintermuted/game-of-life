import { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  FieldGroup,
  Input,
  Select,
  Tooltip,
} from '@wintermuted/ui-react';
import { Braces, Download, FilePlus, FileUp, Film, Save } from 'lucide-react';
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
  const animated = document.frames.length > 1;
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
    <Card aria-labelledby="document-heading">
      <CardHeader>
        <CardTitle id="document-heading">Artwork</CardTitle>
        <span className="pixel-hint pixel-meta" data-testid="document-meta">
          {document.width} × {document.height} px{' '}
          <Badge tone={editor.dirty ? 'warning' : 'success'}>
            {editor.dirty ? 'Unsaved' : 'Saved'}
          </Badge>
        </span>
      </CardHeader>
      <CardBody className="pixel-stack">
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
        <div className="pixel-actions">
          <Tooltip text={`Save to ${storeLabel.toLowerCase()} (Ctrl+S)`}>
            <Button
              variant="primary"
              size="sm"
              icon={<Save size={16} />}
              onClick={() => void session.save()}
              disabled={session.busy}
            >
              Save
            </Button>
          </Tooltip>
          <Button variant="secondary" size="sm" icon={<FilePlus size={16} />} onClick={onNew}>
            New
          </Button>
          <Tooltip text="Open a .pixel.json file as a new artwork">
            <Button
              variant="secondary"
              size="sm"
              icon={<FileUp size={16} />}
              onClick={() => fileInput.current?.click()}
            >
              Import
            </Button>
          </Tooltip>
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
        <hr className="wm-separator" />
        <FieldGroup label="Export size" htmlFor="png-scale">
          <Select
            id="png-scale"
            value={String(scale)}
            onChange={(event) => setScale(Number(event.target.value) as PngScale)}
          >
            {PNG_SCALES.map((option) => (
              <option key={option} value={option}>
                {option}× · {document.width * option}×{document.height * option} px
              </option>
            ))}
          </Select>
        </FieldGroup>
        <div className="pixel-actions" role="group" aria-label="Export">
          <Tooltip text={animated ? `PNG of frame ${editor.frameIndex + 1}` : 'Transparent PNG'}>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={16} />}
              aria-label="Export PNG"
              onClick={() => session.exportPng(scale, editor.frameIndex)}
            >
              PNG
            </Button>
          </Tooltip>
          <Tooltip
            text={animated ? `Animated GIF of all ${document.frames.length} frames` : 'GIF image'}
          >
            <Button
              variant="secondary"
              size="sm"
              icon={<Film size={16} />}
              aria-label="Export GIF"
              onClick={() => session.exportGif(scale)}
            >
              GIF
            </Button>
          </Tooltip>
          <Tooltip text="Editable .pixel.json file">
            <Button
              variant="ghost"
              size="sm"
              icon={<Braces size={16} />}
              aria-label="Export JSON"
              onClick={session.exportJson}
            >
              JSON
            </Button>
          </Tooltip>
        </div>
      </CardBody>
    </Card>
  );
}
