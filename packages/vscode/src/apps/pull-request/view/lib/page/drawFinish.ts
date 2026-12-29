import { element } from '#vscode/tools/page-kit/elements';
import { MOST_MESSAGE_CHARACTERS } from '../../constants/messageLimit';
import { TEXTS, VERDICTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import type { Draft } from '../../types/told';
import { maySend } from '../model/maySend';
import { waitingOf } from '../model/waitingOf';
import { tellEnd } from '../words/tellEnd';
import { drawTold } from './drawTold';
import { drawWaits } from './drawWaits';

/**
 * @param draft - What it shows. What is written into it later counts only while no other one was told.
 * @param onMessage - Is told of each change of the message, which draws nothing anew.
 */
const drawForm = (
  { model, now, pull, redraw, say, shape }: Reviewing,
  draft: Draft,
  onMessage: () => void,
) => {
  const { turn, verdict: chosen } = draft;
  const write = (more: Partial<Omit<Draft, 'turn'>>) => {
    if (!model.write(turn, more)) {
      return false;
    }
    const { message, verdict } = model.draft ?? draft;
    say({ kind: 'draft', turn, verdict, message });
    return true;
  };
  const { ended, isSending, unsent } = model;
  const isHeld = isSending || (ended?.again ?? 0) > now();
  const waiting = waitingOf(unsent, pull.isBehind);
  const send = element(
    'button',
    {
      class: 'act ready grow',
      onPress: () => {
        if (!isHeld) {
          say({ kind: 'send', turn });
        }
      },
    },
    isSending ? TEXTS.sending : TEXTS.send,
  );
  send.dataset.key = 'send';
  const full = element('div', { class: 'quiet', role: 'status' });
  const tell = () => {
    const written = model.draft ?? draft;
    const isFull = written.message.length >= MOST_MESSAGE_CHARACTERS;
    full.textContent = isFull ? TEXTS.full : '';
    full.hidden = !isFull;
    send.disabled = !isHeld && !maySend(written, waiting);
  };
  // It was just pressed, and a button that is truly disabled would lose the focus.
  send.setAttribute('aria-disabled', String(isHeld));
  tell();
  const message = element('textarea', {
    ...{ label: TEXTS.message, title: TEXTS.messageTitle },
  });
  message.placeholder =
    chosen === 'request-changes' ? TEXTS.needed : TEXTS.optional;
  message.maxLength = MOST_MESSAGE_CHARACTERS;
  message.value = draft.message;
  message.disabled = isSending;
  message.dataset.key = 'message';
  message.addEventListener('input', () => {
    if (write({ message: message.value })) {
      tell();
      onMessage();
    }
  });
  const cancel = element(
    'button',
    {
      class: 'act',
      onPress: () => {
        shape.isFinishing = false;
        redraw();
      },
    },
    TEXTS.cancel,
  );
  cancel.dataset.key = 'cancel';
  return [
    element(
      'div',
      { class: 'verdicts', role: 'radiogroup', label: TEXTS.yourReview },
      ...VERDICTS.map(([verdict, label, detail]) => {
        const isOff = pull.about.isMine && verdict !== 'comment';
        const radio = element('input', { label });
        Object.assign(radio, {
          ...{ type: 'radio', name: 'verdict', disabled: isOff || isSending },
          checked: verdict === chosen,
        });
        radio.dataset.key = `verdict ${verdict}`;
        radio.addEventListener('change', () => {
          write({ verdict });
          redraw();
        });
        return element(
          'label',
          { class: isOff ? 'off' : '' },
          radio,
          element(
            'span',
            { class: 'says' },
            element('span', {}, label),
            element('span', { class: 'quiet' }, isOff ? TEXTS.notMine : detail),
          ),
        );
      }),
    ),
    message,
    full,
    element('div', { class: 'across acts' }, send, cancel),
  ];
};

/** Draws the foot, which stays in its place: what was not sent yet, and the way to send all of it at once. */
export function drawFinish(reviewing: Reviewing): HTMLElement {
  const { model, now, pull, redraw, say, shape } = reviewing;
  const { draft, ended, unsent } = model;
  const behind = [
    unsent.files > 0 ? TEXTS.behindMarks : TEXTS.behind,
    ...(draft?.verdict === 'approve' ? [TEXTS.behindApproval] : []),
  ].join(' ');
  let waits = drawWaits(reviewing);
  /** Leaves the same words in their place, or a screen reader would say them at each letter. */
  const tellWaits = () => {
    const next = drawWaits(reviewing);
    if (next.textContent !== waits.textContent) {
      waits.replaceWith(next);
      waits = next;
    }
  };
  const hasWork = waits.querySelector('strong') !== null;
  const finish = element(
    'button',
    {
      class: `act${hasWork ? ' ready' : ''}`,
      onPress: () => {
        shape.isFinishing = true;
        model.beginForm();
        redraw();
      },
    },
    TEXTS.finish,
  );
  finish.dataset.key = 'finish';
  return element(
    'footer',
    {},
    ...(ended ? [drawTold(tellEnd(ended, pull, now()), say, 'end')] : []),
    ...(shape.isFinishing && pull.isBehind
      ? [drawTold({ kind: 'note', text: behind }, say)]
      : []),
    element(
      'div',
      { class: 'across', role: 'status' },
      waits,
      ...(shape.isFinishing ? [] : [finish]),
    ),
    ...(shape.isFinishing && draft
      ? drawForm(reviewing, draft, tellWaits)
      : []),
  );
}
