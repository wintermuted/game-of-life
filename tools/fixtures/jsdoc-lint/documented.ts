// Every covered kind, documented. Nothing here may be reported.

/** Doc. */
function moduleFunction(): void {}
/** Doc. */
export function exportedFunction(): void {}
/** Doc. */
const arrowFunction = () => 1;
/** Doc. */
const functionExpression = function () {
  return 1;
};
/** Doc. */
const classExpression = class {
  /** Doc. */
  value = 1;
};
/** Doc. */
const satisfiesArrow = (() => 1) satisfies () => number;
/** Doc. */
export const exportedArrow = () => 1;
/** Doc. */
export const exportedConstant = 42;
/** Doc. */
export declare const declaredConstant: number;
/** Doc. */
declare function ambientFunction(): void;

/** Doc. */
const listedConstant = 1;
/** Doc above a lint directive, as the standard asks. */
// oxlint-disable-next-line no-unused-vars
const directiveConstant = 2;
/** Doc. */
const { destructured } = { destructured: 1 };

/** Doc for the string overload. */
function overloaded(value: string): string;
/** Doc for the number overload. */
function overloaded(value: number): number;
function overloaded(value: string | number) {
  return value;
}

/** Doc. */
@decorator
class ModuleClass {
  /** Doc. */
  publicField = 1;
  /** Doc. */
  @decorator
  decoratedField = 1;
  /** Doc. */
  static staticField = 4;
  /** Doc. */
  accessor autoAccessor = 6;
  /** Doc. */
  [key: string]: unknown;
  /** Doc. */
  constructor() {}
  /** Doc. */
  method(): void {}
  /** Doc. */
  get value(): number {
    return 1;
  }
  set value(next: number) {}
  /** Doc. */
  set writeOnly(next: number) {}
  /** Doc. */
  @decorator
  set decoratedWriteOnly(next: number) {}
  /** Doc for the string overload. */
  overloadedMethod(a: string): void;
  /** Doc for the number overload. */
  overloadedMethod(a: number): void;
  overloadedMethod(a: string | number): void {}
}

/** Doc. */
export abstract class AbstractClass implements ExportedInterface {
  /** Doc. */
  abstract abstractMethod(): void;
  /** Doc. */
  abstract abstractProperty: string;
  /** Doc: properties are not exempt when they implement an interface. */
  property = "value";
  /* A method implementing a documented interface method is exempt. */
  implemented(): void {}
}

/** Doc. */
interface ModuleInterface {
  /** Doc. */
  property: string;
  /** Doc. */
  method(): void;
  /** Doc. */
  (call: string): void;
  /** Doc. */
  new (construct: string): ModuleInterface;
  /** Doc. */
  [index: string]: unknown;
  /** Doc. */
  get size(): number;
  set size(value: number);
  /** Doc. */
  set writeOnly(value: number);
}

/** Doc. */
export interface ExportedInterface {
  /** Doc. */
  property: string;
  /** Doc. */
  implemented(): void;
}

/** Doc. */
type ObjectAlias = {
  /** Doc. */
  property: string;
};

/** Doc. */
export type ExportedAlias = string;

/** Doc. */
enum ModuleEnum {
  A,
}

/** Doc. */
function decorator(..._args: unknown[]): void {}

export {
  moduleFunction,
  arrowFunction,
  functionExpression,
  classExpression,
  satisfiesArrow,
  listedConstant,
  directiveConstant,
  destructured,
  ambientFunction,
  overloaded,
  ModuleClass,
  type ModuleInterface,
  type ObjectAlias,
  ModuleEnum,
};
