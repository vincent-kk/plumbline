# author-pictures — The Picture of a Commit's Author

## Purpose

Makes the picture of an author as every view shows it: loads the image, gives it its shape, and has a figure where there is none.
The hover, the card of the status bar, the heatmap, `Commit Details` and the graph put what they get in its place, and know nothing of how it came to
look so.

## Always do

- Decide everything about the look in `constants/authorPicture.ts`: a change there has to change every view.
- Give a picture and the figure one frame, in `lib/draw/inFrame.ts`.
- Name nothing after one shape. The shape is a value, and the name would become false with it.

## Ask first

- A request that carries more than the address, or that goes to another server.
- Keeping a picture for longer than the window.

## Never do

- Give an address to a view. It would load the image itself, with a shape of its own.
- Import what only Node has: the preview runs this in a browser. What sends a request is passed in.
- Find out who an author is. `pr-trace` knows the address of the picture, and is asked for it.
