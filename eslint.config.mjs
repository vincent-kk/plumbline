import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';
import * as fs from 'node:fs';
import { builtinModules } from 'node:module';

/** A path that climbs three folders or more hides where it goes; the aliases of tsconfig.json say it. */
const DEEP = {
  regex: String.raw`^(\.\./){2}\.\.(/|$)`,
  message:
    'Use an alias of tsconfig.json: @tools, @apps, @extension or @tests.',
};
/** The bundler finds the file, and a folder means its entry point, so the ending says nothing. */
const ENDING = {
  regex: String.raw`^(\.|@(tools|apps|extension|tests)/).*(/index(\.js)?|\.js)$`,
  message: 'Leave out the ending, and `index` with it.',
};
/** What no file does, the scripts Node runs by themselves included. */
const ANYWHERE = [
  DEEP,
  {
    regex: String.raw`^(\.\./)+src(/|$)`,
    message: 'Use an alias of tsconfig.json.',
  },
];
const TESTS = {
  regex: '^@tests(/|$)',
  message: 'Product code does not use tests.',
};
const EXTENSION = {
  regex: '^@extension(/|$)',
  message:
    'Only src/extension knows both tools and apps; pass in what is needed.',
};
const APPS = {
  regex: '^@apps/',
  message: 'A tool knows no app; pass in what is needed.',
};

/** src/apps/blame/DETAIL.md: the preview draws the lenses in a browser, and the pages always run in one. */
const NODE = {
  regex: `^(node:|(${builtinModules.join('|')})(/|$))`,
  message: 'This runs in a browser too; pass in what is needed.',
};
const WITHOUT_NODE = [
  'apps/blame',
  'apps/code-lens',
  'apps/commit-details',
  'tools/time-words',
  'tools/author-pictures',
  'tools/pull-words',
  'tools/commit-facts',
  'tools/commit-acts',
  'tools/safe-text',
  'tools/revisions',
  'tools/page-kit',
  'tools/page-messages',
  'apps/graph/view',
  'apps/pull-request/view',
];

/** src/INTENT.md: a tool uses `vscode` only if its own INTENT.md says so. */
const VSCODE = {
  regex: '^vscode$',
  message:
    'This tool runs without an editor; pass in what is needed, or let its INTENT.md say why not.',
};
/** What a tool may not take of `vscode`, where that is less than all of it. */
const VSCODE_OF_TOOL = {
  // src/tools/safe-text/INTENT.md: the scripts of the pages use it too.
  'safe-text': [{ ...VSCODE, allowTypeImports: true }],
  // src/tools/revisions/INTENT.md: documents and comparisons exist only there.
  revisions: [],
  // src/tools/commit-acts/INTENT.md: opening, copying and telling exist only there.
  'commit-acts': [],
};

/**
 * What product code may take from another module besides its entry point. The document of the
 * module that is reached into gives the reason.
 */
const OPEN_PATHS = [
  // src/tools/blame-engine/history/INTENT.md: an entry point of its own.
  '@tools/blame-engine/history',
  // src/tools/page-kit/elements/INTENT.md: an entry point of its own.
  '@tools/page-kit/elements',
  // src/tools/git/DETAIL.md, "Boundary Exemptions".
  '@tools/git/constants/unusableGit',
  // src/apps/commit-details/piece/INTENT.md: an entry point of its own.
  '@apps/commit-details/piece',
];

/**
 * src/INTENT.md: a product of several parts has one entry point for the others. Its parts are modules to each other: they use
 * the entry points among them, and what `open` names besides. The document of the part that is reached into gives the reason.
 */
const PRODUCTS = {
  graph: {
    parts: ['data', 'actions', 'host', 'view'],
    open: [
      'data/constants/rowFlag',
      'host/lib/search/patternOf',
      'host/lib/session/unfiltered',
    ],
  },
  'pull-request': { parts: ['diff', 'host', 'view'], open: [] },
};

const restrict = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

/**
 * The rules of one module: `folder` under src/, `alias` its name in an import, and `own` what else it may use of its
 * product.
 */
const moduleRules = (folder, alias, forbidden, own = []) => {
  const open = [...OPEN_PATHS, ...own].join('|');
  const product = [
    TESTS,
    ...forbidden,
    {
      regex: String.raw`^(?!${alias}/|(?:${open})$)@(tools|apps)/[\w-]+/`,
      message: 'Use the entry point of the other module.',
    },
    {
      regex: `^${alias}$`,
      message: 'Inside a module, import the file itself.',
    },
  ];
  // The number of folders between the file and its module tells which paths leave the module.
  return [
    ['*', String.raw`^\.\.(/|$)`],
    ['*/*', String.raw`^\.\./\.\.(/|$)`],
    ['*/*/**/*', DEEP.regex],
  ].flatMap(([below, regex]) => {
    const files = [`src/${folder}/${below}.ts`];
    const leaving = {
      regex,
      message: `${DEEP.message} Another module is always reached by its alias.`,
    };
    return [
      restrict(files, [ENDING, leaving]),
      restrict(files, [ENDING, leaving, ...product], ['**/__tests__/**']),
    ];
  });
};

const modulesIn = (kind, forbidden) =>
  fs
    .readdirSync(new URL(`src/${kind}`, import.meta.url))
    .flatMap((name) =>
      moduleRules(`${kind}/${name}`, `@${kind}/${name}`, [
        ...forbidden,
        ...(WITHOUT_NODE.includes(`${kind}/${name}`) ? [NODE] : []),
        ...(kind === 'tools' ? (VSCODE_OF_TOOL[name] ?? [VSCODE]) : []),
      ]),
    );

/** The rules of the parts of a product, which replace those of the product for their files. */
const partsIn = (name, { open, parts }) =>
  parts.flatMap((part) =>
    moduleRules(
      `apps/${name}/${part}`,
      `@apps/${name}/${part}`,
      [
        EXTENSION,
        {
          regex: `^@apps/${name}$`,
          message: 'Inside a product, import the part itself.',
        },
        ...(WITHOUT_NODE.includes(`apps/${name}/${part}`) ? [NODE] : []),
      ],
      [...parts, ...open].map((one) => `@apps/${name}/${one}`),
    ),
  );

const HOVER = 'src/apps/blame/lib/hover';
const GATES =
  'A text becomes Markup only in lib/hover/markup/gates; use escapeText.';
/** src/apps/blame/DETAIL.md: a text of somebody else has one way into the hover. */
const NO_CAST = {
  selector:
    ':matches(TSAsExpression, TSTypeAssertion) TSTypeReference[typeName.name="Markup"]',
  message: GATES,
};
const NO_IMPORT = {
  selector: 'ImportDeclaration[source.value=/types\\/markup$/]',
  message: 'Only the hover builds Markup.',
};
const NO_MARKDOWN = {
  selector: 'Identifier[name=/^(MarkdownString|appendMarkdown)$/]',
  message: 'Only createLineCards.ts makes a MarkdownString, of Markup.',
};
/** What would give a text the type without its name. */
const NO_WAY_ROUND = [
  'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
  'TSTypeAssertion',
  'TSTypePredicate',
  'CallExpression[callee.name="markup"]',
  'CallExpression[callee.object.name="JSON"][callee.property.name="parse"]',
].map((selector) => ({ selector, message: GATES }));

const COMMIT_DETAILS = 'src/apps/commit-details';
const SAFE_TEXT = 'src/tools/safe-text';
/** src/apps/graph/host/DETAIL.md: its page gets pieces of HTML as that of `Commit Details` does. */
const GRAPH_HOST = 'src/apps/graph/host';
/** src/apps/pull-request/host/DETAIL.md: its page is told by messages, and never gets HTML that it takes as it is. */
const PR_REVIEW = 'src/apps/pull-request/host';
/** The looks of the two pages and what they share, which are written in the code itself. */
const PAGE_STYLES = [
  'src/apps/{graph,pull-request}/view/constants/*Style.ts',
  'src/tools/page-kit/constants/*Style.ts',
  'src/tools/page-kit/lib/colorRules.ts',
];
const HTML_GATES =
  'A text becomes Html only in src/tools/safe-text/lib/gates; use escapeHtml.';
/** src/tools/safe-text/DETAIL.md: a text of somebody else has one way into the page. */
const NO_HTML_CAST = {
  selector:
    ':matches(TSAsExpression, TSTypeAssertion) TSTypeReference[typeName.name="Html"]',
  message: HTML_GATES,
};
const NO_HTML_IMPORT = {
  // What counts, cuts or names a text for the user makes no `Html`.
  selector:
    'ImportDeclaration[source.value=/types\\/html$/], ImportDeclaration[source.value="@tools/safe-text"] > ImportSpecifier:not([imported.name=/^(ELLIPSIS|WIDE|cleanName|cleanText|columnsOf|cutBeforeNumber|cutColumns|errorName|escapeIcons|keepIconSpace|messageText|shownText|statusLine|upTo)$/])',
  message: 'Only `commit-details` and the host of the graph build Html.',
};
const NO_HTML_WRITE = {
  selector:
    'AssignmentExpression[left.property.name=/^(html|innerHTML|outerHTML)$/]',
  message: 'Only writePage.ts gives a page HTML; use writePage.',
};
/** What gives a page HTML without an assignment. */
const NO_HTML_SENT = [
  'CallExpression[callee.property.name="postMessage"]',
  'CallExpression[callee.object.name="Object"][callee.property.name="assign"]',
].map((selector) => ({
  selector,
  message: 'A page gets its pieces in one place of each module.',
}));
/** What would give a text the type without its name. */
const NO_HTML_WAY_ROUND = [
  'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
  'TSTypeAssertion',
  'TSTypePredicate',
  'CallExpression[callee.name="piece"]',
  'CallExpression[callee.object.name="JSON"][callee.property.name="parse"]',
].map((selector) => ({ selector, message: HTML_GATES }));

/** Sets the ways round that these files may not take; later ones replace those before. */
const forbid = (files, rules) => ({
  files,
  rules: { 'no-restricted-syntax': ['error', ...rules] },
});

export default tseslint.config(
  { ignores: ['.vscode-test', 'out', 'dist'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      '@stylistic': stylistic,
    },
    rules: {
      curly: 'warn',
      '@stylistic/semi': ['warn', 'always'],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
        clearTimeout: 'readonly',
        setTimeout: 'readonly',
        setInterval: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        document: 'readonly',
      },
    },
  },
  forbid(
    ['src/**/*.ts', 'scripts/**/*.ts'],
    [
      ...[NO_CAST, NO_IMPORT, NO_MARKDOWN],
      ...[NO_HTML_CAST, NO_HTML_IMPORT, NO_HTML_WRITE],
    ],
  ),
  forbid(
    [`${HOVER}/**/*.ts`],
    [NO_CAST, NO_MARKDOWN, NO_HTML_IMPORT, NO_HTML_WRITE, ...NO_WAY_ROUND],
  ),
  forbid(
    [`${HOVER}/createLineCards.ts`],
    [NO_CAST, NO_HTML_IMPORT, NO_HTML_WRITE, ...NO_WAY_ROUND],
  ),
  forbid([`${HOVER}/markup/gates/*.ts`], [NO_MARKDOWN, NO_HTML_WRITE]),
  forbid(
    [
      `${COMMIT_DETAILS}/**/*.ts`,
      `${GRAPH_HOST}/**/*.ts`,
      `${PR_REVIEW}/**/*.ts`,
    ],
    [
      ...[NO_IMPORT, NO_MARKDOWN, NO_HTML_WRITE],
      ...NO_HTML_SENT,
      ...NO_HTML_WAY_ROUND,
    ],
  ),
  forbid(PAGE_STYLES, [
    NO_CAST,
    NO_IMPORT,
    NO_MARKDOWN,
    NO_HTML_CAST,
    NO_HTML_WRITE,
  ]),
  // They read what a page says, which has no type yet.
  forbid(
    [
      `${COMMIT_DETAILS}/lib/view/readPageMessage.ts`,
      `${GRAPH_HOST}/lib/messages/readOperationMessage.ts`,
      // They tie the message or the choice of one operation to that of all.
      `${GRAPH_HOST}/lib/runs/utils/operationMessage.ts`,
      `${GRAPH_HOST}/lib/session/answerBy.ts`,
    ],
    [NO_IMPORT, NO_MARKDOWN, NO_HTML_CAST, NO_HTML_WRITE, ...NO_HTML_SENT],
  ),
  forbid(
    [
      `${COMMIT_DETAILS}/lib/view/createCommitPage.ts`,
      `${GRAPH_HOST}/lib/view/createGraphTab.ts`,
      `${PR_REVIEW}/lib/view/createReviewView.ts`,
    ],
    [NO_IMPORT, NO_MARKDOWN, NO_HTML_WRITE, ...NO_HTML_WAY_ROUND],
  ),
  forbid(
    [`${SAFE_TEXT}/**/*.ts`],
    [
      ...[NO_IMPORT, NO_MARKDOWN, NO_HTML_WRITE],
      ...NO_HTML_SENT,
      ...NO_HTML_WAY_ROUND,
    ],
  ),
  forbid(
    [`${SAFE_TEXT}/lib/gates/*.ts`],
    [NO_IMPORT, NO_MARKDOWN, NO_HTML_WRITE],
  ),
  forbid(
    [`${SAFE_TEXT}/lib/write/writePage.ts`],
    [NO_IMPORT, NO_MARKDOWN, ...NO_HTML_WAY_ROUND],
  ),
  // The shell of the preview's graph, which holds no text of anybody else.
  forbid(
    ['scripts/preview/app/graph/host/attachPage.ts'],
    [NO_CAST, NO_IMPORT, NO_MARKDOWN],
  ),
  forbid(['**/__tests__/**/*.ts'], [NO_CAST, NO_HTML_CAST]),
  restrict(['**/*.mjs'], ANYWHERE),
  restrict(['**/*.ts'], [ENDING, ...ANYWHERE]),
  ...modulesIn('tools', [APPS, EXTENSION]),
  ...modulesIn('apps', [EXTENSION]),
  ...Object.entries(PRODUCTS).flatMap(([name, one]) => partsIn(name, one)),
  ...moduleRules('extension', '@extension', []),
);
