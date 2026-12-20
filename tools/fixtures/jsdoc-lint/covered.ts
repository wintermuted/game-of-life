// Each line ending in "// flagged" must be reported; no other line may be.

function moduleFunction(): void {} // flagged
export function exportedFunction(): void {} // flagged
const arrowFunction = () => 1; // flagged
const functionExpression = function () { // flagged
  return 1;
};
const classExpression = class { // flagged
  value = 1; // flagged
};
const satisfiesArrow = (() => 1) satisfies () => number; // flagged
const asFunction = function () { return 1; } as () => number; // flagged
export const exportedArrow = () => 1; // flagged
export const exportedConstant = 42; // flagged
export const exportedObject = { a: 1 }; // flagged
export declare const declaredConstant: number; // flagged
declare function ambientFunction(): void; // flagged

// Constants exported by name, through a list that may come before or after them.
export { laterConstant };
const listedConstant = 1; // flagged
const listedObject = { a: 1 }; // flagged
declare const listedDeclared: number; // flagged
const renamedConstant = 2; // flagged
const { destructured, ...restOfObject } = { destructured: 1, other: 2 }; // flagged
const [firstOfArray] = [1]; // flagged
const laterConstant = 3; // flagged

function overloaded(value: string): string; // flagged
function overloaded(value: number): number; // flagged
function overloaded(value: string | number) {
  return value;
}

/** A comment on the first overload doesn't cover the others. */
function partlyDocumented(value: string): string;
function partlyDocumented(value: number): number; // flagged
function partlyDocumented(value: string | number) {
  return value;
}

class ModuleClass { // flagged
  publicField = 1; // flagged
  protected protectedField = 2; // flagged
  public explicitPublic = 3; // flagged
  static staticField = 4; // flagged
  readonly readonlyField = 5; // flagged
  accessor autoAccessor = 6; // flagged
  [key: string]: unknown; // flagged
  arrowMember = () => 1; // flagged
  private privateField = 1;
  #hashField = 2;
  private privateMethod() {}
  #hashMethod() {}
  constructor() { // flagged
    this.#hashMethod();
  }
  method(): void {} // flagged
  protected protectedMethod(): void {} // flagged
  static staticMethod(): void {} // flagged
  get value(): number { // flagged
    return 1;
  }
  set value(next: number) {}
  set writeOnly(next: number) {} // flagged
  protected set protectedWriteOnly(next: number) {} // flagged
  static set staticWriteOnly(next: number) {} // flagged
  get instanceOnly(): number { // flagged
    return 1;
  }
  static set instanceOnly(next: number) {} // flagged
  set [Symbol.iterator](next: unknown) {} // flagged
  get #hidden(): number {
    return 1;
  }
  set hidden(next: number) {} // flagged
  static {
    void 0;
  }
  overloadedMethod(a: string): void; // flagged
  overloadedMethod(a: number): void; // flagged
  overloadedMethod(a: string | number): void {}
}

export class ExportedClass { // flagged
  constructor(private readonly dependency: string) {} // flagged
  method(): string { // flagged
    return this.dependency;
  }
}

export abstract class AbstractClass { // flagged
  abstract abstractMethod(): void; // flagged
  abstract abstractProperty: string; // flagged
  protected abstract accessor abstractAccessor: string; // flagged
  abstract set abstractWriteOnly(next: string); // flagged
}

interface ModuleInterface { // flagged
  property: string; // flagged
  optional?: number; // flagged
  method(): void; // flagged
  (call: string): void; // flagged
  new (construct: string): ModuleInterface; // flagged
  [index: string]: unknown; // flagged
  nested: { // flagged
    inner: string;
  };
  get size(): number; // flagged
  set size(value: number);
  set writeOnly(value: number); // flagged
}

export interface ExportedInterface { // flagged
  property: string; // flagged
}

type ObjectAlias = { // flagged
  property: string; // flagged
  method(): void; // flagged
  nested: { // flagged
    inner: string;
  };
  get size(): number; // flagged
  set size(value: number);
  set writeOnly(value: number); // flagged
};

export type ExportedAlias = { // flagged
  property: string; // flagged
};

type UnionAlias = "a" | "b"; // flagged
export type FunctionAlias = (value: string) => void; // flagged

enum ModuleEnum { // flagged
  A,
  B,
}

export enum ExportedEnum { // flagged
  A,
}

export const enum ConstEnum { // flagged
  A,
}

export {
  moduleFunction,
  arrowFunction,
  functionExpression,
  classExpression,
  satisfiesArrow,
  asFunction,
  listedConstant,
  listedObject,
  listedDeclared,
  renamedConstant as renamed,
  destructured,
  restOfObject,
  firstOfArray,
  ambientFunction,
  overloaded,
  partlyDocumented,
  ModuleClass,
  type ModuleInterface,
  type ObjectAlias,
  type UnionAlias,
  ModuleEnum,
};
