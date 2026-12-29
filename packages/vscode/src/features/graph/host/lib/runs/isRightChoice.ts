import type {
  OperationName,
  Preview,
} from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '../../types/pageInput';
import { CHOICE_CAUSES } from './choiceCauses';

/**
 * Tells whether a choice agrees only to what the facts of its preview told. A page that agrees to more
 * asked nobody about it.
 */
export function isRightChoice<N extends OperationName>(
  { facts, operation }: Pick<Preview<N>, 'facts' | 'operation'>,
  choice: PageChoices[N],
): boolean {
  const chosen = new Map(Object.entries(choice));
  const causes = Object.entries<boolean>(CHOICE_CAUSES[operation](facts));
  return causes.every(([name, isTold]) => isTold || !chosen.get(name));
}
