/**
 * The unit tests that GitHub leaves out, as patterns of their files. They ask what the extension makes of an answer of git or
 * GitHub, in very many cases, which is the same on every system, and take most of the time there. The machine of the developer runs
 * them. What can differ from system to system stays: how programs are started and stopped, how files are kept, named and watched,
 * and one test of each part that is left out here.
 */
export const LEFT_TO_DEVELOPERS: readonly string[] = [
  'scripts/{measure,preview,verify}/**',
  'src/__tests__/{backgroundCalls,slowPatterns}.test.ts',
  'src/apps/blame/__tests__/documentStoreMoved.test.ts',
  'src/apps/graph/actions/__tests__/!(engine|switchBranch).test.ts',
  'src/apps/graph/{data,host}/**',
  'src/apps/graph/view/__tests__/real*.test.ts',
  'src/apps/graph/view/lib/page/__tests__/{menuPull,remoteSwitch,switchAndPull}.test.ts',
  'src/apps/pull-request/diff/**',
  'src/extension/__tests__/reviewCheckout.test.ts',
  'src/tools/blame-engine/__tests__/!(blameEngine).test.ts',
  'src/tools/blame-engine/history/**',
  'src/tools/git/__tests__/noTidying.test.ts',
  'src/tools/git/__tests__/write/writeNames.test.ts',
  'src/tools/key-memory/__tests__/keyMemoryHeadMove.test.ts',
  'src/tools/pr-trace/__tests__/!(pullTracer).test.ts',
  'src/tools/revisions/__tests__/fetching.test.ts',
];
