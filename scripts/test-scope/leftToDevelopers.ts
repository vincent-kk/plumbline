/**
 * The unit tests that GitHub leaves out, as patterns of their files in each project of vitest.config.ts. They ask what the products
 * make of an answer of git or GitHub, in very many cases, or judge the text of the source, which is the same on every system, and take
 * most of the time there. The machine of the developer runs them when a change can break them. What can differ from system to system
 * stays: how programs are started and stopped, how files are kept, named and watched, and one test of each part that is left out here.
 */
export const LEFT_TO_DEVELOPERS = {
  tools: [
    'src/blame-engine/__tests__/!(blameEngine).test.ts',
    'src/blame-engine/history/**',
    'src/git/__tests__/noTidying.test.ts',
    'src/git/__tests__/write/writeNames.test.ts',
    'src/key-memory/__tests__/keyMemoryHeadMove.test.ts',
    'src/pr-trace/__tests__/!(pullTracer).test.ts',
  ],
  features: [
    'src/__tests__/backgroundCalls.test.ts',
    'src/graph/actions/__tests__/!(engine|switchBranch).test.ts',
    'src/graph/data/__tests__/!(watchedReads).test.ts',
    'src/pull-request/diff/**',
  ],
  cli: [],
  vscode: [
    'scripts/{measure,preview,verify}/**',
    'src/features/blame/__tests__/documentStoreMoved.test.ts',
    'src/features/graph/host/**',
    'src/features/graph/view/__tests__/real*.test.ts',
    'src/features/graph/view/lib/page/__tests__/{menuPull,remoteSwitch,switchAndPull}.test.ts',
    'src/extension/__tests__/reviewCheckout.test.ts',
    'src/tools/revisions/__tests__/fetching.test.ts',
  ],
  repository: ['scripts/source-rules/**'],
} as const satisfies Record<string, readonly string[]>;
