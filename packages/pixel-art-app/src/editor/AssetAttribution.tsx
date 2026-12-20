import { AssetCredit, CC0_URL } from './spritesheetSamples';

/** Shows the author, a link to the source and the CC0 license for a third-party asset. */
export default function AssetAttribution({ name, author, source }: AssetCredit): React.JSX.Element {
  return (
    <>
      By {author} ·{' '}
      <a href={source} target="_blank" rel="noreferrer">
        {name}
      </a>{' '}
      ·{' '}
      <a href={CC0_URL} target="_blank" rel="noreferrer">
        CC0 1.0 (public domain)
      </a>
    </>
  );
}
