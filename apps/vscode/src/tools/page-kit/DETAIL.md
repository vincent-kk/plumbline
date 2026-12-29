# page-kit — Contract

## API Contracts

- `index.ts` is for every host and page. `elements` has an entry point of its own, since its types exist only where a
  browser does: a host that loaded it could not be compiled.
- `fileTree` groups files by folder, folders first and by name, or gives them as they came. The names in it are cleaned,
  since they are of whoever made the files; the paths stay as they are, for a press names a file by its path.
- A small part that several screens show has one home, and a page takes it from there:
  - what it is made of, here: an icon by its name, how it turns (`TURNING_STYLE`), how far it is let down in its line (`ICON_SHIFT_STYLE`), a rule for the color of each kind
    (`colorRules`), the color of the product (`ACCENT_STYLE`), and the numbers of added and removed lines (`lineCounts` with `COUNTS_STYLE`);
  - its words, the name of its icon and the id of its color with what they are about: `PULL_TEXT` of `tools/pull-words` for a pull
    request, `COMMIT_TEXT`, `COMMIT_ACTS`, `FILE_KINDS` and `shortId` of `tools/commit-facts` for a commit, and
    `tools/time-words` for a time.
- A button that one waits for answers a press by its icon, which turns and then gives way to a check that stands still, the same in every
  page and in the title bars that VS Code draws; a button whose work is done at once shows nothing. `turnIcon` does it in a page, by the
  times of `ANSWER_MS`.
- `TURNING_STYLE` stands at the top of the style of a page. Within another rule its frames would be passed over.
- An icon stands in the middle of its line by what the font draws of it and not by its box alone. The font draws some of them off the middle
  of their box, `cloud` by a sixteenth of its size, and such a one looks crooked beside a word although every rule of the page is right.
  `ICON_SHIFT_STYLE` puts that right for every page, so no page moves an icon by itself. `pnpm run vscode preview:check` finds one that is missing there.
- `lineCounts` leaves out zero: in a list the eye looks for what changed, and most files have lines of one kind alone. Its colors have
  a part of the color of texts, which stands out more from the ground in each theme that VS Code comes with. `Commit Details` lists files
  in a tree of VS Code, which takes texts alone: there the signs and their order are the same, and zero is written.
- An icon is known by its name in VS Code's own font, or in that of the icons the manifest contributes, which begin with `plumbline-`. A page
  loads both under one name (`ICON_FONTS`, `OWN_ICONS_STYLE`). A name that is not in `GLYPHS` does not compile.
- A browser makes no click of a press whose element was replaced before its release, and the pages draw anew whenever the host tells
  something: a press would do nothing, and the user could not know why. `createPressHold` tells while the mouse or the space bar
  holds something down, and a page draws what came once that is over, after the click and the `dblclick` that a release brings.
  - It is over at every sign that no release will come: the window loses the focus or is hidden, the system takes the pointer, or the pointer
    comes back without its button. Without any sign it is over after two seconds, so that no page stands still.
  - It is over once what was pressed scrolls, for then its scroll bar is dragged. A browser tells nothing else of that, and the rows that come into
    sight would be missing. The bar cannot be found by its place: VS Code gives its pages `scrollbar-color`, with which macOS
    draws one over the content that has no width.
  - It is over where a drag begins (`DRAG_PX`). A drag is long, and what comes meanwhile is drawn and can end it.
- A browser ends the scroll of a gesture whose element was replaced, and the events of the wheel that still come move nothing: a list would
  stand still until the user begins anew. `createScrollHold` tells while such a scroll goes on, and a page that replaces what scrolls
  draws what came once that is over. A page that keeps the element, as the graph does, needs none of it.
  - It goes from the first `scroll` after a turn of the wheel or a move of a finger until `scrollend`, which comes after the momentum. A
    scroll of what is pressed itself is a drag of its bar, and ends when that is let go of. A press is over at that same `scroll`, so a
    page that uses both creates this one first: it would else draw in between. A
    scroll that the page makes by itself, as one that sets a place again, holds nothing.
  - A pause is no end, since fingers that rest on a trackpad go on with the same gesture. It is over when the page is hidden, when
    what scrolls was replaced after a press, and without any sign after ten seconds, so that nothing stays undrawn.
- `STOP_ICON` is the icon for what ends work that goes on, in the pages as in VS Code's own bars. The manifest cannot take it from
  here, so a test of the extension holds the manifest to it.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-page-kit-icons — what an icon looks like

- Each icon has the character of the font that is shipped, and only our own ones are asked from our own font.

### AC-page-kit-press — a press that is held

- It lasts until the click and the `dblclick` were heard, and its end is told once; each way in which it ends without a release; a hand that is not still and a drag;
  the first button of the mouse alone, and the space bar but in a field for text or where the page acts on the key itself, and only its own release ends it; a scroll of what was pressed, and of what is around it.

### AC-page-kit-scroll — a scroll that goes on

- It begins with a scroll that the wheel, a finger or the bar made, and not with one of the page itself; its end is told once; a rest of the fingers; each way in which it
  ends without a `scrollend`; the end of another scroll.

### AC-page-kit-style — the shared rules of style

- The color of each kind, also where a caller says what has it; no class that the piece of `Commit Details` has; an icon that turns stops for the system and for the setting of
  the editor.

### AC-page-kit-counts — the numbers of lines

- Added lines come before removed ones, each with its sign; zero and what is not counted are left out.

### AC-page-kit-folders — the files by folder

- Folders first and by name; one alone in another shares its row, unless the user turned that off; a list without folders;
  a name of line ends alone.

### AC-page-kit-answer — a button that one waits for

- Its icon turns while it runs and the button says that it is busy; then a check without movement, and after its time the icon of the button;
  a press before that calls the time off.

## Last Updated

With every change to what the pages share.
