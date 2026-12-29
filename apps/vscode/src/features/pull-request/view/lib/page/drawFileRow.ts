import { element, icon, lineCounts } from '#vscode/tools/page-kit/elements';
import { KINDS, TEXTS } from '../../constants/texts';
import type { ToldWith } from '../../types/listed';
import type { Reviewing } from '../../types/reviewing';
import type { FileRow } from '../../types/told';
import { drawBox } from './drawBox';
import { tickBySpace } from './tickBySpace';

const tag = (
  look: string,
  title: string,
  ...inside: (HTMLElement | string)[]
) => element('span', { class: `tag ${look}`, title }, ...inside);

/**
 * Draws a file. A press on it opens its comparison, and a press on its box marks it as viewed. A commit's file has no
 * box, since GitHub knows of a file only for the whole pull request.
 * @param told - What was told with the file. The model can know of others by the time that the row comes into sight.
 * @param depth - How many folders it is in; missing in a list, where its folder stands behind its name.
 */
export function drawFileRow(
  file: FileRow,
  { model, redraw, say }: Reviewing,
  { hasBoxes, head, of }: ToldWith,
  depth?: number,
): HTMLElement {
  const { added, hasText, kind, path, removed, threads, viewed } = file;
  const end = path.lastIndexOf('/');
  const name = path.slice(end + 1);
  const folder = path.slice(0, Math.max(0, end));
  const isRead = hasBoxes && model.isRead(file);
  const isChanged = hasBoxes && viewed === 'dismissed' && !isRead;
  const state = isRead ? 'on' : viewed === 'unknown' ? 'unknown' : 'off';
  /** Whether the model still shows the files of that commit, which can have gone. */
  const isShown = () => model.of === of;
  const isOpened = isShown() && model.isOpened(path);
  const comments = isShown() ? model.commentsOn(path) : 0;
  const tick = () => {
    model.tick([path], !isRead);
    say({ kind: 'tick', head, paths: [path], isViewed: !isRead });
    redraw();
  };
  const open = () => {
    if (hasText) {
      if (isShown()) {
        model.open(path);
      }
      say({ kind: 'open', of, path });
      redraw();
    }
  };
  const about = [KINDS[kind], ...(hasText ? [] : [TEXTS.noText])].join(', ');
  const looks = [
    ...[
      'row file',
      isRead && 'read',
      isOpened && 'picked',
      !hasText && 'still',
    ],
  ].filter(Boolean);
  const made = element(
    'div',
    {
      ...{ class: looks.join(' '), role: 'treeitem', onPress: open },
      title: `${path} · ${about}`,
    },
    element('span', { class: `letter ${kind}` }, kind),
    element('span', { class: 'cut name' }, name),
    ...(depth === undefined
      ? [element('span', { class: 'cut place quiet' }, folder)]
      : []),
    ...(isChanged ? [tag('warn', TEXTS.changedTitle, TEXTS.changed)] : []),
    ...(threads > 0
      ? [
          tag(
            ...(['others', TEXTS.threads] as const),
            ...[icon('comment-discussion'), String(threads)],
          ),
        ]
      : []),
    ...(comments > 0
      ? [
          tag(
            ...(['own', TEXTS.unsentComments] as const),
            ...[icon('comment'), String(comments)],
          ),
        ]
      : []),
    lineCounts(added, removed),
    ...(hasBoxes ? [drawBox(name, state, tick)] : []),
  );
  made.setAttribute('aria-selected', String(isOpened));
  made.style.setProperty('--depth', String(depth ?? 0));
  if (hasBoxes) {
    tickBySpace(made, state, tick);
  }
  return made;
}
