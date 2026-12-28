import {
  FIXED_INSTRUCTIONS,
  INSTRUCTIONS,
  LANGUAGE,
} from '../../constants/instructions';
import type { MessageSettings } from '../../types/commitMessage';
import { hideSecrets } from './hideSecrets';

/** What the user means by the language of the last commits. */
const AUTOMATIC = 'auto';

/** What a message is written from. */
export interface QuestionParts {
  readonly commits: readonly string[];
  /** The list of the files. */
  readonly files: string;
  readonly blocks: readonly string[];
  readonly hint: string;
}

const languageOf = (language: string, hasCommits: boolean) => {
  const name = language.replace(/\s+/g, ' ').trim();
  if (name !== '' && name.toLowerCase() !== AUTOMATIC) {
    return `${LANGUAGE.chosen} ${name}`;
  }
  return hasCommits ? LANGUAGE.ofCommits : LANGUAGE.first;
};

const part = (name: string, text: string) =>
  text === '' ? [] : [`<${name}>\n${text}\n</${name}>`];

/** Makes the instructions and the text that a model writes the message by. */
export function makeQuestion(
  { blocks, commits, files, hint }: QuestionParts,
  settings: Pick<MessageSettings, 'instructions' | 'language'>,
): { readonly instructions: string; readonly text: string } {
  const own = settings.instructions.trim();
  const language = languageOf(settings.language, commits.length > 0);
  return {
    instructions: `${own === '' ? INSTRUCTIONS : own}\n\n${FIXED_INSTRUCTIONS}\n${language}`,
    text: [
      ...part('recent-commits', commits.join('\n---\n')),
      ...part('files', files),
      ...part('changes', blocks.join('\n')),
      ...part('hint', hideSecrets(hint.trim())),
    ].join('\n\n'),
  };
}
