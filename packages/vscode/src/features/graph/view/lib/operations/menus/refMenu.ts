import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { TargetKind } from '#vscode/features/graph/view/constants/menu';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';
import type { MenuNeeds } from '#vscode/features/graph/view/types/menuNeeds';
import type { RefLabel } from '#vscode/features/graph/view/types/refLabel';
import { divided } from './divided';
import { operationsOn } from './operationsOn';

const TARGETS: Readonly<Record<RefLabel['kind'], TargetKind | undefined>> = {
  ...{ current: 'current', local: 'local', elsewhere: 'local' },
  ...{ remote: 'remote', tag: 'tag', stash: 'stash', detached: undefined },
};
const BRANCH = 'Copy Branch Name';
/** What the copy of a name is called, so that it says of what the name is. */
const COPIES: Readonly<Record<RefLabel['kind'], string>> = {
  ...{ current: BRANCH, local: BRANCH, elsewhere: BRANCH, remote: BRANCH },
  ...{ tag: 'Copy Tag Name', stash: 'Copy Stash Name', detached: 'Copy Name' },
};
/** What git refuses for a branch that another worktree has. */
const NOT_ELSEWHERE: readonly OperationName[] = [
  'switch-branch',
  'delete-branch',
];
/** What needs a remote, of which a repository may have none. */
const TO_REMOTE: readonly OperationName[] = ['push-tag', 'delete-remote-tag'];

/**
 * Makes the menu of a reference.
 * @param remote - The remote that a tag goes to; empty without one.
 */
export function refMenu(
  { kind, name, ref, remote: own }: RefLabel,
  commit: string,
  remote: string,
  needs: MenuNeeds,
): readonly MenuItem[] {
  const target = TARGETS[kind];
  const copy: MenuItem = {
    ...{ label: COPIES[kind], icon: 'copy' },
    onPress: () => needs.copy(name),
  };
  if (target === undefined) {
    return [copy];
  }
  const without = [
    ...(kind === 'elsewhere' ? NOT_ELSEWHERE : []),
    ...(remote === '' ? TO_REMOTE : []),
  ];
  const at = { commit, ref, remote: own ?? remote };
  const of = operationsOn(target, at, needs, without);
  return divided(of('itself'), of('join'), [copy]);
}
