import type { ToPage } from '../../types/toPage';

/** Tells the page what it does not know yet. */
export interface Telling {
  /** Tells those of the messages that say something else than the last one of their kind. */
  tell(messages: readonly ToPage[]): void;
  /** Takes a message for told, as when the page said the same itself. */
  heard(message: ToPage): void;
  /**
   * Has everything told again, as to a page that was made anew.
   * @param kind - Only this kind, when it is given.
   */
  forget(kind?: ToPage['kind']): void;
  /** What was told last, by its kind. */
  last(): Readonly<Partial<Record<ToPage['kind'], ToPage>>>;
}

/** Creates it with nothing told. */
export function createTelling(post: (message: ToPage) => void): Telling {
  const told = new Map<ToPage['kind'], { words: string; message: ToPage }>();
  return {
    tell: (messages) =>
      messages.forEach((message) => {
        const words = JSON.stringify(message);
        if (told.get(message.kind)?.words !== words) {
          told.set(message.kind, { words, message });
          post(message);
        }
      }),
    heard: (message) =>
      void told.set(message.kind, { words: JSON.stringify(message), message }),
    forget: (kind) =>
      kind === undefined ? told.clear() : void told.delete(kind),
    last: () =>
      Object.fromEntries(
        [...told].map(([kind, { message }]) => [kind, message]),
      ),
  };
}
