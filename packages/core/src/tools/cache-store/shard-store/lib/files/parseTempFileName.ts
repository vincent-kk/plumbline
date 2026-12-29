import { TEMP_FILE_PREFIX } from '../../constants/fileNames';

const NAME = new RegExp(
  `^${TEMP_FILE_PREFIX.replace('.', '\\.')}([0-9a-f]{8})-([^-]+)-(\\d+)-[0-9a-f]{8}$`,
);

/**
 * Reads a name that `tempFileName` wrote.
 * @returns Its host, boot and pid, or `undefined` for any other name.
 */
export function parseTempFileName(
  name: string,
): { host: string; boot: string; pid: number } | undefined {
  const match = NAME.exec(name);
  return match === null
    ? undefined
    : { host: match[1]!, boot: match[2]!, pid: Number(match[3]) };
}
