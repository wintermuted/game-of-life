/**
 * Returns the supported language that a language tag names exactly, ignoring case, or by its
 * primary language, so `es-MX` matches `es`.
 */
function match<Language extends string>(
  tag: string,
  supported: readonly Language[],
): Language | undefined {
  const wanted = tag.trim().toLowerCase();
  if (!wanted || wanted === '*') return undefined;
  const primary = wanted.split('-')[0];
  return (
    supported.find((language) => language.toLowerCase() === wanted) ??
    supported.find((language) => language.toLowerCase() === primary)
  );
}

/**
 * Chooses the supported language that best matches a request's `Accept-Language` header.
 *
 * Entries are tried by their `q` weight, highest first, then in header order. Entries with
 * `q=0` and the `*` wildcard are skipped. A tag matches a supported language exactly, ignoring
 * case, or by its primary language, so `es-MX` matches `es`.
 *
 * @param header - The `Accept-Language` header, if the request has one.
 * @param supported - The languages a response can be in.
 * @returns The best match, or `undefined` when no entry matches a supported language.
 */
export function negotiateLanguage<Language extends string>(
  header: string | undefined,
  supported: readonly Language[],
): Language | undefined {
  const ranked = (header ?? '')
    .split(',')
    .map((entry, index) => {
      const [tag = '', ...parameters] = entry.split(';');
      const weight = parameters
        .map((parameter) => /^q=([01](?:\.\d{0,3})?)$/i.exec(parameter.trim())?.[1])
        .find(Boolean);
      return { tag, quality: weight === undefined ? 1 : Number(weight), index };
    })
    .filter(({ tag, quality }) => tag.trim() && quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);
  for (const { tag } of ranked) {
    const found = match(tag, supported);
    if (found) return found;
  }
  return undefined;
}
