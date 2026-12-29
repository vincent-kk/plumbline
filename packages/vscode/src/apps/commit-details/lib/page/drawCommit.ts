import {
  escapeHtml,
  nameToken,
  piece,
  webAddress,
  type Html,
} from '@plumbline/core/tools/safe-text';
import { AUTHOR_PICTURE } from '#vscode/tools/author-pictures';
import { COMMIT_ACTS, COMMIT_TEXT, shortId } from '#vscode/tools/commit-facts';
import type { ShownCommit } from '../../types/detailsModel';
import { drawButton } from './drawButton';
import { drawFiles } from './drawFiles';
import { drawIcon } from './drawIcon';
import { drawPulls } from './drawPulls';
import { drawText } from './drawText';

/** Draws who made the commit and when, with the pull request that brought it. */
function drawWho({ author, brought, picture, when }: ShownCommit): Html {
  const { pagePx: side } = AUTHOR_PICTURE.sides;
  const image =
    picture === undefined
      ? piece``
      : piece`<img src="${escapeHtml(picture)}" alt="" width="${side}" height="${side}" />`;
  const address = webAddress(brought?.url ?? '');
  const number =
    brought === undefined || address === undefined
      ? piece``
      : piece`<span class="number"><span class="${nameToken(brought.state ?? '')}">${drawIcon(brought.icon)}</span><a href="${address}" title="${address}">#${brought.number}</a></span>`;
  return piece`<div class="who">${image}<strong>${escapeHtml(author)}</strong><span class="when quiet">${drawIcon(COMMIT_TEXT.dateIcon)}<em>${escapeHtml(when)}</em></span>${number}</div>`;
}

/** Draws what can be done with the commit, and how much it changed. */
function drawTools(model: ShownCommit) {
  const { commit, files, isIgnored, isInGraph, isOnGithub } = model;
  const { actions } = COMMIT_ACTS;
  const { ignoredTip } = COMMIT_TEXT;
  const { commitOnGithub, copyCommitId, openCommit, showInGraph } = actions;
  const short = escapeHtml(shortId(commit));
  const tip = isIgnored ? `${openCommit.text}. ${ignoredTip}` : openCommit.text;
  const chip = piece`${drawIcon(openCommit.icon)}${short}`;
  const graph = isInGraph
    ? piece``
    : drawButton('showInGraph', drawIcon(showInGraph.icon), showInGraph.text, {
        look: 'tool',
      });
  const page = isOnGithub
    ? drawButton(
        'openCommitOnGithub',
        drawIcon(commitOnGithub.icon),
        commitOnGithub.text,
        { look: 'tool' },
      )
    : piece``;
  return piece`<div class="tools">${drawButton('openCommit', chip, tip, { look: 'chip' })}${drawButton('copyCommitId', drawIcon(copyCommitId.icon), copyCommitId.text, { look: 'tool' })}${graph}${page}<span class="counts">${files ? drawFiles(files) : piece``}</span></div>`;
}

/** Draws a commit in the order of the hover. */
export function drawCommit(model: ShownCommit): Html {
  const { body, named, title } = model;
  const all = escapeHtml(COMMIT_TEXT.showAll);
  const less = escapeHtml(COMMIT_TEXT.showLess);
  const lines = body.map(
    ({ parts, startsParagraph }) =>
      piece`<p class="${startsParagraph ? piece`new` : piece``}">${drawText(parts, named)}</p>`,
  );
  const message =
    body.length === 0
      ? piece``
      : piece`<div><div class="message body folded">${lines}</div><button class="link more" aria-expanded="false" data-all="${all}" data-less="${less}" hidden>${all}</button></div>`;
  return piece`${drawWho(model)}<p class="message title">${drawText(title, named)}</p>${message}${drawTools(model)}${drawPulls(model)}`;
}
