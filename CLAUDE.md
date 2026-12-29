# Plumbline

What the code does not tell. How to set up and run is in [docs/development.md](docs/development.md).

## Packages

What is released is in `apps`, and what only goes into it in `packages`.

- `packages/tools`: access to git, GitHub, the cache and the systems, as `@plumbline/tools/…`. It knows no feature.
- `packages/features`: behaviour that needs no editor, as `@plumbline/features/…`. It stands on the tools.
- Both are private, and their source goes into the bundles of the products.
- `apps/vscode`: the extension, whose `package.json` is its manifest. Its scripts run as `pnpm run vscode <script>`, from its folder.
- `apps/cli`: the command-line tool, for what `git` and `gh` do not do in one call. Its scripts run as `pnpm run cli <script>`. It bundles
  the tools and no package of somebody else; those go into its `dependencies`.
- What is in `packages` knows no product, and the products do not know each other. A new package of somebody else gets its version in the catalog of
  `pnpm-workspace.yaml`.

## Concepts

- A folder with an `INTENT.md` is a module: `INTENT.md` holds its boundary, `DETAIL.md` its contract. Read both before a change there, and
  change `DETAIL.md` together with the code.
- An acceptance criterion `AC-…` in a `DETAIL.md` belongs to one test file, which names it in its first line: `// filid:contract AC-…`.
- No test passes or fails by the clock: count, compare growth with `growthOf`, or use a made-up clock (`docs/development.md`).
- A mark such as `gv-6` or `len-20` is the number of a design rule that is not in this repository. Keep the ones that stand; make no new ones.
- A scene is one invented state of what the extension shows, in the preview. A new state of a page needs a scene.

## Commands

- `pnpm run verify`: all that a push has to pass. Of the unit tests it runs those that what is not pushed can break. GitHub runs only the
  essential ones of these, and neither types, format nor lint, so nothing else runs the others.
- `pnpm test`: every unit test, a quarter of an hour. No push needs it.
- `pnpm run vscode preview:check --scene "<part of a title>"`: draws scenes in a hidden browser and checks them, after a change of looks.
- `pnpm run test:extension`: hidden windows of the real VS Code. It refuses to start in the sandbox of an agent; run it outside.
- `pnpm run changeset:add` asks questions, so write the file in `.changeset/` by hand: one for each change that a user notices, in the same commit.

## Never without being asked

- `check:github` and any program with `--real` use the owner's sign-in to GitHub; `check:github-send --go` writes there.
- `changeset:version`, `release --go`, which pushes and makes a public release, `vsce:publish`, `release:npm`, and `changeset publish` or
  any other way to npm.
- A write below `.git` of the user's repository without an act of the user, in product code.
