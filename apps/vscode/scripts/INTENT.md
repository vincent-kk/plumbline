# scripts — What Makes, Shows and Checks the Extension

## Purpose

Builds, draws, measures and checks the extension. `docs/development.md` tells how each is run.

- `build/` — called by `esbuild.mjs`: copies the fonts and the licence of the compiler beside the bundle, and the page and the licence of
  the product beside the manifest.
- `icon/` — the drawings of the icon and of the icon font, and what makes the files of them.
- `preview/` — shows every state of the extension in a browser with made-up data, and checks its look.
- `pictures/` — draws the pictures of the README from scenes of the preview.
- `real-scenes/` — draws the hover for lines of real public repositories and looks for faults.
- `window/` — runs the extension in a real VS Code: the window tests and the measurement of its memory.
- `measure/` — measures how fast it is; `runMeasure.mjs` starts any program in TypeScript, those of `verify/` too.
- `verify/` — compares it with real git, real GitHub and the scanners of real languages.
- `vscodeBuild.mjs` — the one version of VS Code that `preview/` and `window/` use.

## Always do

- Start in `apps/vscode`, and write only below its `out/` or a temporary folder, but for the drawings that are committed.
- Measure another checkout with the tools and features of that checkout (`measure/bundling/packagesBeside.mjs`). With those of this one
  the numbers would tell of a mixture, and nothing would show it.

## Ask first

- A download, and anything that uses the sign-in to GitHub.

## Never do

- Be imported from `src`, or enter the package.
