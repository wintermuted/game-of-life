// Checks the two parts of the JSDoc scope that eslint-plugin-jsdoc's `require-jsdoc` can't express
// with `contexts` selectors. Load it next to that rule: in oxlint through `jsPlugins`, in ESLint as
// a flat-config plugin. Each check finds comments the way `require-jsdoc` does.

const functionLike = new Set(["ArrowFunctionExpression", "FunctionExpression", "ClassExpression"]);
const typeWrappers = new Set(["TSAsExpression", "TSSatisfiesExpression"]);
const defaultsCheckedByRequireJsdoc = new Set([
  ...functionLike,
  "ClassDeclaration",
  "FunctionDeclaration",
  "TSDeclareFunction",
  "TSInterfaceDeclaration",
]);
const accessorTypes = new Set([
  "MethodDefinition",
  "TSAbstractMethodDefinition",
  "TSMethodSignature",
]);

const moduleLevel =
  ":matches(Program, Program > ExportNamedDeclaration, Program > ExportDefaultDeclaration)";
const moduleClass =
  ":matches(Program > ClassDeclaration, Program > ExportNamedDeclaration > ClassDeclaration, Program > ExportDefaultDeclaration > ClassDeclaration, Program > ExportDefaultDeclaration > ClassExpression, Program > VariableDeclaration[kind='const'] > VariableDeclarator > ClassExpression, Program > ExportNamedDeclaration > VariableDeclaration[kind='const'] > VariableDeclarator > ClassExpression)";

/**
 * Whether `node` has a JSDoc block directly above it or its first decorator, with at most one line
 * break between them. Other comments in between, such as lint directives, are skipped. This matches
 * `require-jsdoc` with its default `minLines` of 0 and `maxLines` of 1.
 */
function hasJsdoc(sourceCode, node) {
  const decorator = node.decorators?.[0];
  let current = decorator && decorator.range[0] < node.range[0] ? decorator : node;
  for (;;) {
    const token = sourceCode.getTokenBefore(current, { includeComments: true });
    if (!token || (token.type !== "Block" && token.type !== "Line")) return false;
    if (current.loc.start.line - token.loc.end.line > 1) return false;
    if (token.type === "Block" && /^\*\s/.test(token.value)) return true;
    current = token;
  }
}

/** Whether a `const` initializer is a function or class, which `require-jsdoc` already checks. */
function isFunctionLike(init) {
  let value = init;
  while (value && typeWrappers.has(value.type)) value = value.expression;
  return Boolean(value && functionLike.has(value.type));
}

/** Returns the names a declaration binds, including those in destructuring patterns. */
function bindingNames(pattern) {
  switch (pattern?.type) {
    case "Identifier":
      return [pattern.name];
    case "ObjectPattern":
      return pattern.properties.flatMap((property) =>
        bindingNames(property.type === "RestElement" ? property.argument : property.value),
      );
    case "ArrayPattern":
      return pattern.elements.flatMap((element) => bindingNames(element));
    case "RestElement":
      return bindingNames(pattern.argument);
    case "AssignmentPattern":
      return bindingNames(pattern.left);
    default:
      return [];
  }
}

/** Returns a member's key as text that is equal for a getter and setter of the same property. */
function keyText(sourceCode, member) {
  const { key } = member;
  if (member.computed) return `[${sourceCode.getText(key)}]`;
  if (key.type === "PrivateIdentifier") return `#${key.name}`;
  return key.type === "Identifier" ? key.name : String(key.value);
}

const exportedConstants = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require JSDoc on module-level constants exported by name or as the default export, and on other default-exported values.",
    },
    schema: [],
    messages: {
      constant: "Missing JSDoc comment on an exported constant.",
      defaultExport: "Missing JSDoc comment on a default export.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      Program(program) {
        const exported = new Set();
        for (const statement of program.body) {
          if (statement.type === "ExportNamedDeclaration" && !statement.source) {
            for (const { local } of statement.specifiers) {
              if (local.type === "Identifier") exported.add(local.name);
            }
          } else if (
            statement.type === "ExportDefaultDeclaration" ||
            statement.type === "TSExportAssignment"
          ) {
            const value = statement.declaration ?? statement.expression;
            if (value.type === "Identifier") {
              exported.add(value.name);
            } else if (
              !(
                statement.type === "ExportDefaultDeclaration" &&
                defaultsCheckedByRequireJsdoc.has(value.type)
              ) &&
              !hasJsdoc(sourceCode, statement)
            ) {
              context.report({ node: statement, messageId: "defaultExport" });
            }
          }
        }

        for (const statement of program.body) {
          if (statement.type !== "VariableDeclaration" || statement.kind !== "const") continue;
          const names = statement.declarations
            .filter((declarator) => !isFunctionLike(declarator.init))
            .flatMap((declarator) => bindingNames(declarator.id));
          if (names.some((name) => exported.has(name)) && !hasJsdoc(sourceCode, statement)) {
            context.report({ node: statement, messageId: "constant" });
          }
        }
      },
    };
  },
};

const writeOnlySetters = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require JSDoc on non-private setters that have no getter, in module-level classes, interfaces and object type aliases.",
    },
    schema: [],
    messages: {
      setter: "Missing JSDoc comment on a setter without a getter.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const check = (members) => {
      for (const setter of members) {
        if (!accessorTypes.has(setter.type) || setter.kind !== "set") continue;
        if (setter.accessibility === "private" || setter.key.type === "PrivateIdentifier") continue;
        const key = keyText(sourceCode, setter);
        const hasGetter = members.some(
          (member) =>
            accessorTypes.has(member.type) &&
            member.kind === "get" &&
            Boolean(member.static) === Boolean(setter.static) &&
            keyText(sourceCode, member) === key,
        );
        if (!hasGetter && !hasJsdoc(sourceCode, setter)) {
          context.report({ node: setter, messageId: "setter" });
        }
      }
    };
    return {
      [`${moduleClass} > ClassBody`]: (node) => check(node.body),
      [`${moduleLevel} > TSInterfaceDeclaration > TSInterfaceBody`]: (node) => check(node.body),
      [":matches(Program, Program > ExportNamedDeclaration) > TSTypeAliasDeclaration > TSTypeLiteral"]:
        (node) => check(node.members),
    };
  },
};

export default {
  meta: { name: "jsdoc-scope" },
  rules: {
    "exported-constants": exportedConstants,
    "write-only-setters": writeOnlySetters,
  },
};
