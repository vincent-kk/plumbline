import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';
import type { CompareNeeds } from '#vscode/features/graph/view/types/menuNeeds';

/** Offers to pick a commit for a comparison, and to compare it with the one picked before. */
export const compareItems = (
  id: string,
  { marked, nameOf, onCompare, onMark }: CompareNeeds,
): readonly MenuItem[] => [
  ...(marked === undefined || marked === id
    ? []
    : [
        {
          label: `${BAR_WORDS.compareWith} ${nameOf(marked)}`,
          icon: 'git-compare',
          onPress: () => onCompare(id, marked),
        } as const,
      ]),
  { label: BAR_WORDS.selectForCompare, onPress: () => onMark(id) },
];
