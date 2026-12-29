import type { WriteStep } from '#core/tools/git/types/gitWriter';
import type { WriteCall } from '#core/tools/git/types/writeCall';
import { WRITE_FORMS } from './writeForms';

/** Tells what a call does while it runs, before it is started. */
export const writeStepOf = ({ form }: WriteCall): WriteStep =>
  WRITE_FORMS[form].step;
