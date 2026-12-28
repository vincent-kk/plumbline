import type { AskedOperation } from './asked';
import type { TextField } from './confirmation';

/** What comes of a question. */
export interface QuestionNeeds<Input, Choice> {
  /** The most characters that the host takes of each kind of text. */
  readonly limits: Readonly<Record<TextField<Input>['most'], number>>;
  /** Why the last try did nothing, such as a name that is taken. */
  readonly problem?: string;
  /**
   * Called when the user agrees.
   * @param choices - What was chosen.
   * @param input - Set when a text was asked for.
   */
  readonly onAgree: (choices: readonly Choice[], input?: Input) => void;
  /**
   * Called when the user wants it done in another way. The question waits for the next one, which takes its place.
   * @param stay - To be called with the reason when there will be none, so that this one can be answered again.
   */
  readonly onWay?: (to: AskedOperation, stay: (why: string) => void) => void;
  /** Called when the user does not agree. */
  readonly onCancel?: () => void;
  /** Called once it is gone, to give the focus back. */
  readonly onClose: () => void;
}
