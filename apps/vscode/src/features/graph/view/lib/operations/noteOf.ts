import type { Note } from '#vscode/features/graph/host';
import type { Outcome } from '../../types/outcome';
import { briefText } from './utils/briefText';

/** Characters that are read at a glance; VS Code would cut a text of a thousand. */
const MOST = 400;

const joined = (parts: readonly string[]) => parts.join('. ');

/**
 * Says an outcome in one note. What went well is one short line. With words of git, or when it is too long, all of it
 * goes to the log, and always for what went well; there each id is whole.
 * @param run - The number of the run that ended.
 */
export function noteOf(outcome: Outcome, run: number): Note {
  const { buttons, facts, found, isSaidInLog, said, text, tone } = outcome;
  const words = said === undefined ? [] : [said.trim()];
  const ids = new Map(found.map(({ id, line }) => [line, `${line}: ${id}`]));
  const whole = facts.map((fact) => ids.get(fact) ?? fact);
  const output = [text, ...whole, ...words].join('\n');
  if (tone === 'done') {
    return { tone, text: briefText(outcome), output, buttons: [] };
  }
  const told = joined([text, ...facts]);
  const all = joined([text, ...facts, ...words]);
  const isTold = told.length <= MOST;
  const isWhole = isTold && words.length === 0;
  return {
    tone,
    text: all.length <= MOST && !isSaidInLog ? all : isTold ? told : text,
    // Its button also keeps VS Code from folding the note to one line, which would cut the words of git.
    ...(!isWhole && { output }),
    buttons: buttons.map(({ act, label }) => ({
      label,
      act: act.kind === 'open-terminal' ? { ...act, run } : act,
    })),
  };
}
