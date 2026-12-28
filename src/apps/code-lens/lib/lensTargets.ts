import { languageTraits } from '../constants/languages';
import { SYMBOL_KINDS } from '../constants/symbolKinds';
import { hasBody } from './declarations/hasBody';
import { holdsFunction } from './declarations/holdsFunction';

/** A document symbol without the `vscode` types: its kind, lines and children. */
export interface SymbolNode {
  readonly kind: number;
  readonly name: string;
  /** The first line, counted from 0. */
  readonly startLine: number;
  /** The last line, counted from 0. */
  readonly endLine: number;
  readonly children: readonly SymbolNode[];
  /** Reads its code, which is asked for only when its kind does not tell enough. */
  readonly readText: () => string;
}

/** A declaration that gets code lenses, with its first and last line, counted from 0. */
export type LensTarget = Pick<SymbolNode, 'name' | 'startLine' | 'endLine'>;

/** VS Code gives a type under the kind of a variable. */
const TYPE_ALIAS = /^(?:(?:export|declare)\s+)*type\s+[^\s=:]/;
/** What VS Code calls a function that is handed to a call. */
const CALLBACK = / callback$|^<function>$/;

/**
 * Those among some symbols and inside of them, the outer ones first.
 * @param isScript - Whether the code is that of JavaScript, by which a variable is told from what it holds.
 * @param isInObject - Whether they are inside of a variable or a property of such a code.
 */
function targetsAmong(
  symbols: readonly SymbolNode[],
  isScript: boolean,
  isInObject = false,
): readonly SymbolNode[] {
  const { classes, functions, holders, method, types } = SYMBOL_KINDS;
  const has = (kinds: readonly number[], kind: number) => kinds.includes(kind);
  return symbols.flatMap((symbol) => {
    const { children, kind, name, readText } = symbol;
    if (has(functions, kind)) {
      const isPart =
        isInObject &&
        (CALLBACK.test(name) || (kind === method && !hasBody(readText())));
      return isPart ? [] : [symbol];
    }
    if (has(classes, kind) || has(types, kind)) {
      const isWhole = isScript && has(types, kind);
      return [symbol, ...(isWhole ? [] : targetsAmong(children, isScript))];
    }
    if (!isScript || !has(holders, kind)) {
      return targetsAmong(children, isScript, isInObject);
    }
    const text = readText();
    return TYPE_ALIAS.test(text) || holdsFunction(text, isInObject)
      ? [symbol]
      : targetsAmong(children, isScript, true);
  });
}

/**
 * The declarations that get code lenses (card `len-18`): functions, classes with their methods, types, and the variables and
 * properties that hold a function. What is inside of a function is a part of it and gets none.
 * @param languageId - The language of the document; the selectors of a style sheet get none.
 * @returns At most one for each line, the outer one.
 */
export function lensTargets(
  symbols: readonly SymbolNode[],
  languageId: string,
): LensTarget[] {
  const { hasSelectors, isScript } = languageTraits(languageId);
  const { classes } = SYMBOL_KINDS;
  const lines = new Set<number>();
  return targetsAmong(symbols, isScript).flatMap(
    ({ endLine, kind, name, startLine }) => {
      const isSelector = hasSelectors && classes.some((one) => one === kind);
      if (isSelector || lines.has(startLine)) {
        return [];
      }
      lines.add(startLine);
      return [{ name, startLine, endLine }];
    },
  );
}
