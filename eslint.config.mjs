import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';
import * as fs from 'node:fs';
import { builtinModules } from 'node:module';

/** A path that climbs three folders or more hides where it goes; the names in the package.json of each package say it. */
const DEEP = {
  regex: String.raw`^(\.\./){2}\.\.(/|$)`,
  message:
    'Use a name of the package.json, such as #vscode/ or @plumbline/tools/.',
};
/** The bundler finds the file, and a folder means its entry point, so the ending says nothing. */
const ENDING = {
  regex: String.raw`^(\.|#|@plumbline/).*(/index(\.js)?|\.js)$`,
  message: 'Leave out the ending, and `index` with it.',
};
/** What no file does, the scripts Node runs by themselves included. */
const ANYWHERE = [
  DEEP,
  {
    regex: String.raw`^(\.\./)+(src|apps|packages)(/|$)`,
    message: DEEP.message,
  },
];
const TESTS = {
  regex: String.raw`^(#\w+/__tests__|@plumbline/\w+/src)(/|$)`,
  message:
    'Product code uses neither tests nor what the package.json of the other package does not list.',
};
const EXTENSION = {
  regex: '^#vscode/extension(/|$)',
  message:
    'Only src/extension knows both tools and features; pass in what is needed.',
};
const FEATURES = {
  regex: String.raw`^(#\w+|@plumbline)/features/`,
  message: 'A tool knows no feature; pass in what is needed.',
};
/** packages/tools/src/INTENT.md: whoever uses the tools comes from outside, and they know none of them. */
const OUTSIDE_TOOLS = {
  regex: '^(vscode$|plumbline(-cli)?(/|$)|@plumbline/|#(features|vscode|cli)/)',
  message:
    'The tools know neither an editor nor who uses them; pass in what is needed.',
};
/** packages/features/src/INTENT.md: they stand on the tools, and know no product. */
const OUTSIDE_FEATURES = {
  regex:
    '^(vscode$|plumbline(-cli)?(/|$)|@plumbline/(?!tools/)|#(tools|vscode|cli)/)',
  message:
    'A feature knows neither an editor nor a product; pass in what is needed.',
};
const OTHER_PRODUCT = {
  regex: '^plumbline(-cli)?(/|$)',
  message:
    'The products do not know each other; what both need goes to packages.',
};

/** apps/vscode/src/features/blame/DETAIL.md: the preview draws the lenses in a browser, and the pages always run in one. */
const NODE = {
  regex: `^(node:|(${builtinModules.join('|')})(/|$))`,
  message: 'This runs in a browser too; pass in what is needed.',
};
const WITHOUT_NODE = [
  '#tools/safe-text',
  '#vscode/features/blame',
  '#vscode/features/code-lens',
  '#vscode/features/commit-details',
  '#vscode/tools/time-words',
  '#vscode/tools/author-pictures',
  '#vscode/tools/pull-words',
  '#vscode/tools/commit-facts',
  '#vscode/tools/commit-acts',
  '#vscode/tools/revisions',
  '#vscode/tools/page-kit',
  '#vscode/tools/page-messages',
  '#vscode/features/graph/view',
  '#vscode/features/pull-request/view',
];

/** apps/vscode/src/INTENT.md: a tool uses `vscode` only if its own INTENT.md says so. */
const VSCODE = {
  regex: '^vscode$',
  message:
    'This tool runs without an editor; pass in what is needed, or let its INTENT.md say why not.',
};
/** What a tool may not take of `vscode`, where that is less than all of it. */
const VSCODE_OF_TOOL = {
  // apps/vscode/src/tools/revisions/INTENT.md: documents and comparisons exist only there.
  revisions: [],
  // apps/vscode/src/tools/commit-acts/INTENT.md: opening, copying and telling exist only there.
  'commit-acts': [],
};

/**
 * What product code may take from another module of its package besides its entry point. The document of the
 * module that is reached into gives the reason. What a package gives to others is listed in its package.json.
 */
const OPEN_PATHS = [
  // packages/tools/src/blame-engine/history/INTENT.md: an entry point of its own.
  '#tools/blame-engine/history',
  // packages/tools/src/git/DETAIL.md, "Boundary Exemptions".
  '#tools/git/constants/unusableGit',
  // tools/page-kit/elements/INTENT.md: an entry point of its own.
  '#vscode/tools/page-kit/elements',
  // features/commit-details/piece/INTENT.md: an entry point of its own.
  '#vscode/features/commit-details/piece',
];

/**
 * apps/vscode/src/INTENT.md: a product of several parts has one entry point for the others. Its parts are modules to each
 * other: they use the entry points among them, and what `open` names besides. The document of the part that is reached into
 * gives the reason. The parts that need no editor are in packages/features, under the same name.
 */
const PRODUCTS = {
  features: {
    graph: { parts: ['data', 'actions'], open: [] },
    'pull-request': { parts: ['diff'], open: [] },
  },
  vscode: {
    graph: {
      parts: ['host', 'view'],
      open: ['host/lib/search/patternOf', 'host/lib/session/unfiltered'],
    },
    'pull-request': { parts: ['host', 'view'], open: [] },
  },
};
/** The parts of a product in packages/features are for the same product in the extension, and for nobody else. */
const partsOfOthers = (own) => ({
  regex: String.raw`^@plumbline/features/(?!${own}/)`,
  message:
    'The parts of a product are for that product alone. What two products need goes to tools/.',
});
/** The data of the graph is a matter of the graph; src/extension joins what the products give out. */
const GRAPH_DATA = {
  regex: '^@plumbline/features/graph/data(/|$)',
  message: 'Use the graph by its entry point.',
};

/** The packages that are nothing but modules of one kind. The extension has both kinds, each in a folder of its name. */
const OF_ONE_KIND = ['tools', 'features'];
const folderOf = (home) =>
  `${OF_ONE_KIND.includes(home) ? 'packages' : 'apps'}/${home}`;
/** The way from `src` to the modules of a kind, with a slash at its end when there is one. */
const wayTo = (home, kind) => (OF_ONE_KIND.includes(home) ? '' : `${kind}/`);

const restrict = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

/** What no file of a package may take, its tests included. */
const NEVER = {
  tools: [OUTSIDE_TOOLS],
  features: [OUTSIDE_FEATURES],
  vscode: [OTHER_PRODUCT],
};
/** apps/cli/src/INTENT.md: it runs in a terminal, and needs nothing of the extension. */
const OUTSIDE_CLI = {
  regex: '^(vscode|plumbline|@plumbline/features)(/|$)',
  message:
    'The command-line tool runs without an editor, and uses the tools alone.',
};

/**
 * The rules of one module: `folder` below `src` of the package `home`, `forbidden` what its product code may not take, and `own`
 * what else it may use of its product.
 */
const moduleRules = (home, folder, forbidden, own = []) => {
  const alias = `#${home}/${folder}`;
  const open = [...OPEN_PATHS, ...own].join('|');
  const never = NEVER[home];
  const product = [
    TESTS,
    ...forbidden,
    {
      regex: String.raw`^(?!${alias}/|(?:${open})$)#${home}/${wayTo(home, '(tools|features)')}[\w-]+/`,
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
    const files = [`${folderOf(home)}/src/${folder}/${below}.ts`];
    const leaving = {
      regex,
      message: `${DEEP.message} Another module is always reached by its name.`,
    };
    return [
      restrict(files, [ENDING, leaving, ...never]),
      restrict(
        files,
        [ENDING, leaving, ...never, ...product],
        ['**/__tests__/**'],
      ),
    ];
  });
};

const nodeless = (home, folder) =>
  WITHOUT_NODE.includes(`#${home}/${folder}`) ? [NODE] : [];
const modulesIn = (home, kind, forbiddenOf) =>
  fs
    .readdirSync(
      new URL(`${folderOf(home)}/src/${wayTo(home, kind)}`, import.meta.url),
      { withFileTypes: true },
    )
    .filter((entry) => entry.isDirectory() && entry.name !== '__tests__')
    .flatMap(({ name }) =>
      moduleRules(home, `${wayTo(home, kind)}${name}`, [
        ...forbiddenOf(name),
        ...nodeless(home, `${wayTo(home, kind)}${name}`),
      ]),
    );

/** The rules of the parts of a product, which replace those of the product for their files. */
const partsIn = (home, name, { open, parts }) => {
  const product = `${wayTo(home, 'features')}${name}`;
  return parts.flatMap((part) =>
    moduleRules(
      home,
      `${product}/${part}`,
      [
        EXTENSION,
        partsOfOthers(name),
        {
          regex: `^#${home}/${product}$`,
          message: 'Inside a product, import the part itself.',
        },
        ...nodeless(home, `${product}/${part}`),
      ],
      [...parts, ...open].map((one) => `#${home}/${product}/${one}`),
    ),
  );
};

const HOVER = 'apps/vscode/src/features/blame/lib/hover';
const GATES =
  'A text becomes Markup only in lib/hover/markup/gates; use escapeText.';
/** apps/vscode/src/features/blame/DETAIL.md: a text of somebody else has one way into the hover. */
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

const COMMIT_DETAILS = 'apps/vscode/src/features/commit-details';
const SAFE_TEXT = 'packages/tools/src/safe-text';
/** apps/vscode/src/features/graph/host/DETAIL.md: its page gets pieces of HTML as that of `Commit Details` does. */
const GRAPH_HOST = 'apps/vscode/src/features/graph/host';
/** apps/vscode/src/features/pull-request/host/DETAIL.md: its page is told by messages, and never gets HTML that it takes as it is. */
const PR_REVIEW = 'apps/vscode/src/features/pull-request/host';
/** The looks of the two pages and what they share, which are written in the code itself. */
const PAGE_STYLES = [
  'apps/vscode/src/features/{graph,pull-request}/view/constants/*Style.ts',
  'apps/vscode/src/tools/page-kit/constants/*Style.ts',
  'apps/vscode/src/tools/page-kit/lib/colorRules.ts',
];
const HTML_GATES =
  'A text becomes Html only in packages/tools/src/safe-text/lib/gates; use escapeHtml.';
/** packages/tools/src/safe-text/DETAIL.md: a text of somebody else has one way into the page. */
const NO_HTML_CAST = {
  selector:
    ':matches(TSAsExpression, TSTypeAssertion) TSTypeReference[typeName.name="Html"]',
  message: HTML_GATES,
};
const NO_HTML_IMPORT = {
  // What counts, cuts or names a text for the user makes no `Html`.
  selector:
    'ImportDeclaration[source.value=/types\\/html$/], ImportDeclaration[source.value=/^(#tools|@plumbline\\/tools)\\/safe-text$/] > ImportSpecifier:not([imported.name=/^(ELLIPSIS|WIDE|cleanName|cleanText|columnsOf|cutBeforeNumber|cutColumns|errorName|escapeIcons|keepIconSpace|messageText|shownText|statusLine|upTo)$/])',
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
  { ignores: ['**/.vscode-test', '**/out', '**/dist'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      '@stylistic': stylistic,
    },
    rules: {
      curly: ['warn', 'multi-line'],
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
    ['apps/**/*.ts', 'packages/**/*.ts', 'scripts/**/*.ts'],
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
    ['apps/vscode/scripts/preview/app/graph/host/attachPage.ts'],
    [NO_CAST, NO_IMPORT, NO_MARKDOWN],
  ),
  forbid(['**/__tests__/**/*.ts'], [NO_CAST, NO_HTML_CAST]),
  restrict(['**/*.mjs'], ANYWHERE),
  restrict(['**/*.ts'], [ENDING, ...ANYWHERE]),
  ...modulesIn('tools', 'tools', () => []),
  ...modulesIn('features', 'features', () => []),
  // The tests of a whole package, which are in none of its modules.
  ...['tools', 'features'].map((home) =>
    restrict(
      [`${folderOf(home)}/src/__tests__/**/*.ts`],
      [ENDING, ...ANYWHERE, ...NEVER[home]],
    ),
  ),
  ...modulesIn('vscode', 'tools', (name) => [
    ...[FEATURES, EXTENSION],
    ...(VSCODE_OF_TOOL[name] ?? [VSCODE]),
  ]),
  ...modulesIn('vscode', 'features', (name) => [
    EXTENSION,
    partsOfOthers(name),
  ]),
  ...Object.entries(PRODUCTS).flatMap(([home, products]) =>
    Object.entries(products).flatMap(([name, one]) => partsIn(home, name, one)),
  ),
  ...moduleRules('vscode', 'extension', [GRAPH_DATA]),
  restrict(['apps/cli/**/*.ts'], [ENDING, ...ANYWHERE, OUTSIDE_CLI]),
  restrict(
    ['apps/cli/src/**/*.ts'],
    [ENDING, ...ANYWHERE, OUTSIDE_CLI, TESTS],
    ['**/__tests__/**'],
  ),
);
