import type * as vscode from 'vscode';

/** A repository of VS Code's own Git extension, by the part of its interface that is used here. */
export interface GitRepository {
  readonly rootUri: vscode.Uri;
  readonly inputBox: { value: string };
}

/** Version 1 of the interface that this extension gives to others. */
export interface GitApi {
  readonly repositories: readonly GitRepository[];
}

/** What it exports. */
export interface GitExtension {
  /** The user can turn it off by `git.enabled`; `getAPI` throws then. */
  readonly enabled: boolean;
  getAPI(version: 1): GitApi;
}
