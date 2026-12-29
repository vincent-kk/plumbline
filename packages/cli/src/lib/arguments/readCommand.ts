import { parseArgs } from 'node:util';
import type { Command } from '../../types/command';
import { readPlace } from './readPlace';

/** What the words after the name of the program ask for. */
export type Request =
  | { readonly kind: 'command'; readonly command: Command }
  | { readonly kind: 'help' | 'version' }
  /** They are not understood; `fault` says why. */
  | { readonly kind: 'misused'; readonly fault: string };

const OPTIONS = {
  into: { type: 'string' },
  json: { type: 'boolean', default: false },
  offline: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
  version: { type: 'boolean', default: false },
} as const;

const misused = (fault: string): Request => ({ kind: 'misused', fault });

/** Reads the command that the values and words name. */
function commandOf(
  {
    into,
    json: isJson,
    offline: isOffline,
  }: { into?: string } & Record<'json' | 'offline', boolean>,
  [name, ...words]: readonly string[],
): Request {
  const wishes = { isJson, isOffline };
  if (into !== undefined && name !== 'landed') {
    return misused('--into belongs to landed.');
  }
  switch (name) {
    case 'trace': {
      const [place, ...more] = words;
      if (place === undefined || more.length > 0) {
        return misused('trace takes one file.');
      }
      const read = readPlace(place);
      return read === undefined
        ? misused(
            `${place} does not name lines from 1 on, the first one first.`,
          )
        : { kind: 'command', command: { name, ...wishes, ...read } };
    }
    case 'pulls':
    case 'landed':
      if (words.length === 0) {
        return misused(`${name} takes at least one commit.`);
      }
      return {
        kind: 'command',
        command:
          name === 'pulls'
            ? { name, ...wishes, revisions: words }
            : { name, ...wishes, revisions: words, into: into ?? 'HEAD' },
      };
    case undefined:
      return misused('No command was given.');
    default:
      return misused(`There is no command ${name}.`);
  }
}

/**
 * Reads what the user asks for.
 * @param words - The arguments of the program.
 */
export function readCommand(words: readonly string[]): Request {
  try {
    const { values, positionals } = parseArgs({
      args: [...words],
      options: OPTIONS,
      allowPositionals: true,
    });
    if (values.help) {
      return { kind: 'help' };
    }
    return values.version
      ? { kind: 'version' }
      : commandOf(values, positionals);
  } catch (error) {
    return misused(error instanceof Error ? error.message : String(error));
  }
}
