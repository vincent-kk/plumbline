# safe-text — What a Page of the Extension May Be Given

## Purpose

Draws nothing itself. It holds the one way in which a text gets into a page that VS Code shows for the
extension: the functions that make a text safe, the content policy, and the write. Every feature with a
page of its own uses it, so that one mistake cannot be made in one of them alone. It also has what a text of somebody else
needs in a title, a list, the log of VS Code or a terminal, which such a text could else steer.

## Always do

- Take every text as written by others: messages, names, titles, paths and addresses are.
- Give the type `Html` only to what is safe where it will stand.
- Import nothing of `vscode`: `writePage` takes whatever has an `html`. The scripts of the pages and programs
  without an editor use this module too.

## Ask first

- Letting a page load anything more, in the content policy.
- Another function that makes `Html` of a text, or another place that writes a page.

## Never do

- Know a feature, or draw a part of its page.
- Repair a text. It is shown as it is, or it is not a link.
