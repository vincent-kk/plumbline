import { setText, element } from '#vscode/tools/page-kit/elements';

/**
 * Creates what tells a screen reader of something once. Every drawing replaces the page, and a text that comes with a new
 * element is passed over by some readers and read again by others, so this one stands beside the page and stays.
 * @returns Says a text; an empty one lets the same text be said again later.
 */
export function createAnnouncer(page: HTMLElement): (text: string) => void {
  const place = element('div', { class: 'heard', role: 'status' });
  page.after(place);
  return (text) => setText(place, text);
}
