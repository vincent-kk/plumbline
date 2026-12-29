import type { RawCommit } from '#core/features/graph/actions/types/rawCommit';
import { authorOf, textOf } from './authorOf';

const TRAILER = /^[A-Za-z0-9-]+: \S/;
const CO_AUTHOR = 'Co-authored-by';

/** Tells whether the last paragraph holds only lines such as `Signed-off-by: …`. */
const endsWithTrailers = (message: string) => {
  const paragraphs = message.split(/\n{2,}/);
  const last = paragraphs.at(-1) ?? '';
  return (
    paragraphs.length > 1 && last.split('\n').every((one) => TRAILER.test(one))
  );
};

/**
 * Writes the message of commits that become one.
 * @param commits - The oldest first; its author is that of the new commit.
 * @param message - What the user wrote; without it, all their messages one after the other.
 * @returns The message with a line for every other author it does not name yet.
 */
export function joinedMessage(
  commits: readonly RawCommit[],
  message?: string,
): string {
  const text = (
    message ??
    commits
      .map((commit) => textOf(commit.message, commit).trim())
      .filter((one) => one !== '')
      .join('\n\n')
  ).trimEnd();
  const [first, ...others] = commits.map(authorOf);
  const named = new Set([first?.email.toLowerCase()]);
  const missing = others.filter(({ email }) => {
    const mail = email.toLowerCase();
    const isNew = !named.has(mail) && !text.toLowerCase().includes(`<${mail}>`);
    named.add(mail);
    return isNew;
  });
  const lines = missing.map(
    ({ name, email }) => `${CO_AUTHOR}: ${name} <${email}>`,
  );
  const gap = endsWithTrailers(text) ? '\n' : '\n\n';
  return lines.length === 0
    ? `${text}\n`
    : `${text}${gap}${lines.join('\n')}\n`;
}
