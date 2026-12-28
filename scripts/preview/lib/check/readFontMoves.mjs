/**
 * Runs in the page: tells which elements are elsewhere, or have another width, while no icon has its font, as before that
 * has come. The page is as it was afterwards.
 */
export function readFontMoves() {
  const icons = [...document.querySelectorAll('.codicon')];
  const every = [...document.querySelectorAll('main *')];
  const places = () =>
    every.map((one) => {
      const { width, x } = one.getBoundingClientRect();
      return [x, width];
    });
  const setFont = (family) =>
    icons.forEach((one) => {
      // The policy of the page lets no style be added, but one on an element.
      one.style.fontFamily = family;
    });
  const before = places();
  setFont('none');
  const without = places();
  setFont('');
  // The check for texts of others takes an empty one for a style as well.
  icons
    .filter((one) => one.getAttribute('style') === '')
    .forEach((one) => one.removeAttribute('style'));
  const moved = every.filter((_, at) =>
    before[at].some((from, side) => Math.abs(from - without[at][side]) >= 0.5),
  );
  const names = moved.map((one) => one.className || one.localName);
  return `${icons.length > 0 ? 'icons' : 'no icon'}: ${names.length === 0 ? 'nothing moves' : `moved ${names.join(', ')}`}`;
}
