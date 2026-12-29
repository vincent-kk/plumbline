import { element, icon } from '#vscode/tools/page-kit/elements';
import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { BranchRow } from '#vscode/features/graph/view/types/branchRow';

/**
 * Draws one line of the list of branches. Its mark is there all the time and is seen only while the line is chosen, so that no name
 * moves by a press. The remotes that have a local branch at the same commit stand beside its name, as in the graph.
 * @param row - Missing for the line that stands for all branches.
 */
export function drawChoice(
  row: BranchRow | undefined,
  onPress: () => void,
): HTMLElement {
  const {
    id = '',
    joined = [],
    kind,
    name = BAR_WORDS.allBranches,
  } = row ?? {};
  const remotes = joined.map(({ remote }) => remote).join(', ');
  const also = remotes === '' ? '' : `, ${BAR_WORDS.alsoOn} ${remotes}`;
  const current = kind === 'current' ? BAR_WORDS.currentBranch : '';
  const made = element(
    'div',
    {
      ...{ class: 'choice', role: 'option', onPress },
      title: [name, ...joined.map((one) => one.name)].join(' · '),
      label: `${name}${also}${current && `, ${current}`}`,
    },
    icon('check'),
    ...(row === undefined
      ? []
      : [icon(kind === 'remote' ? 'cloud' : 'git-branch')]),
    element('span', { class: 'name' }, name),
    ...(remotes === ''
      ? []
      : [
          element(
            'span',
            { class: 'on' },
            icon('cloud'),
            element('span', {}, remotes),
          ),
        ]),
    ...(current === '' ? [] : [element('span', { class: 'is' }, current)]),
  );
  // The field names the marked line by it, and the line is found again by it after others have come.
  made.id = `choice:${id}`;
  return made;
}
