import { useEffect, useRef } from 'react';
import { Button, Card, CardBody } from '@wintermuted/ui-react';
import AssetAttribution from './AssetAttribution';
import { CRYPTKIN_CREDIT, SPRITESHEET_SAMPLES } from './spritesheetSamples';

const ASSET_CREDITS = [
  {
    ...CRYPTKIN_CREDIT,
    assets: ['Knight idle', 'Knight walk', 'Knight attack', 'Slime idle', 'Slime hop'],
  },
  {
    name: 'Elliot RPG',
    author: 'software_atelier',
    source: 'https://opengameart.org/content/elliot-rpg',
    assets: ['Elliot walk'],
  },
] as const;

const CREDIT_ENTRIES = [
  ...ASSET_CREDITS.flatMap(({ assets, ...credit }) => assets.map((asset) => ({ asset, credit }))),
  ...SPRITESHEET_SAMPLES.map(({ name: asset, credit }) => ({ asset, credit })),
];

/**
 * Shows the credits for every third-party animation and sample spritesheet, with a button back to
 * the editor. Calls `onBack` when the user leaves the page, and focuses the heading when it opens.
 */
export default function AssetCreditsPage({ onBack }: { onBack: () => void }): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="pixel-app">
      <header className="pixel-header">
        <div className="wm-app-brand">
          <h1 ref={heading} tabIndex={-1}>
            Asset credits
          </h1>
          <p className="wm-app-byline">Pixel Art Builder</p>
        </div>
        <Button size="sm" variant="ghost" onClick={onBack}>
          Back to editor
        </Button>
      </header>
      <main className="pixel-credits">
        <Card>
          <CardBody>
            <p>Credits for the animations in Examples and the sample PNG spritesheets.</p>
            <dl className="pixel-credit-list">
              {CREDIT_ENTRIES.map(({ asset, credit }) => (
                <div key={asset}>
                  <dt>{asset}</dt>
                  <dd>
                    <AssetAttribution {...credit} />
                  </dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
      </main>
    </div>
  );
}
