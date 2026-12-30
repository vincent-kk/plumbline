import { cleanText, upTo } from '@plumbline/tools/safe-text';
import { datedAge } from '#vscode/tools/time-words';
import {
  COMMIT_TEXT,
  messageBody,
  readLinks,
} from '#vscode/tools/commit-facts';
import {
  broughtBy,
  canLookUp,
  pullIcon,
  pullNotes,
  pullWords,
  shownPulls,
} from '#vscode/tools/pull-words';
import type { DetailsFacts } from '../../types/detailsFacts';
import type { ShownCommit, ShownPull } from '../../types/detailsModel';
import { countFiles } from './countFiles';
import { tellCircumstance } from './tellCircumstance';

/** Tells whether an address is that of a pull request of one of the repositories. */
const isPageOf = (repositoryUrls: readonly string[], url = '') =>
  repositoryUrls.some((one) =>
    url.toLowerCase().startsWith(`${one}/pull/`.toLowerCase()),
  );

/**
 * Writes what `Commit Details` tells of a commit, in the words of the hover.
 * @param timeZone - The zone of dates and times; local when omitted.
 */
export function detailsModel(
  facts: DetailsFacts,
  nowSeconds: number,
  timeZone?: string,
): ShownCommit {
  const { authSource, commits, files, info, message = '', trace } = facts;
  const { commit, isCloneEnd = false, isIgnored = false } = facts.subject;
  const { bodyLimit, titleLimit } = COMMIT_TEXT;
  const repositoryUrl = trace?.repositoryUrl;
  const reviewable = [
    ...(repositoryUrl === undefined ? [] : [repositoryUrl]),
    ...(facts.repositoryUrls ?? []),
  ];
  const places = { commits, ...(repositoryUrl && { repositoryUrl }) };
  const pulls = shownPulls(trace).map((pull): ShownPull => {
    const { unknownIcon, ...words } = pullWords(
      pull,
      trace,
      nowSeconds,
      info.summary,
    );
    const { number, state, url } = pull;
    return {
      ...words,
      number,
      icon: pullIcon(pull, unknownIcon).icon,
      ...(state && { state }),
      ...(url !== undefined && { url }),
      canReview: isPageOf(reviewable, url),
    };
  });
  // There is no room beside the author to say that the line can be older.
  const bringing = isCloneEnd ? undefined : broughtBy(trace)?.number;
  const brought = pulls.find(({ number }) => number === bringing);
  const title = readLinks(upTo(cleanText(info.summary), titleLimit), places);
  const body = upTo(messageBody(message), bodyLimit)
    .split('\n')
    .map((line, at, all) => ({
      parts: readLinks(cleanText(line), places),
      startsParagraph: at > 0 && all[at - 1]?.trim() === '',
    }))
    .filter(({ parts }) => parts.some(({ text }) => text !== ''));
  const named = [title, ...body.map(({ parts }) => parts)]
    .flat()
    .flatMap((part) => (part.commit === undefined ? [] : [part.commit]));
  const circumstance = trace && tellCircumstance(trace, authSource, timeZone);
  return {
    kind: 'commit',
    key: commit,
    commit,
    author: cleanText(info.authorName),
    when: datedAge(nowSeconds, info.authorTime, timeZone).dated,
    ...(facts.picture !== undefined && { picture: facts.picture }),
    ...(brought && { brought }),
    title,
    body,
    isIgnored,
    isOnGithub: repositoryUrl !== undefined,
    ...(files && files.total > 0 && { files: countFiles(files) }),
    pulls,
    ...(isCloneEnd && { doubt: COMMIT_TEXT.cloneEnd }),
    notes: pullNotes(trace),
    ...(circumstance && { circumstance }),
    canSignIn: trace?.circumstance === 'auth-required',
    canLookUp: trace !== undefined && canLookUp(trace),
    named: [...new Set(named)],
  };
}
