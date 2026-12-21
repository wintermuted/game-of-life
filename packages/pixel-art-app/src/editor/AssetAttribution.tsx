import { useTranslation } from 'react-i18next';
import { AssetCredit, CC0_URL } from './spritesheetSamples';

/** Shows the author, a link to the source and the CC0 license for a third-party asset. */
export default function AssetAttribution({ name, author, source }: AssetCredit): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <span translate="no">{t('credits.by', { author })}</span> ·{' '}
      <a href={source} target="_blank" rel="noreferrer" translate="no">
        {name}
      </a>{' '}
      ·{' '}
      <a href={CC0_URL} target="_blank" rel="noreferrer">
        {t('credits.license')}
      </a>
    </>
  );
}
