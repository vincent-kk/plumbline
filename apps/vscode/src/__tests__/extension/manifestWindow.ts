// Window check of what the manifest contributes, as VS Code read it.
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { CONTRIBUTED_COMMANDS } from './contributedCommands';

/** Checks the defaults of the settings and the commands. */
export function checkManifest(packageJSON: {
  contributes?: {
    commands?: Array<{ command: string }>;
  };
}): void {
  const settings = vscode.workspace.getConfiguration('plumbline');
  const defaults = [
    'cache.maxSizeMb',
    'cache.maxIdleDays',
    'blame.detectMovedLines',
    'blame.useIgnoreRevsFile',
    'codeLens.enabled',
    'codeLens.form',
    'fileBlame.style',
    'hover.showAuthorPicture',
  ].map((name) => settings.inspect(name)?.defaultValue);
  assert.deepEqual(
    defaults,
    [512, 90, true, true, true, 'recentChangeAndAuthors', 'bands', true],
    'the settings are not contributed with their defaults',
  );
  assert.deepEqual(
    (packageJSON.contributes?.commands ?? [])
      .map((entry) => entry.command)
      .sort(),
    CONTRIBUTED_COMMANDS,
  );
}
