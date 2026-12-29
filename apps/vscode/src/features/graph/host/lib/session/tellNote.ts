import { HOST_REFUSAL } from '../../constants/refusals';
import { VIEW_TEXT } from '../../constants/view';
import type { HostWindow } from '../../types/hostDeps';
import type { Note } from '../../types/note';
import type { Line } from './createLine';

/** A note that the page asked for. */
interface AskedNote extends Note {
  /** The number of what the page said, for when VS Code refuses what a button does. */
  readonly request: number;
}

/**
 * Has a note of the page shown, and tells the page of the button that was pressed. A note can stay for hours, so nothing
 * is held for it but what is given here.
 * @param line - It has ended when the graph of the note is closed or the page shows another repository.
 */
export async function tellNote(
  { notify, reveal }: Pick<HostWindow, 'notify' | 'reveal'>,
  { request, ...note }: AskedNote,
  { isEnded, post }: Line,
): Promise<void> {
  try {
    const act = await notify(note);
    if (act === undefined) {
      return;
    }
    if (isEnded()) {
      const text = VIEW_TEXT.closed;
      await notify({ tone: 'attention', text, buttons: [] });
      return;
    }
    reveal();
    post({ kind: 'note-act', act });
  } catch {
    post({ kind: 'refused', request, reason: HOST_REFUSAL.readFailed });
  }
}
