import type { MadeUpRepository } from './data/madeUpRepository';
import type { HostChoice } from './host/createGraphHost';

/** What one scene of the graph shows. */
export interface GraphCase extends HostChoice {
  /** Makes the repository; a scene is made for the present of all scenes. */
  readonly repository: (nowSeconds: number) => MadeUpRepository;
  /** Shows what was collected of a real repository in place of that one. */
  readonly isReal?: true;
  /** Shows it in a narrow column. */
  readonly isNarrow?: true;
  /**
   * What the check does before it reads: the name of what it presses, after "menu of " with the right
   * button, after "add " with Command or Control, or after "in place " when it must not move by that; a
   * key after "key ", a text after "type ", a way after "scroll by " or, with the wheel, after "wheel by ", "scroll the message to " and "the message is at " with pixels, a width after "side bar of ", a button of VS Code's after "beside the note ", "focus on " and "focus is " with a button, "press " or "press by Space " with what is pressed and " while told " with what the host tells before it is let go of, "the icons lose their font" as before that has come, "unmoved by " with what the host tells while the place of the list is not to be set, "scroll .files on by 400 while told " with what the host tells again and again during one gesture that must go that far, or with a comma in place of " while" once, after which ", press a row that comes" or ", press the box of a row that comes" can stand, "drag the bar of .files while told " with the same until the bar is at its end, which only a scene of the review does, "choose " with a line of the list of branches, which must move none, and maybe " while told " with what must not change the list before the release, "the list is " with its first lines or "in the window", "told branch +a, main stays in the list" with a line that keeps its place, "window of 420 by 320" with the size of the window of VS Code, "scroll .body pre aside by 40, told " with what the host tells after which it must be there still, the name of a
   * field, button or entry of a menu after "place of ", which stands where it stood at the first such step, or after "title in ", when its text
   * is seen from the first line on with the cursor there, "4 files in sight" when no less are to be seen with nothing over their letters, or what the host tells by
   * itself after "told ", with ", in place " and a row that must stay where it is.
   */
  readonly presses?: readonly string[];
}
