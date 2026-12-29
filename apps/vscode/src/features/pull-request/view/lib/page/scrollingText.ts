import { element } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { PullAbout } from '../../types/told';
import type { PageParts } from '../../types/reviewing';
import { safeBody } from './safeBody';

/**
 * Makes the text of a pull request in a place of its own height, where it scrolls. Its end is faint while there is more.
 * @param look - The class that says how high it may be.
 */
export function scrollingText(
  { bodyHtml, number }: PullAbout,
  look: string,
  say: PageParts['say'],
): HTMLElement {
  const words = safeBody(bodyHtml, (address) => say({ kind: 'link', address }));
  const hasWords = words.some(({ textContent }) => textContent?.trim());
  const text = element(
    'div',
    {
      class: `body scrolls ${look}`,
      ...{ role: 'region', label: TEXTS.description },
    },
    ...(hasWords ? words : [element('p', { class: 'quiet' }, TEXTS.noBody)]),
  );
  text.querySelectorAll<HTMLElement>('.link').forEach((link, at) => {
    link.dataset.key = `link ${at} of ${number}`;
  });
  text.querySelectorAll('pre').forEach((code, at) => {
    code.dataset.key = `code ${at} of ${number}`;
  });
  text.tabIndex = 0;
  text.dataset.key = `text of ${number}`;
  const tell = () => {
    const below = text.scrollHeight - text.clientHeight - text.scrollTop;
    text.classList.toggle('goes-on', below > 1);
  };
  text.addEventListener('scroll', tell, { passive: true });
  const sizes = new ResizeObserver(() => {
    // A text that a new drawing took away is told that it has no size.
    if (text.isConnected) {
      tell();
    } else {
      sizes.disconnect();
    }
  });
  sizes.observe(text);
  return text;
}
