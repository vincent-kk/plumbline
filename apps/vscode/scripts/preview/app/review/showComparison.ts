import * as vscode from 'vscode';
import type { CommentVerdict } from '@plumbline/core/src/features/pull-request/diff/types/commentVerdict';
import { createDimming } from '#vscode/features/pull-request/host/lib/dimming/createDimming';
import { createFileWay } from '#vscode/features/pull-request/host/lib/open/createFileWay';
import { createStripped } from '#vscode/features/pull-request/host/lib/stripped/createStripped';
import { withoutComments } from './answers/withoutComments';
import { SAMPLE } from './sample';

const SCHEME = 'plumbline-made-up';

/** A comparison of a pull request on the stage. */
export interface ShownComparison extends vscode.Disposable {
  /** What `Compare Code Only, Without Comments` runs. */
  readonly strip: () => Promise<void>;
  /** What `Compare With Comments` runs. */
  readonly back: () => Promise<void>;
}

/**
 * Opens the sample as a row of the reviewer does, after another row was pressed in between. The dimming is the
 * product's own, over a made-up judgement.
 */
export async function showComparison(): Promise<ShownComparison> {
  const provider = vscode.workspace.registerTextDocumentContentProvider(
    SCHEME,
    {
      provideTextDocumentContent: ({ query }) =>
        query === 'before' ? SAMPLE.before : SAMPLE.after,
    },
  );
  const sidesOf = (path: string) =>
    ['before', 'after'].map((query) =>
      vscode.Uri.from({ scheme: SCHEME, path, query }),
    ) as [vscode.Uri, vscode.Uri];
  const [left, right] = sidesOf(`/${SAMPLE.path}`);
  const [dimming, stripped] = [
    createDimming(),
    createStripped(createFileWay()),
  ];
  const span = 'b2b2b2b ↔ a7a7a7a';
  const show = (...[before, after]: readonly [vscode.Uri, vscode.Uri]) =>
    vscode.commands.executeCommand(
      'vscode.diff',
      ...[before, after, `${SAMPLE.path} (${span})`],
      { preview: true },
    );
  const pair = { left: String(left), right: String(right) };
  const isHead = (text: string) => text === SAMPLE.after;
  const verdict: CommentVerdict = { ...SAMPLE.verdict, isHead };
  const press = async (): Promise<void> => {
    await show(left, right);
    await dimming.follow(pair, async () => verdict);
    stripped.offer(pair, {
      ...{ path: SAMPLE.path, span, back: press, onMade: () => undefined },
      read: async () => ({
        kind: 'stripped',
        base: withoutComments(SAMPLE.before).text,
        head: withoutComments(SAMPLE.after).text,
        ...{ baseLines: [], headLines: [], isWhole: false },
      }),
    });
  };
  await press();
  // Another row and this one again, as quick as they can be pressed.
  const other = show(...sidesOf('/src/other.ts'));
  await press();
  await other;
  return {
    strip: stripped.open,
    back: stripped.back,
    dispose: () =>
      [provider, dimming, stripped].forEach((one) => one.dispose()),
  };
}
