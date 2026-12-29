import type { Search } from '#vscode/features/graph/host';
import { element, icon, setText } from '#vscode/tools/page-kit/elements';
import type { IconName } from '#vscode/tools/page-kit';
import { BAR_WORDS } from '../../constants/barWords';
import { foundText, type FoundPlace } from '../words/foundText';

/** What the presses in the box do. */
export interface FindBoxNeeds {
  readonly onSearch: (search: Search) => void;
  /** Goes to the next or the last row that was found. */
  readonly onStep: (by: 1 | -1) => void;
  /** Hears that the box was closed; what had the focus is gone then. */
  readonly onClose: () => void;
}

/** The box that commits are looked for in, as the one of an editor. */
export interface FindBox {
  readonly root: HTMLElement;
  /** Shows it with the words of the last time, or takes the focus back when it is open. */
  open(): void;
  /** Looks for the words again, as in another repository; nothing while it is closed or empty. */
  searchAgain(): void;
  tellFound(found: FoundPlace | undefined): void;
  /** @param most - The most characters that can be looked for. */
  limit(most: number): void;
}

/** Creates it, closed. */
export function createFindBox({
  onClose,
  onSearch,
  onStep,
}: FindBoxNeeds): FindBox {
  const input = element('input', { label: BAR_WORDS.find });
  input.placeholder = BAR_WORDS.find;
  input.title = BAR_WORDS.findWhere;
  const options = { isCaseSensitive: false, isPattern: false };
  const search = () => onSearch({ text: input.value, ...options });
  const button = (name: IconName, title: string, onPress: () => void) =>
    element('button', { title, label: title, onPress }, icon(name));
  const option = (
    name: IconName,
    title: string,
    field: keyof typeof options,
  ) => {
    const made = button(name, title, () => {
      options[field] = !options[field];
      made.setAttribute('aria-pressed', String(options[field]));
      search();
    });
    made.classList.add('toggle');
    made.setAttribute('aria-pressed', 'false');
    return made;
  };
  /** Turns while the first search reads all titles, which takes a second in a large repository. */
  const reading = element('span', { class: 'glass' }, icon('loading'));
  reading.setAttribute('role', 'img');
  reading.setAttribute('aria-label', BAR_WORDS.readingTitles);
  reading.hidden = true;
  const count = element('output', {});
  const close = () => {
    root.hidden = true;
    onClose();
  };
  const root = element(
    'div',
    { class: 'find', role: 'search', label: BAR_WORDS.findLabel },
    element(
      'span',
      { class: 'words' },
      input,
      option('case-sensitive', BAR_WORDS.matchCase, 'isCaseSensitive'),
      option('regex', BAR_WORDS.pattern, 'isPattern'),
    ),
    element('span', { class: 'told' }, reading, count),
    button('arrow-up', BAR_WORDS.previous, () => onStep(-1)),
    button('arrow-down', BAR_WORDS.next, () => onStep(1)),
    button('close', BAR_WORDS.closeFind, close),
  );
  root.hidden = true;
  input.addEventListener('input', search);
  input.addEventListener('keydown', ({ isComposing, key, shiftKey }) => {
    if (key === 'Enter' && !isComposing) {
      onStep(shiftKey ? -1 : 1);
    }
  });
  root.addEventListener('keydown', ({ isComposing, key }) => {
    // The first one ends a letter that is put together.
    if (key === 'Escape' && !isComposing) {
      close();
    }
  });
  const searchAgain = () => {
    if (!root.hidden && input.value !== '') {
      search();
    }
  };
  return {
    ...{ root, searchAgain },
    open: () => {
      if (root.hidden) {
        root.hidden = false;
        searchAgain();
      }
      input.focus();
      input.select();
    },
    tellFound: (found) => {
      const isEmpty = input.value === '';
      reading.hidden = isEmpty || found?.state !== 'reading';
      setText(count, isEmpty ? '' : foundText(found));
    },
    limit: (most) => {
      input.maxLength = most;
    },
  };
}
