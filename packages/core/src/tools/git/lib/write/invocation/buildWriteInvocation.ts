import { ENGLISH } from '#core/tools/git/constants/writeEnvironment';
import type { WriteStep } from '#core/tools/git/types/gitWriter';
import type { WriteCall } from '#core/tools/git/types/writeCall';
import { WRITE_FORMS, type WriteInvocation } from './writeForms';

/** What one call runs. */
export interface BuiltInvocation extends Omit<WriteInvocation, 'argv'> {
  readonly step: WriteStep;
  readonly argv: readonly string[];
  /** The words as a log may have them, without the texts of the user. */
  readonly told: readonly string[];
}

/**
 * Turns a call into what git gets.
 * @throws TypeError for a form that is not in the table, and for a word that is not what its
 *   place in the form asks for.
 */
export function buildWriteInvocation(call: WriteCall): BuiltInvocation {
  if (!Object.hasOwn(WRITE_FORMS, call.form)) {
    throw new TypeError('not a form of a write');
  }
  // The table gives each form the row of its own call.
  const row: {
    readonly step: WriteStep;
    invoke(one: WriteCall): WriteInvocation;
  } = WRITE_FORMS[call.form];
  const { argv, env, ...invocation } = row.invoke(call);
  const { step } = row;
  return {
    ...{ ...invocation, step },
    argv: argv.map((word) => (typeof word === 'string' ? word : word.given)),
    told: argv.map((word) => (typeof word === 'string' ? word : word.told)),
    env: { ...env, ...(step === 'network' && ENGLISH) },
  };
}
