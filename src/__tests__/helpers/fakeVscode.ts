// The `vscode` module of the unit tests: a test calls
// `vi.mock('vscode', () => import('./fakeVscode'))`, so the code under test
// and the test both get this module under the name `vscode`. Only what the features use at
// run time is here; the extension host's own behavior is the window tests' subject.

type Listener = (event: unknown) => unknown;

const listeners = new Map<string, Set<Listener>>();
const on = (name: string) => (listener: Listener) => {
  const set = listeners.get(name) ?? new Set();
  listeners.set(name, set.add(listener));
  return { dispose: () => set.delete(listener) };
};

/** Calls the listeners of one `onDid…` event, as VS Code does. */
export function fire(name: string, event: unknown): void {
  for (const listener of listeners.get(name) ?? []) {
    listener(event);
  }
}

export class Position {
  constructor(
    readonly line: number,
    readonly character: number,
  ) {}
  isEqual({ character, line }: Position): boolean {
    return line === this.line && character === this.character;
  }
}

export class Range {
  readonly start: Position;
  readonly end: Position;
  constructor(
    a: number | Position,
    b: number | Position,
    c?: number,
    d?: number,
  ) {
    this.start = a instanceof Position ? a : new Position(a, Number(b));
    this.end = b instanceof Position ? b : new Position(c ?? 0, d ?? 0);
  }
  get isEmpty(): boolean {
    return this.start.isEqual(this.end);
  }
}

export const TextEditorSelectionChangeKind = {
  Keyboard: 1,
  Mouse: 2,
  Command: 3,
};

export class Selection extends Range {
  get anchor(): Position {
    return this.start;
  }
  get active(): Position {
    return this.end;
  }
}

export class TabInputTextDiff {
  constructor(
    readonly original: unknown,
    readonly modified: unknown,
  ) {}
}

export class ThemeColor {
  constructor(readonly id: string) {}
}

export class CodeLens {
  constructor(readonly range: Range) {}
}

export class MarkdownString {
  supportHtml?: boolean;
  supportThemeIcons?: boolean;
  isTrusted?: unknown;
  constructor(readonly value: string) {}
}

export class Hover {
  readonly contents: readonly unknown[];
  constructor(
    content: unknown,
    readonly range?: Range,
  ) {
    this.contents = [content];
  }
}

export class ThemeIcon {
  static readonly File = new ThemeIcon('file');
  static readonly Folder = new ThemeIcon('folder');
  constructor(readonly id: string) {}
}

export class TreeItem {
  constructor(
    readonly label: string,
    readonly collapsibleState?: number,
  ) {}
}
export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };

export class FileDecoration {
  constructor(
    readonly badge?: string,
    readonly tooltip?: string,
    readonly color?: ThemeColor,
  ) {}
}

export const Disposable = {
  from: (...all: { dispose(): unknown }[]) => ({
    dispose: () => all.forEach((one) => one.dispose()),
  }),
};

export class EventEmitter {
  private readonly heard = new Set<Listener>();
  readonly event = (listener: Listener) => {
    this.heard.add(listener);
    return { dispose: () => this.heard.delete(listener) };
  };
  fire(event?: unknown): void {
    this.heard.forEach((listener) => listener(event));
  }
  dispose(): void {
    this.heard.clear();
  }
}

export const TextEditorRevealType = { InCenter: 2 };
export const ProgressLocation = {
  SourceControl: 1,
  Window: 10,
  Notification: 15,
};
export const FileType = { File: 1, SymbolicLink: 64 };
export const DecorationRangeBehavior = { ClosedClosed: 1, OpenClosed: 2 };
export const OverviewRulerLane = { Right: 4 };
export const ColorThemeKind = {
  Light: 1,
  Dark: 2,
  HighContrast: 3,
  HighContrastLight: 4,
};
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const QuickPickItemKind = { Separator: -1, Default: 0 };
export const ViewColumn = { Active: -1 };
export const Uri = {
  file: (fsPath: string) => ({
    scheme: 'file',
    fsPath,
    path: fsPath,
    toString: () => `file://${fsPath}`,
  }),
  from: (parts: { scheme: string; path: string; query: string }) => ({
    ...parts,
    toString: () => `${parts.scheme}:${parts.path}?${parts.query}`,
  }),
  parse: (text: string) => ({ toString: () => text }),
  joinPath: ({ path }: { path: string }, name: string) =>
    Uri.file(`${path}/${name}`),
};

const disposable = () => ({ dispose: () => undefined });
let decorationTypes = 0;

export const window = {
  activeColorTheme: { kind: ColorThemeKind.Dark },
  activeTextEditor: undefined as unknown,
  visibleTextEditors: [] as unknown[],
  tabGroups: {
    activeTabGroup: { activeTab: undefined as unknown, tabs: [] as unknown[] },
    all: [] as unknown[],
    close: async (_tabs: unknown, _keepsFocus?: boolean) => true,
    onDidChangeTabs: on('tabs'),
    onDidChangeTabGroups: on('tabGroups'),
  },
  createTextEditorDecorationType: (options: unknown) => {
    const type = {
      // VS Code counts them, and draws what stands at one place in the order of these names.
      key: `TextEditorDecorationType${(decorationTypes += 1)}`,
      options,
      isDisposed: false,
      dispose: () => void (type.isDisposed = true),
    };
    return type;
  },
  createTreeView: () => ({
    visible: false,
    onDidChangeVisibility: disposable,
    dispose: () => undefined,
  }),
  registerFileDecorationProvider: disposable,
  registerWebviewViewProvider: () => ({ dispose: () => undefined }),
  registerWebviewPanelSerializer: disposable,
  createWebviewPanel: () => undefined as unknown,
  createTerminal: () => ({
    show: () => undefined,
    sendText: () => undefined,
  }),
  withProgress: (
    _options: unknown,
    task: (progress: unknown, token: unknown) => unknown,
  ) => task({}, { onCancellationRequested: disposable }),
  showTextDocument: async () => undefined,
  showQuickPick: async (_items?: unknown): Promise<unknown> => undefined,
  showInputBox: async () => undefined,
  showInformationMessage: async () => undefined,
  showErrorMessage: async () => undefined,
  showWarningMessage: async (
    _text?: string,
    _options?: unknown,
  ): Promise<unknown> => undefined,
  setStatusBarMessage: disposable,
  createStatusBarItem: () => ({
    show: () => undefined,
    hide: () => undefined,
    dispose: () => undefined,
  }),
  onDidChangeTextEditorVisibleRanges: on('visibleRanges'),
  onDidChangeVisibleTextEditors: on('visibleEditors'),
  onDidChangeTextEditorViewColumn: on('viewColumn'),
  onDidChangeActiveTextEditor: on('activeEditor'),
  onDidChangeWindowState: on('windowState'),
  onDidChangeTextEditorSelection: on('selection'),
  onDidChangeActiveColorTheme: on('colorTheme'),
};

export const ConfigurationTarget = {
  Global: 1,
  Workspace: 2,
  WorkspaceFolder: 3,
};

export const workspace = {
  textDocuments: [] as unknown[],
  workspaceFolders: undefined as unknown,
  getConfiguration: (
    _section?: string,
    _scope?: { readonly path: string },
  ) => ({
    get: (_name: string, usual?: unknown): unknown => usual,
  }),
  fs: {
    stat: async () => ({ type: FileType.File }),
    readFile: async () => new Uint8Array(),
  },
  registerTextDocumentContentProvider: disposable,
  openTextDocument: async () => undefined,
  onDidChangeTextDocument: on('changeDocument'),
  onDidSaveTextDocument: on('saveDocument'),
  onDidCloseTextDocument: on('closeDocument'),
  onDidOpenTextDocument: on('openDocument'),
  onDidChangeWorkspaceFolders: on('workspaceFolders'),
  onDidChangeConfiguration: on('configuration'),
};

/** Those that bring a language with a name. */
export const extensions = {
  all: [
    { packageJSON: { name: 'without-anything' } },
    { packageJSON: { contributes: { languages: [null] } } },
    {
      packageJSON: {
        contributes: {
          languages: [
            { id: 'other', aliases: ['Other'] },
            { id: 'plaintext', extensions: ['.txt'] },
            { id: 'plaintext', aliases: [''] },
            { id: 'plaintext', aliases: ['Plain Text', 'text'] },
          ],
        },
      },
    },
  ],
};

export const languages = {
  registerCodeLensProvider: disposable,
  registerHoverProvider: disposable,
};

export const CommentMode = { Editing: 0, Preview: 1 };
export const CommentThreadState = { Unresolved: 0, Resolved: 1 };
export const CommentThreadCollapsibleState = { Collapsed: 0, Expanded: 1 };
export const comments = {
  createCommentController: (id: string, label: string) => ({
    ...{ id, label, dispose: () => undefined },
    createCommentThread: (uri: unknown, range: unknown, all: unknown) => ({
      ...{ uri, range, comments: all, dispose: () => undefined },
    }),
  }),
};

export const env = {
  shell: '/bin/zsh',
  openExternal: async () => true,
  clipboard: { writeText: async () => undefined },
};

export const commands = {
  /** A comparison opens its two documents, as in VS Code. */
  executeCommand: async (command?: string, ...args: unknown[]) => {
    if (command === 'vscode.diff') {
      workspace.textDocuments.push(
        ...args.slice(0, 2).map((uri) => ({ uri, getText: () => '' })),
      );
    }
  },
};

/** Shows these editors, the first one active, and opens their documents. */
export function showEditors(
  editors: ReadonlyArray<{ readonly document: unknown }>,
): void {
  window.visibleTextEditors = [...editors];
  window.activeTextEditor = editors[0];
  for (const { document } of editors) {
    if (!workspace.textDocuments.includes(document)) {
      workspace.textDocuments.push(document);
    }
  }
}

/** How many listeners an event has, by the name that `fire` takes. */
export const listenerCount = (name: string): number =>
  listeners.get(name)?.size ?? 0;

/** Forgets every editor, document and listener between tests. */
export function resetHost(): void {
  window.activeTextEditor = undefined;
  window.visibleTextEditors = [];
  window.tabGroups.all = [];
  window.tabGroups.activeTabGroup = { activeTab: undefined, tabs: [] };
  workspace.textDocuments = [];
  workspace.workspaceFolders = undefined;
  listeners.clear();
}
