import { NAME_SHAPES } from '../../constants/names';
import { readAsked } from '../names/readAsked';

/** Gives the name of a model as `claude` takes it: it knows a family by itself, and a version by the whole name alone. */
export function claudeName(asked: string): string {
  const { family, version } = readAsked(asked) ?? {};
  if (family === undefined) {
    return asked;
  }
  return version === undefined
    ? family
    : NAME_SHAPES.anthropic.write({ family, version });
}
