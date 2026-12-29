# preview — The Lenses in a Browser

## Purpose

Shows every state of what Plumbline draws, in VS Code for the Web, so that its look can be
judged and changed without a repository, a GitHub account or a window of the desktop. The
commands and what they download are in `docs/development.md`. It replaces no window test:
the desktop alone shows that the extension works.

## Always do

- Take every text, colour and drawing from `src`; make up only the answers of git, of the
  cache and of GitHub. A copy of a text would go on looking right after the product changed.
- Keep a design that is still to be chosen in a folder `drafts` of `app`, which exists only while one is open,
  with "Draft" in the title of its scenes. Only a draft may have texts and a layout of its own.
- Invent all data that is committed: people at `example.invalid`, a repository that does not
  exist. The one real graph lies in `out/`, and its scenes are there only on a machine that has it.
- Give each state of the product a scene through a record over its type, so that a new
  state without a scene fails `check-types:preview`.
- Serve on this machine's own address only.

## Ask first

- Adding a package or a download.
- Adding a difference between the product's code and the bundle; `DETAIL.md` lists them.

## Never do

- Be imported from `src`, or enter the package.
- Change `src` for the preview's sake alone.
- Download from a command other than `preview:setup`, or open a browser or a window.
- Delete a browser that another project uses; Playwright keeps them in one folder for all.
