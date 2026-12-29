import type { Confirmation } from '../../types/confirmation';
import type { QuestionNeeds } from '../../types/questionNeeds';

/** Whether a question can be agreed to. */
export interface Readiness {
  readonly isReady: boolean;
  /** Set when the text has more characters than the host takes. */
  readonly tooLong?: { readonly length: number; readonly most: number };
}

/**
 * Tells whether a question can be agreed to.
 * @param chosen - Which of its options are on, in their order.
 * @param text - What is written in its field, as it is; the host counts the spaces around it too.
 */
export function canAgree<Input, Choice>(
  { field, options }: Pick<Confirmation<Input, Choice>, 'field' | 'options'>,
  chosen: readonly boolean[],
  text: string | undefined,
  limits: QuestionNeeds<Input, Choice>['limits'],
): Readiness {
  const isAgreed = options.every(
    ({ group, isNeeded }, at) =>
      !isNeeded ||
      chosen[at] ||
      (group !== undefined &&
        options.some((one, other) => one.group === group && chosen[other])),
  );
  if (field === undefined || text === undefined) {
    return { isReady: isAgreed };
  }
  const { length } = text;
  const most = limits[field.most];
  if (length > most) {
    return { isReady: false, tooLong: { length, most } };
  }
  const isWritten = field.isOptional === true || text.trim() !== '';
  return { isReady: isAgreed && isWritten };
}
