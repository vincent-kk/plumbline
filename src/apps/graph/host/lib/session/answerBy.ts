import type { PageMessage } from '../../types/pageMessage';

/** What a page says about the repository that it shows. */
export type Asked = Exclude<
  PageMessage,
  { readonly kind: 'ready' | 'choose-repository' }
>;

/** What is done for each kind of message; one without an answer does not compile. */
export type Answers = {
  readonly [K in Asked['kind']]: (
    message: Extract<Asked, { readonly kind: K }>,
  ) => void | Promise<void>;
};

/**
 * Has a message answered by the answer of its kind.
 * @param onFailure - Called when VS Code or the system refused what was to be done.
 */
export async function answerBy(
  answers: Answers,
  message: Asked,
  onFailure: () => void,
): Promise<void> {
  // The table has the answer that belongs to the kind, which the type of a union cannot tell.
  const answer = answers[message.kind] as (one: Asked) => void | Promise<void>;
  try {
    await answer(message);
  } catch {
    onFailure();
  }
}
