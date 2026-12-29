# piece — What a Page Needs That Holds a Piece of `Commit Details`

## Purpose

An entry point of its own for the pages, which run in a browser and cannot load that of `Commit Details`, since it leads to `vscode`. It
has the look of a piece and the names of what can be pressed in it.

## Always do

- Keep everything here free of a browser, of `vscode` and of Node: the hosts use it too.

## Ask first

- Another name. What a piece says is made by the host; a page only shows it and tells what was pressed.

## Never do

- Draw a piece. `createCommitPieces` of `Commit Details` gives it as a whole.
