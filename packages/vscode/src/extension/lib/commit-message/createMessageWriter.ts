import * as vscode from 'vscode';
import type { GitRunner } from '@plumbline/core/tools/git';
import type { TextModel } from '@plumbline/core/tools/text-model';
import { writeCommitMessage } from '@plumbline/core/features/commit-message';
import {
  KEY_PLACE,
  MESSAGE_SETTINGS,
  MESSAGE_TEXT,
  PROVIDER,
  PROVIDER_NAME,
  WRITING_CONTEXT_KEY,
} from '../../constants/commitMessage';
import { SETTINGS_SECTION } from '../../constants/settings';
import type { GitApi } from '../../types/gitExtension';
import { readMessageSettings } from '../settings/readMessageSettings';
import type { KeyStore } from './choose/askKey';
import { chooseModel } from './chooseModel';
import { chooseRepository } from './chooseRepository';
import { failureText } from './failureText';
import { keepModel } from './keepModel';
import { isWriter, type ModelSettings, type Writer } from './modelOf';
import { tell } from './tell';

/** What the commands for commit messages do. */
export interface MessageWriter extends vscode.Disposable {
  /** Asks who writes the messages, and keeps it. */
  choose(): Promise<void>;
  /**
   * Has a message written and puts it into the box of the repository.
   * @param from - What VS Code gave to the command.
   */
  write(from: unknown): Promise<void>;
  /** Ends the writing. The box stays as it is. */
  stop(): void;
}

/** What it is made with. */
export interface MessageWriterParts {
  readonly runner: GitRunner;
  /** Gives VS Code's own Git extension; nothing while it is turned off. */
  readonly openGit: () => Promise<GitApi | undefined>;
  readonly modelOf: (writer: Writer, settings: ModelSettings) => TextModel;
  /** Where the API keys are. */
  readonly secrets: KeyStore;
  /** Hears of how many files a message was written from their names alone, and of how many from a part. */
  readonly onWithheld: (namesOnly: number, shortened: number) => void;
}

/** The failures after which another choice helps. */
const CHOICES: readonly string[] = [
  ...['key-refused', 'unknown-model', 'refused-effort'],
];

/** Creates it. Nothing is read or started before a command runs. */
export function createMessageWriter({
  modelOf,
  onWithheld,
  openGit,
  runner,
  secrets,
}: MessageWriterParts): MessageWriter {
  /** One message is written at a time, so that the button that stops it can mean no other. */
  let running: AbortController | undefined;
  const setRunning = (next: AbortController | undefined) => {
    running = next;
    void vscode.commands.executeCommand(
      ...(['setContext', WRITING_CONTEXT_KEY, next !== undefined] as const),
    );
  };
  // The window outlives an extension host, and would offer to stop a message that nobody writes any more.
  setRunning(undefined);
  const settingsFor = (scope?: vscode.Uri) =>
    readMessageSettings(
      vscode.workspace.getConfiguration(SETTINGS_SECTION, scope),
    );

  /** Tells whether something was chosen. */
  const choose = async (): Promise<boolean> => {
    const now = settingsFor();
    const chosen = await chooseModel(
      now.provider,
      (one, key) => modelOf(one, { ...now, ...(key && { key }) }),
      secrets,
    );
    if (chosen === undefined) {
      return false;
    }
    await keepModel(
      vscode.workspace.getConfiguration(SETTINGS_SECTION),
      chosen,
    );
    const { provider } = chosen;
    if (now.provider === PROVIDER.off && isWriter(provider)) {
      // The button was not there before. Nobody waits for the message to be closed.
      void tell(`${PROVIDER_NAME[provider]} ${MESSAGE_TEXT.writesNow}`);
    }
    return true;
  };

  /** Reads the settings with the key of the one who writes; nothing while nobody does or the key is missing. */
  const readyFor = async (scope: vscode.Uri) => {
    const { provider, ...settings } = settingsFor(scope);
    const place = KEY_PLACE[provider];
    // A key that cannot be read is asked for, and that tells the user why.
    const key =
      place &&
      (await Promise.resolve(secrets.get(place)).catch(() => undefined));
    return !isWriter(provider) || (place && !key)
      ? undefined
      : { ...settings, provider, ...(key && { key }) };
  };

  const write = async (from: unknown) => {
    if (running !== undefined) {
      return;
    }
    const git = await openGit();
    if (git === undefined) {
      await tell(MESSAGE_TEXT.noGit);
      return;
    }
    const repository = await chooseRepository(git, from);
    if (repository === undefined) {
      if (git.repositories.length === 0) {
        await tell(MESSAGE_TEXT.noRepository);
      }
      return;
    }
    const { inputBox, rootUri } = repository;
    let settings = await readyFor(rootUri);
    if (settings === undefined) {
      // Who goes away sends nothing, also when the settings name somebody and the key is there by now.
      settings = (await choose()) ? await readyFor(rootUri) : undefined;
    }
    // Another press can have come while the user was asked.
    if (settings === undefined || running !== undefined) {
      return;
    }
    const { effort, key, model, provider, ...asked } = settings;
    const own = new AbortController();
    const hint = inputBox.value;
    setRunning(own);
    let end;
    try {
      const writer = modelOf(provider, {
        ...{ paths: asked.paths, ...(key && { key }) },
      });
      end = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.SourceControl },
        () =>
          writeCommitMessage(
            {
              runner,
              write: async (question, signal) => {
                // git and the list of models can take long, and the user can have decided otherwise meanwhile.
                const isWanted = async () => {
                  const now = await readyFor(rootUri);
                  return now?.provider === provider && now.key === key;
                };
                if (!(await isWanted())) {
                  return { ok: false, error: { kind: 'cancelled' } } as const;
                }
                return writer.write(
                  {
                    ...{ ...question, isWanted },
                    ...(model !== undefined && { model }),
                    ...(effort !== undefined && { effort }),
                  },
                  signal,
                );
              },
            },
            { wt: { root: rootUri.fsPath }, hint, settings: asked },
            own.signal,
          ),
      );
    } finally {
      setRunning(undefined);
    }
    if (!end.ok) {
      const reason = failureText(end.error, provider);
      const isMissing = end.error.kind === 'not-found';
      const isChoice = CHOICES.includes(end.error.kind);
      const { chooseAgain, openSettings } = MESSAGE_TEXT;
      const act = isChoice ? chooseAgain : isMissing ? openSettings : undefined;
      if (reason !== undefined && (await tell(reason, act))) {
        await (isChoice
          ? choose()
          : vscode.commands.executeCommand(
              ...(['workbench.action.openSettings', MESSAGE_SETTINGS] as const),
            ));
      }
      return;
    }
    const { isOutdated, message, namesOnly, shortened } = end.value;
    if (namesOnly.length + shortened.length > 0) {
      onWithheld(namesOnly.length, shortened.length);
    }
    const { meanwhile, outdated, useIt } = MESSAGE_TEXT;
    // A message that is in the box needs no word: undo in the box gives back what stood there.
    if (
      (!isOutdated && inputBox.value === hint) ||
      (await tell(isOutdated ? outdated : meanwhile, useIt))
    ) {
      inputBox.value = message;
    }
  };

  return {
    choose: async () => void (await choose()),
    write,
    stop: () => running?.abort(),
    dispose: () => running?.abort(),
  };
}
