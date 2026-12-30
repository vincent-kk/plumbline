import { escapeHtml, piece, type Html } from '@plumbline/tools/safe-text';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import type { ShownCommit } from '../../types/detailsModel';
import { drawButton } from './drawButton';
import { drawIcon } from './drawIcon';
import { drawPull } from './drawPull';

/** Draws the button that asks again. */
function drawLookUp(): Html {
  const { icon, text } = PULL_TEXT.lookUp;
  return drawButton('lookUp', drawIcon(icon), text, { look: 'tool' });
}

/** Draws what may help to learn more; without a text where nothing would. */
function drawHelp({ canLookUp, canSignIn }: ShownCommit): Html {
  const { signIn } = PULL_TEXT;
  return piece`<span class="help">${[
    ...(canSignIn
      ? [drawButton('signIn', escapeHtml(signIn.text), signIn.text)]
      : []),
    ...(canLookUp ? [drawLookUp()] : []),
  ]}</span>`;
}

/** Draws a row of plain text, with what follows it. */
const drawNote = (icon: string, said: string, end = piece``): Html =>
  piece`<li class="quiet"><span class="mark">${drawIcon(icon)}</span><span>${escapeHtml(said)}${end}</span></li>`;

/** Draws the pull requests of the commit, what else is known, and why it is not more. */
export function drawPulls(model: ShownCommit): Html {
  const { canLookUp, canSignIn, circumstance, doubt, notes, pulls } = model;
  const told = notes.map(({ icon, text }) => ({ icon, said: text }));
  if (circumstance !== undefined && !circumstance.isWaiting) {
    const { detail, icon, text } = circumstance;
    const { separator } = PULL_TEXT;
    const said = detail === undefined ? text : `${text}${separator}${detail}`;
    told.push({ icon, said });
  }
  const help = drawHelp(model);
  // An icon alone would have a row to itself below them.
  const isInLastRow = told.length === 0 && canLookUp && !canSignIn;
  const last = isInLastRow ? pulls.length - 1 : -1;
  // The buttons follow the last text, which is the reason to press one.
  const rows = [
    ...(doubt ? [drawNote(doubt.icon, doubt.text)] : []),
    ...pulls.map((pull, at) =>
      drawPull(pull, at, at === last ? drawLookUp() : undefined),
    ),
    ...told.map(({ icon, said }, at) =>
      drawNote(icon, said, at === told.length - 1 ? piece` ${help}` : piece``),
    ),
    ...(told.length === 0 && last === -1 && (canLookUp || canSignIn)
      ? [piece`<li>${help}</li>`]
      : []),
    ...(circumstance?.isWaiting
      ? [
          piece`<li class="quiet">${drawIcon(circumstance.icon, circumstance.text)}</li>`,
        ]
      : []),
  ];
  return rows.length === 0 ? piece`` : piece`<ul class="pulls">${rows}</ul>`;
}
