# code-lens — Who Changed a Declaration

## Purpose

Shows above a function, a class or a type when it changed last, who wrote it and which pull request brought the latest change. This
file records only the boundary; `DETAIL.md` has the rules.

## Always do

- Take the blame of a document from `blame`, by its entry point, and never read one.
- Read names only for lenses that are seen.
- Give each lens one thing to say and to do.

## Ask first

- Another lens above a declaration: each takes room in every line of code that people read.

## Never do

- Start git or send HTTP; data comes through the injected dependencies.
- Give the lens of a pull request without its number. VS Code draws a separator also beside a lens that has no text.
