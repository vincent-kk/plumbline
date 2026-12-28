import type { Option } from '../../types/confirmation';

/**
 * Gives which options are on after a press on one: the others of its group are off.
 * @param chosen - Which are on, with what the press itself has changed.
 */
export const afterPress = <Choice>(
  options: readonly Option<Choice>[],
  chosen: readonly boolean[],
  at: number,
): readonly boolean[] => {
  const group = options[at]?.group;
  return chosen.map(
    (isOn, other) =>
      isOn &&
      (other === at || group === undefined || options[other]?.group !== group),
  );
};
