import {
  BACKGROUND_OPTION,
  PINNED_PREFIX,
  READ_FORMS,
  READ_SUBCOMMANDS,
  SUBCOMMAND_PINS,
  WRITING_SUBCOMMANDS,
} from '../../constants/pinnedInvocation';
import { GIT_OPTION } from '../../constants/options';
import { GIT_SUBCOMMAND } from '../../constants/subcommands';
import type { RunOptions } from '../../types/gitRunner';
import { assertFetchForm } from './assertFetchForm';
import { assertStatusForm } from './assertStatusForm';

/**
 * Builds the arguments after `git` for one call (cards `git-1`, `git-5`, `git-10`):
 * `--no-lazy-fetch` for a background call, then the prefix, then the subcommand's
 * pinned configuration, the subcommand, its pinned flags and the caller's arguments.
 *
 * @param args - The subcommand and its arguments.
 * @param options - Only `background` and `userAction` are read.
 * @param prefix - The global options; the pinned prefix G unless the path-filter
 *   builder passes its own.
 * @returns A new argument array.
 * @throws TypeError when `args` is empty or starts with `-` (a caller cannot pass
 *   global options or `-c`), when an argument contains a NUL byte (no process can
 *   receive it), when the subcommand is in neither the read nor the write table, when
 *   a subcommand that writes to the repository runs without `userAction`, when a read
 *   subcommand gets `--output` before `--`, when `fetch` has none of its forms or `status` not its one, or when `config` or `remote` does not
 *   start with a read form.
 */
export function buildInvocation(
  args: readonly string[],
  options: Pick<RunOptions, 'background' | 'userAction'>,
  prefix: readonly string[] = PINNED_PREFIX,
): string[] {
  const [subcommand, ...rest] = args;
  if (
    subcommand === undefined ||
    subcommand === '' ||
    subcommand.startsWith('-')
  ) {
    throw new TypeError(
      `git arguments must start with a subcommand, got ${JSON.stringify(subcommand)}`,
    );
  }
  if (args.some((arg) => arg.includes('\0'))) {
    throw new TypeError('git arguments must not contain a NUL byte');
  }
  if (WRITING_SUBCOMMANDS.includes(subcommand)) {
    if (options.userAction !== true) {
      throw new TypeError(
        `git ${subcommand} writes to the repository and needs userAction`,
      );
    }
    if (subcommand === GIT_SUBCOMMAND.fetch) {
      assertFetchForm(rest);
    }
  } else if (READ_SUBCOMMANDS.includes(subcommand)) {
    assertReadOnly(subcommand, rest);
    if (subcommand === GIT_SUBCOMMAND.status) {
      assertStatusForm(rest);
    }
  } else {
    throw new TypeError(
      `git ${subcommand} is in neither the read nor the write table`,
    );
  }
  const pins = SUBCOMMAND_PINS.get(subcommand) ?? { config: [], flags: [] };
  return [
    ...(options.background === true ? [BACKGROUND_OPTION] : []),
    ...prefix,
    ...pins.config,
    subcommand,
    ...pins.flags,
    ...rest,
  ];
}

/**
 * @param subcommand - A subcommand of the read table.
 * @param rest - Its arguments; only those before `--` are options.
 * @throws TypeError when an option would make it write a file, or when
 *   `config` or `remote` does not start with a read form: anywhere else, the read word could be another option's value.
 */
function assertReadOnly(subcommand: string, rest: readonly string[]): void {
  const end = rest.indexOf(GIT_OPTION.beforePaths);
  const options = end < 0 ? rest : rest.slice(0, end);
  if (
    options.some(
      (arg) =>
        arg === GIT_OPTION.output || arg.startsWith(`${GIT_OPTION.output}=`),
    )
  ) {
    throw new TypeError(
      `git ${subcommand} ${GIT_OPTION.output} would write a file`,
    );
  }
  const forms = READ_FORMS.get(subcommand);
  if (forms !== undefined && !forms.includes(rest[0] ?? '')) {
    throw new TypeError(
      `git ${subcommand} needs one of ${forms.join(', ')} right after it`,
    );
  }
}
