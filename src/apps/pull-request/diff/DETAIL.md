# pull-request/diff — Contract

## Requirements

The requirements are the cards `prd-1` to `prd-8`. The diff that really landed is not here yet.

## API Contracts

- `openPullDiff` asks for the facts, brings the commits, finds the base and reads the changes.
  What it shows is the diff the pull request proposes: its end is always the head.
- Commits are fetched by id. The base branch may be gone, its remote-tracking reference may be
  old, which mixes foreign files into the diff of a pull request that merged the new one, and a
  name from the answer could write a reference here. What the repository has is not fetched.
- Only when the server clearly refuses an id is the head fetched once more by the number of the
  pull request. After any other failure a second try would only repeat it, or ask for a password
  twice. When that head is newer than the facts, they are asked once more.
- The commit to compare with, for a head H:
  - merged by a commit whose later parent is H: the merge base of its first parent and H, or of
    the second when the first is H;
  - merged otherwise, by a squash or a rebase: the merge base of that commit and H;
  - not merged, or when the above gives H itself or nothing: the merge base of the base commit
    and H. H itself comes out when its commits were pushed to the base branch as they are.
  - When that gives H or nothing too, there is no base. An empty diff would look like a pull
    request that changes nothing.
- Branches that merged each other have several such bases, and git names one of them. The diff
  then may hold changes of the base branch while its counts equal GitHub's, so `severalBases`
  tells it apart from `differs`.
- `differs` holds both counts when git's files or lines are not GitHub's. The diff is still
  given, because it may be useful, but it must not pass for GitHub's.
- In a shallow clone git takes the cut end of the history for its beginning and can name an
  older common commit without an error, with counts that may equal GitHub's. When the history
  between that commit and the two is cut, there is no base. A `.git/info/grafts` file does the
  same and is not looked for.
- The user's `reference-transaction` hook runs at a fetch, with nothing in it; no other hook does.
- A head that is a tag of the base commit gives an empty diff when GitHub counts nothing either.
- Attributes such as `-diff` in the checkout or in the user's attributes file take the lines of a
  file out of the counts; `differs` then tells it.
- A binary file has no line counts; a submodule, a link and a change of the mode alone are files
  of the diff too. Paths are read as UTF-8, as in the rest of the extension.
- `visibleFiles` drops what the rules exclude. A renamed file is judged by its new path and stays
  a renamed file: with the rules on the diff itself git would show it as added once its old path
  is excluded. A rule without a slash holds in every folder (card `prv-5`), for the files of
  that name and for what is in folders of that name; a rule that ends in a plain name holds for
  what is in it too. Braces are a choice, as in VS Code's own globs; a backslash makes one a plain letter and does not go to git, which on Windows would take it for the end of a folder. A rule that comes to the top of the
  repository, such as `./`, is ignored, since git would hide every file by it.
- A rule git would take without an error and never match is refused as `rule-unsupported`: one
  that begins with `!`, and braces that are nested, unpaired or make more rules than
  `EXPANDED_RULES_MAX`. The user would otherwise look at files they believe hidden.
- Each file has the full id of its new content, so that a view can tell whether a file on the
  disk is the head's without asking git.
- A failure carries no text of git: it may hold an address with a password.
- git signs in to the host by itself, apart from the token of `github`. `git-sign-in` tells that
  case, so that the user is not sent to a sign-in that already works.
- `ssh` has no terminal here to ask about a host it has not met, so `git-host-key` tells that one
  case. A key that has changed or was revoked is not it: the user must not be led to accept it, and only the
  failed fetch is told.

- `listCommits` gives the commits of a pull request from the repository, with the names that `.mailmap` gives, the oldest first and none before one that it is
  built on. GitHub has the same ones, so that no request is needed for them.
- `changedLines` gives the lines of the new side on which GitHub takes a comment: the changed ones and three around them.
  A comment on another line would have it refuse the whole review.

### Changes in comments alone

- A line of code that is told as a comment is a defect, and a comment that is not told is only a nuisance. So a file with
  an error in its syntax, a language that nobody described and a file of more than 1 MB are not judged at all.
- A change is one of comments when all of these hold (cards `prd-4`, `prd-6`):
  - Its lines hold no token of the code, on both sides. An empty line counts as a comment, but not inside of a template or
    of the text of JSX.
  - The old file has the same tokens when this change alone is made in it. The two lines `/*` and `*/` around code
    look like comments and take the code out.
  - The same holds for all such changes made together in the old file, and taken back together in the new one: one can
    begin a comment that another ends. If it does not hold, nothing of the file is told.
  - No directive can speak of it: none among the comments up to the code on both sides, in the line before or after, or
    that counts the line, as `v8 ignore next 3` does. A comment between `eslint-disable-next-line` and its line turns
    the directive to another line. The list is `constants/directives.ts`; a comment that only names a linter
    is taken for a directive too.
  - In JavaScript, every tag of a comment is code, in its order and with its type and name, and the words behind it are
    not. The compiler takes types from tags, and any tag, also one that it does not know, can end the list of another. So
    the words of the tags are compared as they are written, besides what the compiler makes of them and what it
    finds wrong: it leaves out a tag that stands where it must not.
  - In both languages, the names that `{@link}` and `@see` lead to are the same, with the tags around them. Each counts as a
    use of an import, which `noUnusedLocals` would else tell. Other tags mean nothing to the compiler in TypeScript.
- The file is not read again for this. A parser that has read a token goes on as before when there are only comments
  that end, up to the next token, so it is enough to look at the space between two tokens with the changes in it. Beside
  the text of JSX and before a `#!` line that is not so, and nothing is told there.
- A comment in the braces of JSX is not told, because the braces are code. These are few: 4 of 20,381 changes in a
  repository with much JSX.
- A text is not judged when others can read it otherwise than the compiler: a line end that git, VS Code and the
  compiler do not all know, such as a lone `\r`; `<!--`, which begins a comment in a script; `<//`, of which the compiler does not list the line in the end tag of JSX; two kinds of space that an
  engine refuses; and `/` or `/=` after the word `await`, which is a name in a script.
- Both texts and the changes come from one diff with all lines, so their line numbers cannot belong to other texts.
- `isCommentsOnly` is for hiding a file, so it holds only when nothing else of the file changed: a file with
  another name or mode, a new one, a deleted one, and one that the attributes of the user call binary are never hidden by it.
- The compiler runs in a thread of its own: it takes about 150 ms to load and up to 100 ms for a large file, in which
  no extension of the window could do anything. The thread starts with the first file and ends after a minute
  without one. That gives back its memory, though only ten to twenty seconds later. What it holds itself is little; most of
  the rest is space for new objects, which is limited. A file at which it dies or does not answer counts as one that cannot be parsed
  and is remembered, so that it does not end the next thread too; after three such failures none is started
  any more in this window.
- A verdict knows the new text that it was made of, because the file can stand open with another one, in which the same
  numbers are other lines. It holds a mark of it and nothing that leads to the text: 5,000 verdicts are remembered. The mark leaves out what VS Code changes without changing a line: a byte order mark, and
  line ends, which it makes the same in a file that mixes them. Any other difference makes another mark, also that of a
  file in another encoding: nothing is told of its lines then, which is only a nuisance.
- A verdict is remembered by the ids of both contents, so that a filter and a comparison can ask apart from each other.
  What could not be read is asked again. A file that somebody waits for goes before those of a filter.
- `judgeAll` reads the files of a filter together, since a pull request can have thousands and two processes for each
  take most of the time. The answers must be those that each file has alone:
  - The sizes are asked for first, in one call, and nothing over the limit is read. One diff of the two commits then
    gives the texts of a portion of the files. Its parts are found by the ids of both contents and not by a path, so a
    text cannot get to another file, whatever git takes for renamed in a portion.
  - Alone, a file is read by its ids, to which no attribute of its path speaks. In the diff of two commits the
    attributes of the user can keep a text away, or have a binary content printed as one. So a file without a text there, or
    with a zero byte in it, is read alone.
  - A portion is limited in files, bytes and letters of its paths, since all of it is in memory at once and the
    command line of Windows ends at 32,767 letters. One portion is read at a time, so that a filter holds one place among
    the processes, and between two of them it hears that nobody waits any more.
- TypeScript and JavaScript are read by the compiler. Any other language is read by its marks (card `prd-8`), which the
  caller gives as `CommentSyntax` and the user can change:
  - The reader knows strings and comments and no grammar, so that no mark of the one is taken for the other. Code within
    a string is read too, since it can hold strings and brackets of its own.
  - A mistake about one line does no harm, because a line with any code is shown. So only what goes over lines matters. A
    string or a comment that does not end as it has to, and a file that `unless` speaks of, make the file not judged.
  - `unless` is for what the marks cannot tell: characters of Java by their numbers, a branch of C# that `#if` leaves out,
    whose text nobody reads as code, a comment of C that a backslash takes to the next line, code in some strings of C# and
    Python, and a file of Go with C in it. It costs little but for `#if`, which one in six files of C# had.
  - What only looks empty can be code. An empty line or a comment after a backslash at the end of a line is not told.
  - `keep` has the directives of the language beside those of `KEPT_ANYWHERE`. The words of a documentation comment are
    words, but for examples that are run, as in Rust.
  - Scala is not among the defaults. An empty line can change what the next one means, in more places than can be listed, and
    XML stands in the code without a mark.
  - Go, Python, C, C++, Rust and Swift are compared with the scanner or the compiler of the language over real sources by
    `scripts/verify/comment-syntax`. Java, Kotlin and C# were compared with the lexers of `javac`, of the Kotlin compiler and of
    Roslyn, over real files and generated ones. Dart is known by its specification and the programs of the tests alone.
  - What a tool reads in a comment is known only as far as `keep` names it. The help that some libraries make of
    documentation comments counts as words.
  - The expressions run in the thread only. One that takes too long ends it like a file that is too deep, and three of
    them end the judgement in this window.
  - The verdict is remembered with the marks, so that a changed setting is judged anew.
- `withoutComments` tells of a file without a comment to leave out that it is whole (`isWhole`), so that nobody opens a copy of it.
- `withoutComments` takes out whole lines of comments, the comments behind and within code, and nothing else: empty lines
  stay, and so does each line end after code, which can end a statement. Directives stay, and in JavaScript comments with
  tags, so that two texts are the same only when their code and all of these are. In a language that is known by its marks
  only whole lines go: a mistake within a line would else take code away. All comments beside a directive stay there, since
  it can speak of them, as the mark before an example does.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-pr-diff-base — which commit a pull request is compared with

- Open, with the new base merged in, merged by a commit, by a squash, by a rebase and by a push
  of its own commits, closed, and with a deleted base branch: files and lines are GitHub's, and
  none of them is shown as an empty diff. Several bases are told.

### AC-pr-diff-shallow — a history that is cut

- No base when the cut may hide one, and none refused in a full clone for having two beginnings.

### AC-pr-diff-fetch — how the commits arrive

- No reference and no other trace; nothing is fetched twice; the second try only after a clear
  refusal; facts older than the head are asked once more; each failure gets its kind.

### AC-pr-diff-changes — what counts as a change

- Contents a partial clone cannot fetch are told as a sign-in when that is the reason.
- Renames, binary files, submodules, links, modes and odd names; counts that differ are told;
  the user's settings change nothing and start nothing.

### AC-pr-diff-filters — what the rules hide

- The old, the new or both names of a renamed file; rules without a folder; braces;
  a rule git refuses, and one it would never match; nothing is fetched.

### AC-pr-diff-reads — what a review reads of the repository

- The commits of a branch with a merge, and none of its base; the lines that take a comment in a changed, an added, a deleted
  and a binary file.

### AC-pr-diff-code-is-shown — code that looks like a comment

- Code that is commented in or out, code beside a comment, a template, a string over two lines, and a product and a
  generator whose line begins with a star are never told.

### AC-pr-diff-jsx-is-shown — the text of JSX that looks like a comment

- Its lines, the empty ones among them, and a comment in braces are never told.

### AC-pr-diff-together — changes that are harmless one by one

- All that is told leaves the code of both sides, made in the old and taken back in the new, for many texts.

### AC-pr-diff-kept-code — lines in the place of others

- What is said to keep the code does so when the file is read again, and nothing else does, for many texts.

### AC-pr-diff-comments — changes in comments alone

- Their lines on both sides, also beside a change of code.

### AC-pr-diff-unsure — texts that are not judged

- An error in the syntax; line ends, spaces and words that not all read alike.

### AC-pr-diff-directives — comments that tell a program something

- Each kind is known by its words; a change of one, in one or beside one is not told.

### AC-pr-diff-directive-reach — a directive further away

- One among all comments up to the code; the lines that one counts.

### AC-pr-diff-typed-comments — comments of JavaScript that tell a type

- Words for people may differ, and nothing that the compiler reads; the same comments in TypeScript may.

### AC-pr-diff-linked-names — names in comments

- Another name, one more or less, and the same one elsewhere are told as code; other words around it are not.

### AC-pr-diff-without-comments — a text without them

- Whole lines, parts of lines and comments over several lines; every token of the code is there afterwards, in real files.

### AC-pr-diff-stripped-code — what a text without comments still tells

- Two of them are the same only when the tokens, the directives and in JavaScript the comments with tags are, for many
  texts.

### AC-pr-diff-languages — languages that are known by their marks

- In each language of the default setting: marks of comments in strings of every kind, strings over lines, code in strings,
  nested comments; what cannot be told is not judged; a large file is read in one go.

### AC-pr-diff-syntax-changes — changes in such a language

- What a compiler or a tool reads is shown, and words alone are hidden; all that is told leaves the code of both sides, for many
  texts; a text without comments keeps each line with code as it is.

### AC-pr-diff-compiler-thread — the thread of the compiler

- One thread for all questions, which ends when nothing is asked; a text that ends it or is not answered; no more
  threads after too many failures; the compiler in no other file of the extension, and named in `NOTICE.md`. A
  question for which the system gives no thread is answered as not judged, and the next one tries again.

### AC-pr-diff-shared-jobs — work that several wait for

- Done once; goes on while one caller waits; the user before the background.

### AC-pr-diff-comment-judge — the judge as a whole

- Real contents of git and the real compiler; other languages by their marks, and anew when these change; each reason not to judge; other names and modes; what is remembered.

### AC-pr-diff-files-together — many files read at once

- The same answers as alone: renamed files, the same contents twice, texts that look like a diff, odd paths and ends of
  lines, zero bytes, attributes and settings of the user; no program of the user runs. Few calls of git, none for what is
  known; an end between two portions; the file of the user goes first; no text is held by a verdict.

## Last Updated

With every change to how the base is found, what is fetched, or what a failure tells.
