import {
  BLAME_ERROR,
  type BlameError,
} from '@plumbline/core/tools/blame-engine';
import { KEY_ERROR } from '@plumbline/core/tools/key-memory';

/** Tells whether a file has no blame because no commit has it, and not because git failed. */
export const hasNoHistory = ({ kind }: BlameError): boolean =>
  kind === BLAME_ERROR.notBlameable || kind === KEY_ERROR.noKey;
