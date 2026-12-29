import * as vscode from 'vscode';
import type { PullSlot } from './pulls/pullSlot';

/** What a lens tells of its symbol: when it changed last, or by whom. */
export type LensRole = 'time' | 'authors';

/** A lens that is filled when it is seen. */
export class SymbolLens extends vscode.CodeLens {
  constructor(
    range: vscode.Range,
    readonly uri: string,
    readonly startLine: number,
    readonly endLine: number,
    readonly role: LensRole,
    /** What the symbol is called. */
    readonly name: string,
    /** The pull request that stands behind it. */
    readonly slot?: PullSlot,
  ) {
    super(range);
  }
}
