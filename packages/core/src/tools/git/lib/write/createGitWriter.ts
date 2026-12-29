import * as fs from 'node:fs';
import type { SystemKind } from '#core/tools/platform';
import type {
  GitWriter,
  WriteEnd,
  WriteOne,
  WriteStep,
} from '../../types/gitWriter';
import { redactSecrets } from '../mask/redactSecrets';
import { writeEnvironment } from './environment/writeEnvironment';
import { buildWriteInvocation } from './invocation/buildWriteInvocation';
import { runWrite } from './process/runWrite';

/** What is told of one ended write, for a log the user reads. */
export interface WriteRecord {
  /** The command as typed, without credentials, and with the length of a message in place of its text. */
  readonly command: string;
  readonly step: WriteStep;
  readonly durationMs: number;
  readonly kind: WriteEnd['kind'];
  /** Missing unless git ended by itself. */
  readonly exitCode?: number;
}

/** Inputs of `createGitWriter`; the layer reads nothing from the process itself. */
export interface GitWriterOptions {
  /** The environment of the user, normally `process.env`. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** The system on which it runs. */
  readonly kind: SystemKind;
  /** The git executable; `git` from the search path by default. */
  readonly gitPath?: string;
  /** Asked before every hold. */
  readonly isTrusted: () => boolean;
  /** What it throws is dropped, since the write has been done by then. */
  readonly onWriteEnd?: (record: WriteRecord) => void;
}

/** One name for a folder that is reached by several, by links or in other letters. */
const sameFolder = (folder: string) => {
  try {
    return fs.realpathSync.native(folder);
  } catch {
    return folder;
  }
};

/**
 * Creates the way to change repositories. It runs git with the settings, hooks, signing and
 * sign-in of the user, as a terminal would, but never waits for an answer in a terminal or an
 * editor.
 */
export function createGitWriter(options: GitWriterOptions): GitWriter {
  const { environment, kind, gitPath = 'git', isTrusted } = options;
  const env = writeEnvironment(environment, kind);
  const held = new Set<string>();
  const tell = (record: WriteRecord) => {
    try {
      options.onWriteEnd?.(record);
    } catch {
      // The caller has to learn how the write ended, whatever a log makes of it.
    }
  };
  return {
    hold: async ({ root, commonDir }, body) => {
      if (!isTrusted()) {
        throw new TypeError('the workspace is not trusted');
      }
      const key = sameFolder(commonDir);
      if (held.has(key)) {
        return { held: false };
      }
      held.add(key);
      let running: Promise<WriteEnd> | undefined;
      let isOver = false;
      const write: WriteOne = async (call, stops) => {
        const { step, told, ...invocation } = buildWriteInvocation(call);
        if (isOver || running !== undefined) {
          throw new TypeError('the repository is not held for this write');
        }
        const started = performance.now();
        const request = {
          ...{ ...invocation, gitPath, cwd: root },
          env: { ...env, ...invocation.env },
        };
        running = runWrite(request, step, stops);
        const end = await running.finally(() => (running = undefined));
        tell({
          command: redactSecrets(['git', ...told].join(' ')),
          ...{ step, durationMs: performance.now() - started },
          kind: end.kind,
          ...(end.kind === 'exited' && { exitCode: end.exitCode }),
        });
        return end;
      };
      try {
        return { held: true, value: await body(write) };
      } finally {
        isOver = true;
        // A body that failed, or did not wait, may leave git at work in the repository.
        await running?.catch(() => undefined);
        held.delete(key);
      }
    },
  };
}
