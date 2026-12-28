# pull-request/view — The Reviewer on the Screen

## Purpose

Draws the reviewer of pull requests from what `pull-request/host` tells: the list with one pull request beside it, and then
its commits, its files and the form that ends a review. `lib/page` runs in a webview and is the only part that knows a
browser. `lib/page/main.ts` is the script that the webview loads, which the build bundles; the preview starts the page
itself, with a time that stands still.

## Always do

- Take the host for the truth. The page keeps only what a new drawing must not lose: what is folded, the heights,
  whether the form is open, which commit is picked, and whether viewed files are hidden. The words of a review are the host's: a second copy could be sent a second time.
- Decide outside `lib/page` what is drawn, free of the DOM, of `vscode` and of Node. A rule inside the page can only be
  seen in a picture and not be tested.
- Put a text of somebody else into the page only as a text node or an attribute, by `element` of `page-kit`.
- Build the description of a pull request from a list of allowed elements, without an attribute of its own.
- Tell a kind by a form or a word as well as by a color.

## Ask first

- Another message, or another meaning of one: `pull-request/host` owns them.
- A color that is neither the theme's own nor `ACCENT_STYLE` of `tools/page-kit`.

## Never do

- Start git, read a file, or ask GitHub; and import more than types of `pull-request/host`, whose code does not run in a
  browser.
- Load anything from a server, or follow a link by itself: a press asks the host.
- Say that something was sent before the host does.
