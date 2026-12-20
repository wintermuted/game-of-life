// Declarations the standard does not require. Nothing here may be reported.
import { useCallback } from "react";

/** Documented so only its contents are under test. */
export function outer(items: number[]): number[] {
  function nestedFunction(value: number): number {
    return value * 2;
  }
  const nestedArrow = (value: number) => value + 1;
  class NestedClass {
    member = 1;
    set writeOnly(value: number) {}
  }
  interface NestedInterface {
    member: string;
  }
  void NestedClass;
  void (null as unknown as NestedInterface);
  return items
    .map((item) => nestedArrow(nestedFunction(item)))
    .filter(function (item) {
      return item > 0;
    });
}

/** Documented so only its parameters are under test. */
export function withInlineParameterType(options: { size: number; label: string }): string {
  return `${options.label}${options.size}`;
}

/** Documented so only the inline callback is under test. */
export function useHandler(): () => void {
  return useCallback(() => {}, []);
}

const moduleConstant = 1;
let moduleLet = () => 1;
export let exportedLet = 1;
let listedLet = 1;
const wrapped = useCallback(() => {}, []);
void [moduleConstant, moduleLet, wrapped];

/** Documented so only its entries are under test. */
export const objectWithAccessors = {
  get value(): number {
    return 1;
  },
  set writeOnly(value: number) {},
};

/** Documented so only its members are under test. */
export enum DocumentedEnum {
  Undocumented,
}

/** Documented so only its private members are under test. */
export class DocumentedClass {
  private privateField = 1;
  #hashField = 2;
  private privateMethod(): void {}
  #hashMethod(): void {}
  private get privateGetter(): number {
    return this.#hashField;
  }
  private set privateWriteOnly(value: number) {}
  set #hashWriteOnly(value: number) {}
  static {
    moduleLet = () => 2;
  }
}

/** Documented so only its members' inline types are under test. */
export interface DocumentedInterface {
  /** Documented so only the inline object type is under test. */
  nested: { inner: string };
  /** Documented; the setter of a pair doesn't need its own comment. */
  get size(): number;
  set size(value: number);
}

/** Documented; members of a union or intersection alias are not object type alias members. */
export type IntersectionAlias = DocumentedInterface & { extra: string; set writeOnly(value: number) };

/** Documented so only the inline object type is under test. */
export type UnionOfObjects = { kind: "a"; a: string } | { kind: "b"; b: number };

if (moduleConstant) {
  function blockFunction(): void {}
  blockFunction();
}

// Re-exports, and exports of bindings that aren't constants.
export { useCallback, listedLet };
export { useMemo as memoHook } from "react";
export * from "react";
