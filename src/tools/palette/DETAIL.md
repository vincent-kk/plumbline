# palette — Contract

## Requirements

- Another color for the product is a change of the values in `constants/palette.ts`, and of the defaults of `plumbline.accent` in the
  manifest, which cannot take them from here. A test of the extension holds the manifest to the palette.
- The steps between the shades are about equal to the eye, measured in OKLab, so that two neighbors can be told apart anywhere in
  the row.
- The faintest shade is the closest to the ground, and never lost in it: a file that is old all over would look as if nothing were
  on. The users of the shades hold them to the grounds that they are drawn on.

## API Contracts

- `PALETTE` has the colors by kind of theme, under the names that the manifest has for the kinds.
- `shades` are five shades of the color of the product, the strongest first.
- `apart` is for what is no shade and must not be taken for one, as lines that are not committed.
- The values are plain and not colors of a theme, since an image and the scroll bar cannot read those.
- `ACCENT_COLOR` names the color for a page, where a style can read the theme: `plumbline.accent`, which is the strongest shade until the user or
  a theme sets another one. It says where the user is and what is new. A count has the badge color of the theme instead, to be read
  as the badges of VS Code are.
- A user who sets `plumbline.accent` changes the pages alone. The heatmap keeps its shades, so the two can differ: a set color
  gives no other shades that are known to be told apart.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-palette-shades — colors that can be told apart

- In every kind of theme the steps between the shades are wide enough and about equal, and `apart` is far from each shade.

## Last Updated

With every change to the colors of the product.
