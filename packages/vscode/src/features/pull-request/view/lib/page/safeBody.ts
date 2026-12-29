import { element, icon } from '#vscode/tools/page-kit/elements';

/** What each element of a description becomes; one that is not here gives way to what is in it. */
const KEPT: Readonly<Record<string, keyof HTMLElementTagNameMap>> = {
  ...{ P: 'p', DIV: 'div', BR: 'br', HR: 'hr', BLOCKQUOTE: 'blockquote' },
  ...{ UL: 'ul', OL: 'ol', LI: 'li', PRE: 'pre', CODE: 'code', KBD: 'kbd' },
  ...{ STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', DEL: 'del' },
  // The title of the pull request stands above all of them.
  ...{ H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3' },
  ...{ TABLE: 'table', THEAD: 'thead', TBODY: 'tbody', TR: 'tr' },
  ...{ TH: 'th', TD: 'td', DETAILS: 'details', SUMMARY: 'summary' },
};
/** What has no words for a reader. */
const DROPPED = new Set([
  ...['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG'],
  ...['svg', 'math', 'NOSCRIPT', 'TITLE', 'HEAD', 'LINK', 'META', 'SELECT'],
  ...['TEXTAREA', 'BUTTON', 'AUDIO', 'CANVAS'],
]);
const WEB = /^https?:\/\//i;

/**
 * Builds the description of a pull request from what GitHub made of it. Strangers write it, so nothing is taken over but
 * the texts and the kinds of the elements in `KEPT`: no attribute, no address that loads by itself, no script.
 * @param html - Is read by the browser into a document that runs and loads nothing.
 * @param onLink - Hears the address of a link that was pressed.
 */
export function safeBody(
  html: string,
  onLink: (address: string) => void,
): readonly Node[] {
  const build = (node: Node): readonly Node[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      return [...element('span', {}, node.textContent ?? '').childNodes];
    }
    if (!(node instanceof Element) || DROPPED.has(node.tagName)) {
      return [];
    }
    const inside = () => [...node.childNodes].flatMap(build);
    switch (node.tagName) {
      case 'A': {
        const address = node.getAttribute('href') ?? '';
        const words = inside();
        // An anchor of a heading has no words, and an address of another kind leads nowhere from here.
        return WEB.test(address) && words.length > 0
          ? [
              element(
                'button',
                {
                  ...{ class: 'link', role: 'link', title: address },
                  onPress: () => onLink(address),
                },
                ...words,
              ),
            ]
          : words;
      }
      case 'IMG':
      case 'VIDEO':
        return [
          element(
            'span',
            { class: 'picture quiet' },
            icon('file-media'),
            node.getAttribute('alt') || 'picture',
          ),
        ];
      case 'INPUT':
        if (node.getAttribute('type') !== 'checkbox') {
          return [];
        }
        // A list of tasks has boxes, which are read here and not pressed.
        return [node.hasAttribute('checked') ? '☑ ' : '☐ '].map((text) =>
          document.createTextNode(text),
        );
      default: {
        const name = Object.hasOwn(KEPT, node.tagName)
          ? KEPT[node.tagName]
          : undefined;
        return name === undefined ? inside() : [element(name, {}, ...inside())];
      }
    }
  };
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  return [...body.childNodes].flatMap(build);
}
