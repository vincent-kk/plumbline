import type { Confirmation } from '../../types/confirmation';
import type { QuestionNeeds } from '../../types/questionNeeds';
import { MESSAGE_LINES } from '../../constants/sizes';
import { element, icon } from '#vscode/tools/page-kit/elements';
import { afterPress } from '../operations/afterPress';
import { canAgree } from '../operations/canAgree';
import { createQuestionLock } from './parts/createQuestionLock';

/** Makes the field of a long text as high as the text, up to `MESSAGE_LINES`, also where lines wrap. */
const fit = (field: HTMLTextAreaElement) => {
  while (
    field.rows < MESSAGE_LINES &&
    field.scrollHeight > field.clientHeight
  ) {
    field.rows += 1;
  }
};

/**
 * Shows a question over the graph.
 * When it is hard to take back, the button that is ready is Cancel. It takes the place of a question
 * that is still open.
 * @param place - What it is put into.
 * @returns What gives the text that the user wrote in it, for when it has to go without an answer; nothing when none was
 *   written.
 */
export function askUser<Input, Choice>(
  place: HTMLElement,
  question: Confirmation<Input, Choice>,
  {
    limits,
    onAgree,
    onCancel,
    onClose,
    onWay,
    problem,
  }: QuestionNeeds<Input, Choice>,
): () => string | undefined {
  const { action, changes, field, isHard, options, title, ways } = question;
  const heading = element('h2', {}, title);
  heading.id = 'question';
  const label = field && { label: field.label };
  const input = label && element(field?.isLong ? 'textarea' : 'input', label);
  const lengthTold = element('p', { class: 'problem', role: 'status' });
  if (input !== undefined && field !== undefined) {
    input.value = field.value;
    // The focus, which the dialog gives at once, scrolls to the cursor, and that stands after the text at first.
    input.setSelectionRange(0, 0);
  }
  const boxes = options.map((option) => {
    const box = element('input', {});
    box.type = 'checkbox';
    box.checked = option.isOn ?? false;
    const made = element('label', { class: 'option' }, box, option.label);
    return { ...option, box, made };
  });
  const run = element('button', { class: 'act' }, action);
  const cancel = element('button', { class: 'act' }, 'Cancel');
  (isHard ? cancel : run).classList.add('ready');
  /** Another way is read, whose question takes the place of this one. */
  let isWaiting = false;
  const check = () => {
    const { isReady, tooLong } = canAgree(
      question,
      boxes.map(({ box }) => box.checked),
      input?.value,
      limits,
    );
    // It is told and not cut: only a part of a long name is seen in its field.
    lengthTold.replaceChildren(
      ...(tooLong
        ? [
            icon('error'),
            `Too long: ${tooLong.length} characters, at most ${tooLong.most}`,
          ]
        : []),
    );
    input?.setAttribute('aria-invalid', String(tooLong !== undefined));
    run.disabled = isWaiting || !isReady;
  };
  boxes.forEach(({ box }, at) =>
    box.addEventListener('change', () => {
      const chosen = boxes.map((one) => one.box.checked);
      afterPress(options, chosen, at).forEach((isOn, other) => {
        const one = boxes[other];
        if (one !== undefined) {
          one.box.checked = isOn;
        }
      });
      check();
    }),
  );
  input?.addEventListener('input', check);
  check();
  // A text that was refused and stands here again is the user's own.
  const given = problem === undefined ? field?.value : '';
  const written = () =>
    input?.value === given ? undefined : input?.value || undefined;
  const wayButtons = (ways ?? []).map((way) => {
    const radio = element('input', {});
    Object.assign(radio, { type: 'radio', name: 'way', checked: way.isNow });
    radio.addEventListener('change', () => {
      wait(true);
      onWay?.(way.to, stay);
    });
    const made = element('label', { class: 'option' }, radio, way.label);
    return { ...way, radio, made };
  });
  const problemTold = element('p', { class: 'problem', role: 'alert' });
  const tellProblem = (text: string) =>
    problemTold.replaceChildren(icon('error'), text);
  if (problem !== undefined) {
    tellProblem(problem);
  }
  const told = element(
    'div',
    {},
    ...changes.map((text) => element('p', {}, text)),
  );
  told.id = 'question-told';
  const dialog = element(
    'dialog',
    {},
    heading,
    ...(wayButtons.length > 0
      ? [
          element(
            'div',
            { class: 'modes', role: 'radiogroup' },
            ...wayButtons.map(({ made }) => made),
          ),
        ]
      : []),
    told,
    ...(input && field
      ? [element('label', { class: 'field' }, field.label, input), lengthTold]
      : []),
    problemTold,
    ...boxes.map(({ made }) => made),
    element('div', { class: 'buttons' }, run, cancel),
  );
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.setAttribute('aria-describedby', told.id);
  const lock = createQuestionLock({
    ...{ cancel, dialog, field: input },
    ticks: [
      ...wayButtons.map(({ radio }) => radio),
      ...boxes.map(({ box }) => box),
    ],
  });
  const wait = (isNow: boolean) => {
    isWaiting = isNow;
    lock(isNow);
    check();
  };
  /** Goes on with this question, in the way that it speaks of, when nothing came of the other one. */
  const stay = (why: string) => {
    const hadFocus = dialog.querySelector('input[type=radio]:focus') !== null;
    wayButtons.forEach(({ isNow, radio }) => {
      radio.checked = isNow;
      if (isNow && hadFocus) {
        radio.focus();
      }
    });
    tellProblem(why);
    wait(false);
  };
  let isAgreed = false;
  const agree = () => {
    isAgreed = true;
    dialog.close();
    onAgree(
      boxes.filter(({ box }) => box.checked).map(({ choice }) => choice),
      input && field?.write(input.value),
    );
  };
  run.addEventListener('click', agree);
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    // A key that ends a letter being composed is no answer.
    const isSent = event.key === 'Enter' && !event.isComposing;
    const isInField = event.target === input && field?.isLong !== true;
    if (isSent && isInField && !run.disabled) {
      event.preventDefault();
      agree();
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!isAgreed) {
      onCancel?.();
    }
    if (place.querySelector('dialog') === null) {
      onClose();
    }
  });
  const last = place.querySelector('dialog');
  const isOnWay =
    last?.querySelector('input[type=radio]:focus') !== null && last !== null;
  last?.remove();
  place.append(dialog);
  dialog.showModal();
  if (input instanceof HTMLTextAreaElement) {
    fit(input);
  }
  if (isOnWay) {
    // The keys go on among the ways, each of which makes the question anew.
    dialog.querySelector<HTMLElement>('input[type=radio]:checked')?.focus();
    return written;
  }
  (isHard ? cancel : (input ?? (run.disabled ? boxes[0]?.box : run)))?.focus();
  // A long text is changed and not replaced, so a first key must not take it away.
  if (!isHard && field?.isLong !== true) {
    input?.select();
  }
  return written;
}
