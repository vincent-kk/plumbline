import * as vscode from 'vscode';
import { changeToText } from './changeToText';
import { fire, workspace } from './fakeVscode';

/** A line and a character, both counted from 0. */
export type Place = readonly [line: number, character: number];

/** Taken before a test replaces the timers: VS Code tells of each event in a turn of its own. */
const { setImmediate: inNextTurn } = globalThis;

interface Change {
  readonly range: vscode.Range;
  readonly text: string;
}
/** A text, and the change that brings the one before it back. */
interface Step {
  readonly text: string;
  readonly back?: Change;
}

const offsetOf = (text: string, { line, character }: vscode.Position) =>
  text.split('\n').slice(0, line).join('\n').length +
  Math.min(line, 1) +
  character;

/** Gives the text after a change, and the change that takes it back. */
function applied(before: string, { range, text }: Change): Step {
  const [from, to] = [range.start, range.end].map((at) => offsetOf(before, at));
  const lines = text.split('\n');
  const line = range.start.line + lines.length - 1;
  const inLast = lines.length === 1 ? range.start.character : 0;
  const end = new vscode.Position(line, inLast + lines.at(-1)!.length);
  const back = { range: new vscode.Range(range.start, end) };
  return {
    text: before.slice(0, from) + text + before.slice(to),
    back: { ...back, text: before.slice(from, to) },
  };
}

/**
 * A file that is open in VS Code. A test says what is done to it; what VS Code tells then, in which order and with which
 * `isDirty`, was recorded from VS Code 1.151.1 and is the document's own knowledge. An act that was not recorded throws.
 * Positions and words are not modelled.
 */
export class FakeDocument implements vscode.TextDocument {
  readonly uri: vscode.Uri;
  readonly fileName: string;
  readonly isUntitled = false;
  readonly eol = 1;
  /** What `undo` goes back through; the last one is the text of now. */
  private steps: Step[];
  private saved: Step;
  private now = { isClosed: false, isDirty: false, languageId: 'plaintext' };
  private revision = 1;

  /**
   * @param at - The path of a file, or the address of a document that VS Code asked an extension for, to which only
   *   opening and closing can happen.
   * @param encoding - By the name that VS Code gives it.
   */
  constructor(
    at: string | vscode.Uri,
    text: string,
    readonly encoding = 'utf8',
  ) {
    this.uri = typeof at === 'string' ? vscode.Uri.file(at) : at;
    this.fileName = this.uri.path;
    this.saved = { text };
    this.steps = [this.saved];
  }

  get version(): number {
    return this.revision;
  }
  get isDirty(): boolean {
    return this.now.isDirty;
  }
  get isClosed(): boolean {
    return this.now.isClosed;
  }
  get languageId(): string {
    return this.now.languageId;
  }

  /** Writes a text in the place of what stands between two places, as a person or another extension does. */
  async type(text: string, from: Place, to: Place = from): Promise<void> {
    const change = { range: new vscode.Range(...from, ...to), text };
    this.steps.push(applied(this.getText(), change));
    await this.changed(change);
  }

  /** Takes the last change back, also one from before a save. */
  async undo(): Promise<void> {
    const { back } = this.steps.at(-1)!;
    if (back === undefined) {
      throw new Error('there is nothing to undo');
    }
    this.steps.pop();
    await this.changed(back);
  }

  /** Saves it, also when nothing is to be saved. */
  async save(): Promise<boolean> {
    const wasDirty = this.now.isDirty;
    this.saved = this.steps.at(-1)!;
    this.now.isDirty = false;
    await this.tell([]);
    if (wasDirty) {
      await this.tell([]);
    }
    await this.fire('saveDocument', this);
    return true;
  }

  /** Runs `Revert File`, which does nothing to a clean file. */
  async revert(): Promise<void> {
    const text = this.getText();
    if (!this.now.isDirty) {
      return;
    }
    if (text === this.saved.text) {
      throw new Error('a revert to the same text was not recorded');
    }
    // What an undo does then was not recorded either.
    this.saved = { text: this.saved.text };
    this.steps = [this.saved];
    this.revision += 1;
    this.now.isDirty = false;
    await this.tell([changeToText(text, this.saved.text)]);
    await this.tell([]);
  }

  /** Has another program write the file, which VS Code reads again unless the document is dirty. */
  async overwrite(text: string): Promise<void> {
    const before = this.getText();
    this.saved = { text };
    if (this.now.isDirty) {
      return;
    }
    this.steps = [this.saved];
    if (before === text) {
      return;
    }
    this.revision += 1;
    await this.tell([changeToText(before, text)]);
  }

  /** Opens it where no editor shows it. */
  async open(): Promise<void> {
    if (workspace.textDocuments.includes(this)) {
      throw new Error('VS Code opens no document twice');
    }
    this.now.isClosed = false;
    workspace.textDocuments.push(this);
    await this.fire('openDocument', this);
  }

  /** Closes its last tab, without saving. */
  async close(): Promise<void> {
    await this.revert();
    this.now.isClosed = true;
    workspace.textDocuments = workspace.textDocuments.filter(
      (one) => one !== this,
    );
    await this.fire('closeDocument', this);
  }

  /** Chooses another language, for which VS Code closes the document and opens it again. */
  async chooseLanguage(languageId: string): Promise<void> {
    this.now.languageId = languageId;
    await this.fire('closeDocument', this);
    await this.fire('openDocument', this);
  }

  /** Tells of a new text, and only then that it is another than the saved one, or the saved one again. */
  private async changed(change: Change): Promise<void> {
    this.revision += 1;
    await this.tell([change]);
    const isDirty = this.steps.at(-1) !== this.saved;
    if (isDirty !== this.now.isDirty) {
      this.now.isDirty = isDirty;
      await this.tell([]);
    }
  }
  private tell(contentChanges: readonly Change[]): Promise<void> {
    return this.fire('changeDocument', { document: this, contentChanges });
  }
  private async fire(name: string, event: unknown): Promise<void> {
    fire(name, event);
    await new Promise<void>((done) => inNextTurn(done));
  }

  get lineCount(): number {
    return this.getText().split('\n').length;
  }
  getText(): string {
    return this.steps.at(-1)?.text ?? '';
  }
  lineAt(at: number | vscode.Position): vscode.TextLine {
    const lineNumber = typeof at === 'number' ? at : at.line;
    const text = this.getText().split('\n')[lineNumber] ?? '';
    const range = new vscode.Range(lineNumber, 0, lineNumber, text.length);
    return {
      lineNumber,
      text,
      range,
      rangeIncludingLineBreak: range,
      firstNonWhitespaceCharacterIndex: text.search(/\S|$/),
      isEmptyOrWhitespace: text.trim() === '',
    };
  }
  offsetAt(): number {
    throw new Error('not modelled');
  }
  positionAt(): vscode.Position {
    throw new Error('not modelled');
  }
  getWordRangeAtPosition(): undefined {
    return undefined;
  }
  validateRange(range: vscode.Range): vscode.Range {
    return range;
  }
  validatePosition(position: vscode.Position): vscode.Position {
    return position;
  }
}
