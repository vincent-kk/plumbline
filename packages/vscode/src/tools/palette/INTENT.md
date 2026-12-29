# palette — The Colors of the Product

## Purpose

Holds the colors that are the product's own, for each kind of theme, in one file. Another color for the product is another
value in `constants/palette.ts`, which the manifest repeats for the one color that a user can set.

## Always do

- Take a color of the product from here, wherever it is drawn. A second copy would keep the old color after a change.
- Give every kind of theme its own values: what is seen on a dark ground is lost on a light one.

## Ask first

- Another value. The user of the product knows it by its colors.

## Never do

- Hold a color that has a meaning of its own, as those of the states of a pull request, of added and removed lines, and of warnings and
  errors.
- Take the place of the theme where VS Code has a color for the same thing: the focus, buttons, links and picked rows.
