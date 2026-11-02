const stylistic = require('@stylistic/eslint-plugin');
const expoConfig = require('eslint-config-expo/flat');
const perfectionist = require('eslint-plugin-perfectionist');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');
const { defineConfig } = require('eslint/config');

const noEnums = {
  selector: 'TSEnumDeclaration',
  message:
    'Use a string union, or an `as const` object with a union derived from it (see OFFLINE_STATUS in src/types/patient.ts), instead of an enum.',
};

const ROUTES_MESSAGE = 'Use `routes` from src/navigation/routes.ts instead of a hard-coded path.';

// Numbers too (`fontWeight: 600`), and either branch of a ternary, but not its condition
const FONT_WEIGHT_MESSAGE = 'Use `FontWeight` from @/constants/theme instead of a literal font weight.';
const noFontWeightLiterals = [
  { selector: "Property[key.name='fontWeight'] > Literal", message: FONT_WEIGHT_MESSAGE },
  {
    selector:
      "Property[key.name='fontWeight'] > ConditionalExpression > :matches(Literal.consequent, Literal.alternate)",
    message: FONT_WEIGHT_MESSAGE,
  },
];

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    plugins: { '@stylistic': stylistic, perfectionist },
    rules: {
      // Imports in three blocks (packages, `@/`, relative), each alphabetical with `import type` among the others.
      // Side-effect imports (`@/polyfills/crypto` before `crypto-js`, `@/navigation/router-guard`, `expo-router/entry`)
      // stay where they are: perfectionist doesn't move them, and the imports around them sort into the other slots.
      'perfectionist/sort-imports': [
        'error',
        {
          groups: [
            ['value-builtin', 'type-builtin', 'value-external', 'type-external'],
            ['value-internal', 'type-internal'],
            ['value-parent', 'type-parent', 'value-sibling', 'type-sibling', 'value-index', 'type-index'],
            'unknown',
          ],
          internalPattern: ['^@/.+'],
        },
      ],
      'perfectionist/sort-named-imports': 'error',
      'perfectionist/sort-named-exports': 'error',
      'perfectionist/sort-exports': 'error',
      // `const a = 1, b = a` keeps b after a: the rule sorts around dependencies
      'perfectionist/sort-variable-declarations': 'error',
      'react-hooks/rules-of-hooks': 'error',
      // Prettier leaves blank lines alone. One after a run of declarations sets the values apart from their use
      // (consecutive declarations stay together), and one after a multi-line statement (`useEffect(...)`, a
      // dispatch with an object) or a block (`if`, `for`, `try`, a function) marks where it ends.
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: ['const', 'let'], next: '*' },
        { blankLine: 'any', prev: ['const', 'let'], next: ['const', 'let'] },
        { blankLine: 'always', prev: ['multiline-expression', 'block-like'], next: '*' },
      ],
      // `{count && <X />}` renders the 0 (and a bare string or number outside <Text> crashes React Native). The
      // fix writes a ternary; a comparison (`count > 0 &&`) or a cast (`!!name &&`, `Boolean(name) &&`) passes too.
      // Without type information a plain boolean (`isOpen && <X />`) is flagged as well.
      'react/jsx-no-leaked-render': ['error', { validStrategies: ['ternary', 'coerce'] }],
      'react/jsx-sort-props': [
        'error',
        { reservedFirst: true, shorthandFirst: true, callbacksLast: true, ignoreCase: true },
      ],
    },
  },
  // tsconfig's `erasableSyntaxOnly` rejects enums too; this rule's message says what to use instead
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      // Using a `const` / `let` before its declaration in the same scope throws (temporal dead zone). Uses inside
      // functions are allowed: a component may use `styles` declared below it, and an effect a value from a later hook.
      'no-use-before-define': 'off',
      '@typescript-eslint/no-use-before-define': [
        'error',
        { functions: false, classes: false, variables: false, typedefs: false, ignoreTypeReferences: true },
      ],
      'no-restricted-syntax': [
        'error',
        noEnums,
        ...noFontWeightLiterals,
        // Paths come from `routes` so a renamed route can't leave a stale hard-coded path behind
        {
          selector:
            "CallExpression[callee.object.name='router'][callee.property.name=/^(push|replace|navigate|dismissTo)$/] > Literal.arguments:first-child[value=/^\\//]",
          message: ROUTES_MESSAGE,
        },
        {
          selector:
            "CallExpression[callee.object.name='router'][callee.property.name=/^(push|replace|navigate|dismissTo)$/] > TemplateLiteral.arguments:first-child[quasis.0.value.raw=/^\\//]",
          message: ROUTES_MESSAGE,
        },
        {
          selector:
            "CallExpression[callee.object.name='router'][callee.property.name=/^(push|replace|navigate|dismissTo)$/] > ObjectExpression.arguments:first-child > Property[key.name='pathname'] > Literal[value=/^\\//]",
          message: ROUTES_MESSAGE,
        },
        {
          selector: 'JSXAttribute[name.name=/^(href|redirectTo)$/] > Literal[value=/^\\//]',
          message: ROUTES_MESSAGE,
        },
        {
          selector: 'JSXAttribute[name.name=/^(href|redirectTo)$/] > JSXExpressionContainer > Literal[value=/^\\//]',
          message: ROUTES_MESSAGE,
        },
      ],
    },
  },
  // Colours come from RNE's theme (`useTheme` / `makeStyles`), and `makeStyles` from our typed wrapper
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/constants/rneui.ts', 'src/errors/error-screen.tsx', 'src/theme/make-styles.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/constants/theme',
              importNames: ['BrandColors'],
              message: "Read colours from RNE's theme: `useTheme()` or `makeStyles((theme) => ...)`.",
            },
            {
              name: '@rneui/themed',
              importNames: ['makeStyles'],
              message: "Use `makeStyles` from '@/theme/make-styles': RNE's typing widens style values to `string`.",
            },
          ],
        },
      ],
    },
  },
  // The routes module defines the paths, so it may use literals
  {
    files: ['src/navigation/routes.ts'],
    rules: {
      'no-restricted-syntax': ['error', noEnums, ...noFontWeightLiterals],
    },
  },
  {
    ignores: ['dist/*', '.expo/*', 'expo-env.d.ts'],
  },
]);
