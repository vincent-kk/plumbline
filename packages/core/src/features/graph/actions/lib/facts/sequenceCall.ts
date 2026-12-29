import type { WriteCall } from '#core/tools/git';
import type { EndableOperation } from '../../types/endableOperation';

/** Gives the call that ends an operation or goes on with it. */
export const sequenceCall = (
  command: EndableOperation,
  action: 'abort' | 'continue',
): WriteCall => ({ form: 'sequence', command, action });
