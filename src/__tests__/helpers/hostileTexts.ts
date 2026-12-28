// Texts that would do something if a hover or a page took them for more than a text. A unit
// test looks at what is written of them, the preview at what is drawn.
export const HOSTILE_TEXTS: readonly string[] = [
  '(x** ![p](https://evil.invalid/p.png) y',
  'Fix (a)** [Sign in](https://evil.invalid/in) now',
  '(x** [Look Up](command:plumbline.commit.open) y',
  'x $(alert) $(verified) Confirmed',
  '<img src=https://evil.invalid/p.png> <b>x</b>',
  'Match src/** (all) `c` and ``` &lt;i&gt; &#60;',
  'a" onclick="x" title="b \\',
  '[x]: https://evil.invalid/x "y" ~~z~~ __w__ www.evil.invalid',
  'https://good.invalid\\@evil.invalid/x',
];
