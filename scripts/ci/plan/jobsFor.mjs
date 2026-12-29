import { isForEveryTest } from '../../test-scope/lib/isForEveryTest.mjs';

const MACHINES = {
  linux: 'ubuntu-26.04',
  windows: 'windows-2025',
  // With a processor of Intel, which the developer's has not. Those of Apple were short.
  macos: 'macos-26-intel',
};
const HALVES = ['--shard=1/2', '--shard=2/2'];
/** The options with which each machine of a system runs its part, so that none takes ten minutes; one without any runs all. */
const PARTS = {
  linux: { unit: [''], window: [''] },
  windows: { unit: HALVES, window: [''] },
  macos: {
    unit: HALVES,
    window: ['--only-windows', '--only-pulls --only-proxy'],
  },
};
/** The systems other than the developer's, on which `pnpm run verify` runs. */
const OTHER_SYSTEMS = ['linux', 'windows'];
/** What is in the window of the window tests, and what builds and opens it. */
const IN_WINDOW = [
  ...['apps/vscode/assets/', 'apps/vscode/esbuild.mjs'],
  ...['apps/vscode/package.json', 'apps/vscode/scripts/build/'],
  ...['apps/vscode/scripts/vscodeBuild.mjs', 'apps/vscode/scripts/window/'],
  ...['apps/vscode/src/', 'packages/'],
];
/** The tests that are in the window themselves, with the helpers that they take from the tools. */
const WINDOW_TESTS =
  /^apps\/vscode\/src\/__tests__\/extension\/|^packages\/tools\/.*\/__tests__\/helpers\//;
const WITH_TESTS = ['apps/', 'packages/', 'scripts/'];
const IN_CLI = ['apps/cli/', 'packages/tools/'];

/** Tests hold `NOTICE.md` against the licences of what is in the package, so it counts as code. */
const isDocument = (file) =>
  file.endsWith('.md') && file !== 'apps/vscode/NOTICE.md';
const isIn = (places) => (file) =>
  !isDocument(file) && places.some((place) => file.startsWith(place));
const isInWindow = (file) =>
  isIn(IN_WINDOW)(file) &&
  (!file.includes('/__tests__/') || WINDOW_TESTS.test(file));

/** Gives the systems that somebody chose by hand, such as `linux+windows`. */
const chosenSystems = (systems = 'all') =>
  systems === 'all' ? Object.keys(MACHINES) : systems.split('+');

/**
 * Tells which jobs GitHub starts, by who asks and by what changed.
 * @param {{
 *   isByHand: boolean, isRelease: boolean, changed: readonly string[] | undefined,
 *   inputs: { systems?: string, checks?: string, tests?: string },
 * }} facts - `changed` is nothing when that is not known, and `inputs` are those of the workflow, which only a run by hand has.
 * @returns `isEverything` when no job may leave out a test for what changed; `jobs` with the machine, the kind and the options of each;
 *   `isCli` when the command-line tool is to be tried with its oldest Node.
 */
export function jobsFor({ isByHand, isRelease, changed, inputs }) {
  const { systems, checks = 'all', tests = '' } = inputs;
  const isEverything =
    isByHand ||
    isRelease ||
    changed === undefined ||
    changed.length === 0 ||
    changed.some(isForEveryTest);
  const has = (test) => isEverything || changed.some(test);
  const kinds = [
    checks !== 'window tests' && has(isIn(WITH_TESTS)) && 'unit',
    checks !== 'unit tests' && has(isInWindow) && 'window',
  ].filter(Boolean);
  const where = isByHand
    ? chosenSystems(systems)
    : isRelease
      ? Object.keys(MACHINES)
      : OTHER_SYSTEMS;
  // The names tell `release/lib/testedRun.mjs` whether a run left something out.
  const what =
    tests !== '' ? 'Chosen tests' : isEverything ? 'Tests' : 'Related tests';
  const jobs = where.flatMap((system) =>
    kinds.flatMap((kind) => {
      // Few tests need no second machine, and Vitest refuses more parts than files.
      const parts = tests === '' ? PARTS[system][kind] : [''];
      return parts.map((options, at) => {
        const part = parts.length > 1 ? ` ${at + 1}/${parts.length}` : '';
        const name = `${what} on ${MACHINES[system]} (${kind}${part})`;
        return { name, machine: MACHINES[system], kind, options };
      });
    }),
  );
  return { isEverything, jobs, isCli: checks === 'all' && has(isIn(IN_CLI)) };
}
