import { named } from './named';

/** What has a name in the input of an operation, whichever it is; other inputs have none of these. */
interface AnyInput {
  readonly branch?: string;
  readonly ref?: string;
  readonly remoteBranch?: string;
  readonly tag?: string;
  readonly name?: string;
}

/** Names what an operation is about: its branch or its tag; empty for one without a name. */
export const subjectOf = (input: object): string => {
  const { branch, name, ref, remoteBranch, tag }: AnyInput = input;
  const about = branch ?? ref ?? remoteBranch ?? tag ?? name;
  return about === undefined ? '' : named(about);
};
