import { piece } from '@plumbline/core/tools/safe-text';

/**
 * Runs in the page of `Commit Details`. It puts the pieces of the host in place, keeps for one commit what
 * the user opened, scrolled to and focused, and names the act of a pressed button. A piece that comes while a button is held
 * waits for its release, as `createPressHold` of `tools/page-kit` has it for the other pages: this script cannot import that.
 */
export const PAGE_SCRIPT = piece`
const host = acquireVsCodeApi();
const main = document.querySelector('main');
let state = host.getState() ?? {};
const save = (more) => host.setState((state = { ...state, ...more }));
// What tells an element from others: its act or its address; the rest is the button that unfolds.
const nameOf = (one) => [one.dataset.act, one.dataset.at, one.getAttribute('href')].join(' ');
const namedAs = (name) => [...main.querySelectorAll('a, button')].filter((one) => nameOf(one) === name);
const fold = () => {
  const body = main.querySelector('.body');
  const more = main.querySelector('.more');
  if (body === null || more === null) {
    return;
  }
  const isOpen = state.isOpen === true;
  body.classList.toggle('folded', !isOpen);
  more.textContent = isOpen ? more.dataset.less : more.dataset.all;
  more.setAttribute('aria-expanded', String(isOpen));
  more.hidden = !isOpen && body.scrollHeight <= body.clientHeight + 1;
};
const show = (data) => {
  const isSame = data.key === state.key;
  // Focusing an element would take the focus from the editor.
  const held = document.hasFocus() && main.contains(document.activeElement) ? document.activeElement : undefined;
  const name = held && held !== main ? nameOf(held) : undefined;
  const at = name === undefined ? 0 : namedAs(name).indexOf(held);
  main.innerHTML = data.html;
  if (!isSame) {
    save({ key: data.key, isOpen: false, scroll: 0 });
  }
  fold();
  scrollTo(0, state.scroll ?? 0);
  if (held) {
    const same = isSame && name !== undefined ? namedAs(name) : [];
    // The place that was just given back would else be left for that of the button.
    (same[at] ?? same[0] ?? main).focus({ preventScroll: true });
  }
};
// What holds a button: the pointer, or the space bar. A browser makes no click of a press whose button was replaced.
let held;
let waiting;
let timer;
const letGo = () => {
  clearTimeout(timer);
  held = undefined;
  const data = waiting;
  waiting = undefined;
  if (data !== undefined) {
    show(data);
  }
};
const letGoIn = (ms) => {
  clearTimeout(timer);
  timer = setTimeout(letGo, ms);
};
const hold = (by) => {
  held = by;
  // Its release can be lost, as outside of the window.
  letGoIn(2000);
};
// The click comes in the same task as the release.
const release = () => held && letGoIn(0);
addEventListener('pointerdown', ({ button }) => button === 0 && hold('pointer'));
addEventListener('pointermove', ({ buttons }) => held === 'pointer' && (buttons === 0 ? letGo() : hold('pointer')));
addEventListener('keydown', ({ key }) => key === ' ' && hold('key'));
addEventListener('pointerup', release);
addEventListener('keyup', ({ key }) => key === ' ' && release());
for (const end of ['pointercancel', 'blur', 'visibilitychange']) {
  addEventListener(end, letGo);
}
addEventListener('message', ({ data }) => {
  if (data?.kind !== 'show') {
    return;
  }
  if (held === undefined) {
    show(data);
  } else {
    waiting = data;
  }
});
document.addEventListener('click', ({ target }) => {
  if (target.closest('.more')) {
    save({ isOpen: state.isOpen !== true });
    fold();
    return;
  }
  const pressed = target.closest('[data-act]');
  if (pressed) {
    const { act: name, at } = pressed.dataset;
    host.postMessage({ kind: 'act', name, key: state.key, ...(at && { at: Number(at) }) });
  }
});
addEventListener('scroll', () => save({ scroll: scrollY }));
new ResizeObserver(fold).observe(document.body);
host.postMessage({ kind: 'ready' });
`;
