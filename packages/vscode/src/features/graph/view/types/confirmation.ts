import type { AskedOperation } from './asked';

/** Something the user may choose before it is done. */
export interface Option<Choice> {
  readonly label: string;
  /** What it adds to the choice of the operation. */
  readonly choice: Choice;
  /** Chosen before, when the same is asked again; it is off else. */
  readonly isOn?: boolean;
  /** Those of one group exclude each other. */
  readonly group?: string;
  /** One of its group is needed before anything is done, as the way of a pull that no setting decides. */
  readonly isNeeded?: boolean;
}

/** A text to write. */
export interface TextField<Input> {
  readonly label: string;
  readonly value: string;
  /** Which limit of the host it has; a longer text would be dropped there without a word. */
  readonly most: 'nameMax' | 'messageMax';
  readonly isLong?: boolean;
  /** It may stay empty. */
  readonly isOptional?: boolean;
  /** Puts what was written into what the operation is asked with. */
  readonly write: (text: string) => Input;
}

/** What the user is asked before an operation, in the order in which it is said. */
export interface Confirmation<Input = unknown, Choice = unknown> {
  readonly title: string;
  /** What will be different. */
  readonly changes: readonly string[];
  readonly options: readonly Option<Choice>[];
  /** What agreeing itself chooses, which the lines have told. */
  readonly chooses?: Choice;
  readonly field?: TextField<Input>;
  /** Other ways to do it, each of which is asked about anew and can be another operation. */
  readonly ways?: readonly {
    readonly label: string;
    readonly to: AskedOperation;
    readonly isNow: boolean;
  }[];
  readonly action: string;
  /** It is hard to take back, so the button that is ready is Cancel. */
  readonly isHard?: boolean;
}
