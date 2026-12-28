import { REVISION_TEXT } from '../../constants/presentation';
import { shortName } from './shortName';

/**
 * Says what stands for a binary file, such as `This is a binary file of 18,240 bytes (3f2a9c1).`
 * @param content - The id of its content, when it is known.
 */
export function binaryText(size: number, content?: string): string {
  const [before, after] = REVISION_TEXT.binary;
  const id = content === undefined ? '' : ` (${shortName(content)})`;
  return `${before} ${size.toLocaleString('en-US')} ${after}${id}.`;
}
