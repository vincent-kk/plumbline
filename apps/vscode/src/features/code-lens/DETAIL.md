# code-lens — Contract

## Requirements

A declaration says above itself when it changed last and who wrote it, without a press (cards `len-18`, `len-25`).

## API Contracts

- What is known of a document comes from the blame by `documentOf`. The object is the same as long as the document is, so the
  names that were read and the times of the lenses go with it.
- The lenses register with `FILE_SELECTOR` of `blame`, since a document that is not blamed has none.
- `CodeLensForm` is owned here, because the lenses are placed by it. The extension reads the setting by a word of its own, which
  the type ties to this one.
- The authors lens runs a command with a `FunctionLink`, which another module reads. No compiler sees what a command hands over,
  so a test of the extension ties both ends.
- The commits of the lenses on visible lines are looked up by the blame, in one request with that of the cursor: `commitsOf` gives
  them, and `onCommits` tells that they are others.
- Code lenses (card `len-18`) sit on the outer declarations: functions, methods, constructors, classes, interfaces, enums, types,
  and the variables and properties that hold a function. What is inside of a function is a part of it and gets none, so that
  the lens is above the function that people look for and not above a callback in it. Of a class its methods have lenses as
  well. The members of an interface or an enum have none in JavaScript and TypeScript, where they are signatures and values; in
  another language, such as Java, they can have bodies, and its methods have lenses.
- VS Code gives every `const` and every type of TypeScript as a variable, so `holdsFunction` tells by the code what one holds, without a
  compiler: a function, or what a call makes of one, such as `memo(() => …)`. A function inside of an object, a list, a class or a
  type does not count, also a type after `as` or `satisfies`; an object is walked into, and its methods get lenses. Unformatted code can
  mislead it, as `a<b ? () => 1 : c` does, and then a lens is missing. A signature that gives an object, such as `run(): { a: 1 }` in
  the arguments of a type, looks like a method with a body and has a lens. This is done only for the languages whose code is that of JavaScript (`languageTraits`):
  the same signs mean other things elsewhere, as in a text of Python or a table of PHP.
- A callback at the outside of a file has a lens, such as that of `describe` in a test, and one inside of a variable has none. A
  line has the lenses of one declaration, the outer one, since those of two would mix. The selectors of CSS, SCSS and Less
  come as classes and get none.
- Form A (`recentChangeAndAuthors`, the default) reads `Ann (You) and 2 others | 1 month ago | PR #12`: who made the latest
  change of the symbol's lines by author time, when, and its pull request. The three are read as one sentence, so the name is
  that of the author of this very commit, also when another one wrote more lines. The others are the further authors of the lines
  that are there, counted by mapped mail. The user's own name has its mark from `tools/commit-facts`.
  Form B (`recentChange`) leaves the author out.
  Uncommitted lines do not count; a symbol of only uncommitted lines shows
  `$(edit) Not committed yet`. The space after an icon is a no-break space, because VS Code drops an
  ordinary one there. The text is filled when VS Code resolves a visible lens,
  so names are read only for the commits of visible symbols. The time lens opens the
  latest commit; the authors lens shows the history of the function in the side bar
  (card `len-27`), which names the others as well. Each lens does one thing, what
  its text names, and its tooltip says what that is. The lenses change
  when the table changes. While a text that was written anew is blamed, as after a checkout, the provider keeps the
  question open, for `CODE_LENS_POLICY.waitMs` (3,000 ms) at most: VS Code leaves the lenses it has until then, and an
  empty answer would move the text up and down. It drops those inside the changed lines by itself. When the text changes
  once more, it gives up its question before it asks the next one, so a question that was given up changes nothing here. Without
  symbols yet, the provider asks again 500, 2,000 and 5,000 ms later.
- A lens of its own names the pull request of the latest commit, as `$(git-merge) PR #12` behind the
  time, only while a number is known (card `len-25`); every other state has none,
  because the hover and the side bar tell it. It opens the page of the pull request, asks GitHub again
  while the page is not known, and is no button where asking could change nothing. VS Code draws a separator
  beside a lens without a title too, so this lens is not given at all without a number, nor for the commit at which a shallow clone ends:
  git names that one for every older line, and a lens has no room to say so. The time and the number of authors stay, as at the line end:
  they are what `git blame` says, and the hover of a line says that it can be older. The blame tells such a commit with its table. It is not looked up for a lens either. What is given is
  decided from the names an earlier lens of the document read, and it joins `CODE_LENS_POLICY.redrawMs` after the time. Only the latest commits of lenses VS Code resolved
  are looked up, while the line of their lens is visible: VS Code does not tell when a lens
  leaves the screen, and else every reference change would ask about all it ever drew. The lenses are drawn again `CODE_LENS_POLICY.redrawMs` (100 ms, not measured) after the
  first of some answers, and only when a shown slot differs from what is known now: a lens
  drawn again is resolved again, so drawing for every change of a trace could go on for ever.
  Answers that come further apart than that each cause a redraw; batches make this rare.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-code-lens-provider — the lenses in VS Code

- Each lens does what it names and says so: the pull request, the latest commit on its own line, the
  whole-file blame; the pull request joins once its number is known, without a redraw after that;
  it does not for the commit at which a shallow clone ends, nor is the one looked up that stood at its line before; there are no lenses without an answer, but those of before stay while a new text is blamed, also when it changes again meanwhile, and an icon in an author's name stays text. A file that was closed is asked for
  its symbols anew.

### AC-code-lens-targets — which declarations have lenses

- By the symbols that VS Code gave for files of `__tests__/fixtures`: the outer functions, classes, types and holders of a
  function, and nothing inside of a function; no selector of a style sheet; one for a line. Types, texts, comments and
  regular expressions with `=>` in them do not make a function.

### AC-code-lens-texts — code lenses

- A
  symbol's latest change goes by author time, its author is the one that is named, and the others are counted by mapped
  mail, in any table the same as line by line; the user is marked; both forms and the uncommitted symbol read as stated; nothing shows
  before the names are known.

### AC-code-lens-pulls — pull requests in the code lenses

- The three grades with a number make a slot and no other state does; what pressing it does, by
  what is known; a commit shown by a lens
  is watched while the line of the lens is visible; answers redraw together, once, and only for a changed slot.

## Last Updated

With every change to a text, a rule or a trigger above.
