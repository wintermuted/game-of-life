/**
 * The shape of a catalog translated from `Source`: the same keys, with text for every value.
 *
 * A language may add plural forms English doesn't have, such as Spanish `_many`.
 */
export type Translation<Source> = {
  [Key in keyof Source]: Source[Key] extends string ? string : Translation<Source[Key]>;
} & { [key: `${string}_${'zero' | 'two' | 'few' | 'many'}`]: string };
