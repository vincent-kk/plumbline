# safe-text — Contract

## Requirements

- `escapeHtml` makes a text safe inside an element and inside a quoted attribute, `webAddress` as the
  target of a link, `nameToken` as a class, `colorName` as a color and `styleAddress` as an address of a
  style. Each is for its place only: a text that is safe in an element is not safe in a style.
- `piece` joins texts of the code with pieces that are safe already. It takes no plain text.
- `writePage` takes `Html` only. The type and the lint rules stop another way that is taken by accident,
  not one that is taken on purpose: `Html` is a string, and a cast makes one of anything.
- The content policy allows no remote content, an image only when it is embedded, and no style or
  script without the nonce. A page needs a new nonce each time it is written.

- Four functions make a text of somebody else readable as what it is, and none makes it safe in HTML.
  `cleanText` drops what turns the direction of writing or controls a terminal, for a title in a line.
  `shownText` keeps a mark in the place of each, so that nobody takes the rest for the whole.
  `cleanName` marks spaces and characters without a width as well: in a sentence, a name with spaces could
  end the sentence and begin another. `messageText` also leaves no link: VS Code draws `[words](address)` in a message as one,
  which can run a command. What is copied or sent keeps the text as it is.

## API Contracts

- `escapeIcons` keeps `$(name)` in a text of somebody else as text where VS Code would draw an icon. `statusLine` puts an icon
  before a text and `keepIconSpace` keeps the space behind it, which VS Code drops from a title.
- `cutColumns` cuts by columns and counts a wide letter as two, about as wide as fonts draw it, and `upTo` by
  letters, for the amount that is read; both mark the cut with `ELLIPSIS`. `cutBeforeNumber` cuts a title by columns too and keeps
  the number of a pull request at its very end whole, as in `Let a house carry a… (#18)`: by it a commit is found on GitHub.
- `errorName` names an error for the log by its code or its class, since a message can hold a path or what git said.
- `index.ts` gives the functions above, `contentPolicy` and the type `Html`. A piece of a page is sent by
  its own feature, which has to send nothing but `Html`.

## Acceptance Criteria

### AC-safe-text-gates — what others wrote

- Hostile texts have no sign that ends an element or an attribute; only web addresses are links; a name
  cannot leave a class, a color or an address of a style.

### AC-safe-text-policy — what a page may load

- Nothing by default, embedded images, and styles and scripts with the nonce; no part that it is given can add a rule. The page that is written is the one that was given.

### AC-safe-text-texts — texts of others that are read by the user

- Characters that turn or control the text are dropped or marked, spaces of every kind are seen in a name, and
  other scripts and pictures stay. A title that is cut keeps the number of a pull request at its end, and one that fits stays as it is.

## Last Updated

With every change to a gate, the content policy or what writes a page.
