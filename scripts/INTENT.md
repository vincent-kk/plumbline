# scripts — What Makes, Shows and Checks the Extension

Nothing here is in the package, and nothing in `src` imports it. `docs/development.md` tells how each is run.

- `build/` — called by `esbuild.js`: copies the fonts and the licence of the compiler beside the bundle.
- `icon/` — the drawings of the icon and of the icon font, and what makes the files of them.
- `preview/` — shows every state of the extension in a browser with made-up data, and checks its look.
- `pictures/` — draws the pictures of the README from scenes of the preview.
- `real-scenes/` — draws the hover for lines of real public repositories and looks for faults.
- `window/` — runs the extension in a real VS Code: the window tests and the measurement of its memory.
- `ci/` — asks a system for the facts that the product rests on there, on the machines of GitHub, and tells the workflow whether only
  documents changed.
- `release/` — puts a version on GitHub: its tag, its text and its package, once the checks have passed.
- `measure/` — measures how fast it is; `runMeasure.mjs` starts any program in TypeScript, those of `verify/` too.
- `verify/` — compares it with real git, real GitHub and the scanners of real languages.
- `test-folder/`, `test-limits/`, `test-report/`, `test-scope/` — what the unit tests of `vitest.config.ts` need: their temporary folder, how
  long they may take, the files about failed ones, which `tellFailures.mjs` tells, and which of them GitHub leaves out.
- `vscodeBuild.mjs` — the one version of VS Code that `preview/` and `window/` use.
