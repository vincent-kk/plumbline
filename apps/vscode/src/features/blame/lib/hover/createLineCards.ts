import * as vscode from 'vscode';
import { isUncommitted } from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { POLICY } from '../../constants/policy';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { HoverCommands, HoverView } from '../../types/hoverCard';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { Markup } from '../../types/markup';
import { pullFacts } from '#vscode/tools/pull-words';
import { soonLookedUp } from '../pulls/soonLookedUp';
import { lineOrigin } from '@plumbline/tools/blame-engine/history';
import { messageBody } from '#vscode/tools/commit-facts';
import { groupOfLine } from '../rules/groupOfLine';
import { frameWidth } from './card/frameWidth';
import { commitCard } from './commitCard';
import { readLetters } from './readLetters';
import type { HoverReader } from './reads/createHoverReads';
import { within } from './reads/within';
import { readUncommitted } from './reads/readUncommitted';
import { uncommittedCard } from './uncommittedCard';

/** Makes a card, or nothing for a line without blame or when its names come too late. */
export type LineCards = (
  asked: AskedCard,
) => Promise<vscode.MarkdownString | undefined>;
/** A card, which nothing but this file makes. */
export type LineCard = NonNullable<Awaited<ReturnType<LineCards>>>;

/** Which card is asked for. */
export interface AskedCard {
  readonly document: vscode.TextDocument;
  /** The line, counted from 0. */
  readonly line: number;
  /** Whether it is drawn in an editor. It has all of its width there, however narrow the editor is. */
  readonly isInEditor?: boolean;
  /** Tells what of the card of a commit is open. */
  readonly viewOf: (commit: Sha) => HoverView;
  /** Called with the commit before anything is read of it. */
  readonly onCommit?: (wt: RepoWorktree, commit: Sha) => void;
}

/**
 * Makes the card of a line, which the hover and the item of the status bar show (cards `len-6`, `len-26`).
 * It answers in a limited time with what is known by then.
 * @param records - The open documents' records, by URI.
 * @param reads - Reads what git knows of a line.
 */
export function createLineCards(
  deps: Pick<
    BlameDependencies,
    | 'actionCommands'
    | 'commits'
    | 'history'
    | 'hoverSettings'
    | 'nowSeconds'
    | 'ownCommits'
    | 'pullRequests'
    | 'pullCommands'
    | 'userName'
    | 'usualLineRatio'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
  reads: HoverReader,
): LineCards {
  const { signIn, lookUp } = deps.pullCommands;
  const commands: HoverCommands = { ...deps.actionCommands, signIn, lookUp };
  return async ({ document, isInEditor, line, onCommit, viewOf }) => {
    const uri = document.uri.toString();
    const record = records.get(uri);
    const group = groupOfLine(record, document, line);
    if (record?.file === undefined || group === undefined) {
      return undefined;
    }
    const { commit } = group;
    // Of the table that has the group: another one can come while the rest is read.
    const isCloneEnd = record.cut?.has(commit) === true;
    const letters = readLetters(document, deps.usualLineRatio);
    const width = frameWidth(letters);
    const frame = {
      letters,
      leastWidth:
        isInEditor === true
          ? width
          : Math.min(PRESENTATION.hover.narrowestEm, width),
      view: viewOf(commit),
      commands,
      nowSeconds: deps.nowSeconds(),
    };
    const markdown = (card: Markup) => {
      const value = new vscode.MarkdownString(card);
      value.supportThemeIcons = true;
      value.supportHtml = true;
      value.isTrusted = { enabledCommands: Object.values(commands) };
      return value;
    };
    const target = { uri, line, commit };
    const { path, worktree } = record.file;
    const origin = lineOrigin(path, group, line + 1);
    if (isUncommitted(commit)) {
      const known = await readUncommitted(
        deps,
        reads,
        { ...record, file: record.file },
        origin,
        document.isDirty,
      );
      return markdown(uncommittedCard({ target, ...known }, frame));
    }
    onCommit?.(worktree, commit);
    const hasPrevious = group.boundary !== true;
    const started = reads.of(worktree, origin, hasPrevious);
    const [info, message, commits, change] = await Promise.all([
      within(started.info, POLICY.hoverAnswerMs),
      within(started.message, POLICY.hoverLocalReadMs),
      within(started.commits, POLICY.hoverLocalReadMs),
      within(started.change, POLICY.hoverLocalReadMs),
    ]);
    if (info === undefined) {
      return undefined;
    }
    const known = pullFacts(deps, worktree, commit);
    const trace = deps.pullRequests.mayLookUp()
      ? soonLookedUp(known.trace)
      : known.trace;
    const { repositoryUrl } = trace ?? {};
    return markdown(
      commitCard(
        {
          target,
          info,
          ...(message !== undefined && { body: messageBody(message) }),
          places: {
            commits: commits ?? new Map(),
            ...(repositoryUrl !== undefined && { repositoryUrl }),
          },
          ...(change && { change }),
          ...known,
          ...(trace && { trace }),
          hasPrevious,
          isCloneEnd,
          isIgnored: group.ignored === true,
        },
        frame,
      ),
    );
  };
}
