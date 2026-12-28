# real-scenes — The Lenses over Real History

## Purpose

Draws the hover for lines of real public repositories and finds by itself what is wrong with it.
Invented scenes (`scripts/preview`) hold only what their author thought of; real messages, titles and
pull requests hold the rest. `docs/development.md` tells how to run it.

## Always do

- Get every blame, message, change and pull request from the code in `src`, and only answer with
  them again in the page. The answers of GitHub's REST API are read by the extension's own reader.
- Ask GitHub without a sign-in and keep its answers, since it gives sixty an hour.
- Keep what was collected in `out/`. It has the names and texts of real people.
- Tell a fault (`lib/findFaults.mjs`) only of what is wrong for any message; what is a matter of
  taste is a note and fails nothing.

## Ask first

- Reading a repository that is not public, or one on this machine.

## Never do

- Run `gh`, read a token, or send anything but the reads of public pages.
- Write to a repository that is not the temporary clone.
- Show the picture of a person; a drawn one of the same size stands there.
- Change `src` or `scripts/preview` for these scenes alone.
