/** The parts of a question that a lock holds. */
export interface LockedParts {
  readonly dialog: HTMLElement;
  /** The ways and what else can be ticked. */
  readonly ticks: readonly HTMLInputElement[];
  /** What a text is written in. */
  readonly field?: HTMLInputElement | HTMLTextAreaElement | undefined;
  /** What is never held, so that the user can always leave. */
  readonly cancel: HTMLElement;
}

/**
 * Creates what holds a question as it is while the page waits for another one in its place. Nothing in it is disabled, since that
 * would take the focus from the way that the keys are on.
 * @returns Locks it, or lets go of it. The button that agrees is left to the caller.
 */
export function createQuestionLock({
  cancel,
  dialog,
  field,
  ticks,
}: LockedParts): (isLocked: boolean) => void {
  let isLocked = false;
  const hold = (event: Event) => {
    const { target } = event;
    const isLeaving = target instanceof Element && cancel.contains(target);
    if (isLocked && !isLeaving) {
      event.preventDefault();
    }
  };
  dialog.addEventListener('click', hold);
  dialog.addEventListener('keydown', (event) => {
    // An arrow moves the focus among the ways before it presses one.
    if (event.key.startsWith('Arrow')) {
      hold(event);
    }
  });
  return (next) => {
    isLocked = next;
    dialog.classList.toggle('waiting', next);
    ticks.forEach((one) => one.setAttribute('aria-disabled', String(next)));
    if (field !== undefined) {
      field.readOnly = next;
    }
  };
}
