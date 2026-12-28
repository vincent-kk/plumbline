import * as crypto from 'node:crypto';
import type { BlameObservation } from './blameObservation';
import { blameMapping } from './blameMapping';

/**
 * @param output - Raw blame output.
 * @returns Its mapping, its SHA-1 and its text without identity lines.
 */
export function observeBlameOutput(output: Buffer): BlameObservation {
  return {
    mapping: blameMapping(output),
    sha1: crypto.createHash('sha1').update(output).digest('hex'),
    nonIdentity: output
      .toString('latin1')
      .split('\n')
      .filter(
        (line) => !/^(author|author-mail|committer|committer-mail) /.test(line),
      )
      .join('\n'),
  };
}
