// Shared wintermuted internationalization lint rule for formatting, with no dependencies. Load it in
// oxlint through `jsPlugins` and in ESLint as a flat-config plugin, both named `wintermuted-i18n`.
// Copy unchanged from wintermuted/corpo i18n/tools/.

const localeMethods = new Set(["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]);
const intlConstructors = new Set([
  "Collator",
  "DateTimeFormat",
  "DisplayNames",
  "DurationFormat",
  "ListFormat",
  "NumberFormat",
  "PluralRules",
  "RelativeTimeFormat",
  "Segmenter",
]);
const typeWrappers = new Set(["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression"]);
const hardCodedLocale = /^en(-us)?$/i;

/** Returns the expression inside TypeScript-only wrappers, such as `"en-US" as const`. */
function unwrap(node) {
  let value = node;
  while (value && typeWrappers.has(value.type)) value = value.expression;
  return value;
}

/** Returns a member's property name, `toLocaleString` in both `a.toLocaleString` and `a["toLocaleString"]`. */
function propertyName(member) {
  if (member?.type !== "MemberExpression") return null;
  const { property } = member;
  if (!member.computed) return property.type === "Identifier" ? property.name : null;
  return property.type === "Literal" && typeof property.value === "string" ? property.value : null;
}

/** Returns the text of a string literal or a template literal without expressions, or null. */
function stringValue(node) {
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return null;
}

/** Whether a locale argument leaves the locale to the runtime: missing, `undefined` or `[]`. */
function isDefaultLocale(argument) {
  if (!argument) return true;
  const value = unwrap(argument);
  if (value.type === "Identifier" && value.name === "undefined") return true;
  return value.type === "ArrayExpression" && value.elements.length === 0;
}

const activeLocale = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require the active locale in `toLocaleString()`, `toLocaleDateString()`, `toLocaleTimeString()` and `Intl` constructors, and disallow a hard-coded `en-US` or `en`.",
    },
    schema: [],
    messages: {
      missing:
        "Pass the active locale to `{{name}}`, such as `i18n.language`. Without one it formats in the runtime's locale, not the reader's.",
      hardCoded:
        "Pass the active locale to `{{name}}` instead of `{{locale}}`. For CSV, URLs, APIs and logs, use a locale-independent format, such as `toISOString()`.",
    },
  },
  create(context) {
    /** Reports a locale argument that is missing, `undefined`, `[]`, or a hard-coded English locale. */
    const check = (node, name, argument) => {
      if (argument?.type === "SpreadElement") return;
      if (isDefaultLocale(argument)) {
        context.report({ node, messageId: "missing", data: { name } });
        return;
      }
      const value = unwrap(argument);
      const candidates = value.type === "ArrayExpression" ? value.elements : [value];
      for (const candidate of candidates) {
        const locale = candidate && stringValue(unwrap(candidate));
        if (typeof locale === "string" && hardCodedLocale.test(locale)) {
          context.report({ node: candidate, messageId: "hardCoded", data: { name, locale } });
        }
      }
    };

    /** Checks `new Intl.X(...)` and `Intl.X(...)`, unless it only reads `resolvedOptions()`. */
    const checkIntl = (node) => {
      const { callee } = node;
      const name = propertyName(callee);
      if (callee.object?.type !== "Identifier" || callee.object.name !== "Intl" || !intlConstructors.has(name)) return;
      // `new Intl.DateTimeFormat().resolvedOptions().timeZone` reads the runtime's settings rather than formatting.
      if (node.parent?.type === "MemberExpression" && node.parent.object === node && propertyName(node.parent) === "resolvedOptions") return;
      check(node, `Intl.${name}`, node.arguments[0]);
    };

    return {
      NewExpression: checkIntl,
      CallExpression(node) {
        const name = propertyName(node.callee);
        if (localeMethods.has(name)) check(node, `${name}()`, node.arguments[0]);
        else checkIntl(node);
      },
    };
  },
};

export default {
  meta: { name: "wintermuted-i18n" },
  rules: {
    "active-locale": activeLocale,
  },
};
