import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { messageValues, type Message } from './message';

/**
 * `Trans` for a key known only at run time. Its own types derive the values from each key's text,
 * and for a `ParseKeys` key that union is too complex for TypeScript to represent (TS2590).
 */
type LooseTrans = (props: {
  t: TFunction;
  i18nKey: string;
  values: Record<string, string | number>;
  components: { readonly [tagName: string]: ReactElement };
}) => ReactElement;

const MessageTrans = Trans as unknown as LooseTrans;

/** Props for {@link MessageText}. */
interface MessageTextProps {
  /** The message to show. */
  message: Message;
}

/**
 * Shows a message in the active language. A name its catalog text tags with `<value>`, such as a
 * board's title, keeps its own order in right-to-left text and isn't machine translated.
 */
export function MessageText({ message }: MessageTextProps): ReactElement {
  const { t } = useTranslation();
  return (
    <MessageTrans
      t={t}
      i18nKey={message.key}
      values={messageValues(t, message)}
      components={{ value: <bdi translate="no" /> }}
    />
  );
}
