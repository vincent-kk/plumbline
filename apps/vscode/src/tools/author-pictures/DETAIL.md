# author-pictures — Contract

## Requirements

- One commit has the same picture in every view, at every moment.
- Looking at code tells an image server no more than that somebody looks, and nothing once the user wants no pictures.

## API Contracts

- `of` gives what is to be drawn, embedded in a `data:` address: the picture when it is there, else the figure. It asks for nothing.
  A view sets the size alone, by `AUTHOR_PICTURE.sides`. Beside the code VS Code takes no size for an image, so `sizedPicture`
  writes it into the drawing.
- The shape is drawn into the image, because no style reaches an image in a hover of VS Code. The pages could cut theirs
  with a style, but the two shapes would then have to be changed together.
- `AUTHOR_PICTURE.frame` tells the shape with two values, how round the corners are and the line along the edge. They give a
  circle, a circle with a line, a square with round corners and a square; none has code of its own.
- The figure is of one gray that lets the ground of the view through, since an embedded drawing cannot read the colors of the
  theme.
- `show` says of which commits a view shows the author, now or in a moment. Their pictures are loaded ahead, so that no view waits
  for one. `onLoaded` tells of one that came, for every worktree of which a view has shown commits: a view can go on to draw a
  commit that nobody says to be shown any more, as `Commit Details` does while the file is behind another tab.
- An address is asked for once in a window, however many views show it. One that failed is asked for again when a commit of its
  author comes into the sight of a view anew, but only `PICTURE_LIMITS.retrySeconds` after the failure: a window that began
  without a network gets its pictures, and a server that cannot be reached is asked neither at each move of the cursor nor by a
  clock.
- The pictures are in memory only. After `PICTURE_LIMITS.kept` addresses no other is loaded, and further authors have the figure:
  to drop an old one would mean to ask for it a second time.
- A request goes only to an address that `readPicture` of `github` accepts for one of the hosts. It carries no token and no cookie: a
  picture is public, and a sign-in would tell more than that somebody looks. It follows no redirect, since that could lead to any
  server. An Enterprise server that shows its pictures only after a sign-in, or through a redirect, therefore has none.
- An answer counts up to `PICTURE_LIMITS.bytesMax` and by its first bytes, as PNG, JPEG, GIF or WebP, whatever the server says of
  it. A drawing is refused, since it can hold more than an image.
- Whether the user wants pictures is asked before each load. One that is on its way when they are turned off may still arrive.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-author-pictures-drawing — how a picture looks

- A picture and the figure have one frame; the four shapes come from its two values; the image fills it; the figure fills it too,
  with no shape of its own, and lets the ground through. A size that is written into it changes nothing else.

### AC-author-pictures-loading — when a picture is loaded

- Once for each address over all views; as soon as the address is known; again after a failure, but not within 5 minutes and only
  for a commit that comes into sight; a few at a time and none for a commit that left every view; none while the user wants none;
  up to a limit; given up at the end. Each worktree is told once, also one whose views
  ended meanwhile.

### AC-author-pictures-load — loading one picture

- One address, one size and nothing of the user in the request; only servers of the given hosts; the kinds by their first bytes;
  none for another kind, a redirect, a refusal, an answer that is too large or too late, or a caller that ended.

## Last Updated

With every change to the look of a picture or to what its request demands.
