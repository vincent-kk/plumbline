import { element, icon } from '#vscode/tools/page-kit/elements';
import { formatShortAge } from '#vscode/tools/time-words';
import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import type { CommitRow } from '../../types/told';
import { counted } from '../words/counted';
import { shortId } from '#vscode/tools/commit-facts';
import type { FillList } from './createRowsInSight';
import { partSash } from './partSash';
import { pickCommit } from './pickCommit';
import { sectionHead } from './sectionHead';

/** Draws one line: a commit, or all of them together, which is the first one and picked at the beginning. */
const drawLine = (
  commit: CommitRow | undefined,
  isPicked: boolean,
  reviewing: Reviewing,
) => {
  const { now, pull } = reviewing;
  const files = counted(pull.about.files, TEXTS.counted.file);
  const age = commit && formatShortAge(now(), commit.at);
  const made = element(
    'div',
    {
      class: `row commit${isPicked ? ' picked' : ''}`,
      role: 'option',
      title: commit
        ? [commit.title, shortId(commit.id), commit.author, age].join(' · ')
        : `${TEXTS.allTitle} · ${files}`,
      onPress: () => pickCommit(commit?.id ?? '', reviewing),
    },
    icon(commit ? 'git-commit' : 'diff-multiple'),
    element('span', { class: 'cut grow' }, commit?.title ?? TEXTS.allChanges),
    element('span', { class: 'quiet end' }, age ?? files),
  );
  made.setAttribute('aria-selected', String(isPicked));
  return made;
};

/**
 * Draws the commits above the files, which are those of the picked one, the newest first. The list has room for a few
 * lines and scrolls in itself, so that many commits do not push the files away; folded, its head says which is picked.
 */
export function drawCommits(
  reviewing: Reviewing,
  fill: FillList,
): readonly HTMLElement[] {
  const { model, pull, redraw, shape } = reviewing;
  const picked = pull.commits.find(({ id }) => id === model.of);
  const name = picked
    ? `${shortId(picked.id)} ${picked.title}`
    : TEXTS.allChanges;
  const head = sectionHead(
    TEXTS.commits,
    shape.isCommitsFolded,
    () => {
      shape.isCommitsFolded = !shape.isCommitsFolded;
      redraw();
    },
    ...(shape.isCommitsFolded
      ? [element('span', { class: 'about cut' }, `· ${name}`)]
      : []),
    element('span', { class: 'end' }, String(pull.commits.length)),
  );
  if (shape.isCommitsFolded) {
    return [head];
  }
  const space = element('div', { class: 'space', role: 'presentation' });
  const list = element(
    'div',
    { class: 'commits part', role: 'listbox', label: TEXTS.commits },
    space,
  );
  const lines = [undefined, ...pull.commits.toReversed()];
  fill(
    'commits',
    space,
    lines.map((one, at) => {
      const isPicked = model.of === (one?.id ?? '');
      return {
        ...{ key: `commit ${one?.id ?? ''}`, level: 0, isPicked },
        ...{ place: at + 1, among: lines.length },
        draw: () => drawLine(one, isPicked, reviewing),
      };
    }),
  );
  return [head, list, ...partSash('commits', reviewing)];
}
