/** The mark among the lines of a list whose keys stay in its field. */
export interface ListKeys {
  /**
   * Gives the mark a line after the lines have changed: the one that had it, if it is still seen.
   * @param isSought - Whether they are what was found by words. The first one gets the mark then when no other keeps it, so that
   *   `Enter` always takes one.
   * @param isTyped - Whether the words are other ones, so that the mark does not stay.
   */
  settle(isSought: boolean, isTyped: boolean): void;
}

/**
 * Has the arrows of a field move a mark among the lines of a list, and `Enter` press the one that has it.
 * @param lines - Gives those that are seen now, each with an id.
 */
export function hearListKeys(
  input: HTMLInputElement,
  lines: () => readonly HTMLElement[],
): ListKeys {
  let active: HTMLElement | undefined;
  const move = (to: HTMLElement | undefined) => {
    active?.classList.remove('active');
    active = to;
    active?.classList.add('active');
    active?.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', active?.id ?? '');
  };
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'branch-choices');
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) {
      return;
    }
    const all = lines();
    const at = active === undefined ? -1 : all.indexOf(active);
    const next: Readonly<Record<string, number>> = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (Math.max(at, 0) - 1 + all.length) % all.length,
    };
    const to = next[event.key];
    if (to !== undefined) {
      event.preventDefault();
      move(all[to]);
    } else if (event.key === 'Enter' && !event.repeat) {
      active?.click();
    }
  });
  return {
    settle: (isSought, isTyped) => {
      const all = lines();
      const same =
        isSought && isTyped
          ? undefined
          : all.find(({ id }) => id === active?.id);
      move(same ?? (isSought ? all[0] : undefined));
    },
  };
}
