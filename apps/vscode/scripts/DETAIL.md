# scripts — Contract

## Requirements

- The package of the extension holds what it runs, the texts that the marketplace shows and the licences of all that is in it, and
  nothing of how it is made.

## API Contracts

- `build/` writes `dist/` and the copies of the page and of the licence, and is started by `esbuild.mjs` alone. What the package holds is
  told by `.vscodeignore`: a new file beside the manifest is in the package until it is named there.
- The licence of the compiler is taken from the package that `packages/features` has. With one that is found from here, the text could be that of
  another version than the compiler in the bundle.

## Acceptance Criteria

### AC-vscode-scripts-package — what is released

- `package.json` is private and no script publishes to npm, while changesets still raise the version. The package has the licence and the
  notices, and of the folders only the bundle and the pictures; those of the README, in `assets/page`, are read from the repository.
- The compiler of TypeScript is in no other file of the extension than that of its thread, and `NOTICE.md` names it.

## Last Updated

With every change to what the package holds or to how it is built.
