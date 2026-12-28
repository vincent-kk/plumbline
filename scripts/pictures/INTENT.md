# pictures — The Pictures of the Page in the Marketplace

## Purpose

Draws the pictures that `README.md` shows, from the scenes of `scripts/preview`, so that they can be made again after
every change of the looks. `docs/development.md` tells how to run it.

## Always do

- Show the product as the preview draws it. Parts of VS Code that tell nothing of ours are left out by
  its settings.
- Take each picture from a scene of its own in `scripts/preview/app/scenes/pictureScenes.ts`, so that `preview:check` finds a
  stage that broke before anybody draws from it.
- Let the pictures tell of one repository: a commit has the same id, author and age in each of them.
- Keep each within 400 KB, since the page loads all of them at once, and all of them of one width, since the page shows
  them as wide as each other and letters would else be of many sizes.
- Look at every picture before it is committed. Nothing here can tell that one is ugly.

## Ask first

- A moving picture.
- A name, a text or a sign that is not made up, but for GitHub's own mark where the product shows it.

## Never do

- Paint what the product does not show, or join two pictures into one that nobody could see.
- Open a window, or leave a browser or a server behind.
- Put a picture into the package: the page loads them from the repository.
