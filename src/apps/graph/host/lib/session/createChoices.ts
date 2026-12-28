import type { Memento } from 'vscode';
import {
  FILTERS_KEPT,
  FIRST_COLUMNS,
  FIRST_FILTERS,
} from '../../constants/choices';
import type { GraphColumns, GraphFilters } from '../../types/graphForm';
import { FORM_READERS } from '../messages/formReaders';

/** The names in the store; what is under them never leaves the machine with the settings of the user. */
const KEY = {
  filters: 'plumbline.graph.filters',
  columns: 'plumbline.graph.columns',
} as const;

/** What the user chose about graphs, over the life of a window. */
export interface Choices {
  /** @param repository - The common git folder. */
  filters(repository: string): GraphFilters;
  keepFilters(repository: string, filters: GraphFilters): void;
  columns(): GraphColumns;
  keepColumns(columns: GraphColumns): void;
}

/** Creates it. What is stored may be of another version, or of nobody, so each value is read as one of the page. */
export function createChoices(store: Pick<Memento, 'get' | 'update'>): Choices {
  /** The repositories with their filters, the last used one at the end. */
  const kept = () => {
    const stored = store.get(KEY.filters);
    return (Array.isArray(stored) ? stored : []).flatMap((entry) => {
      const [repository, value]: readonly unknown[] = Array.isArray(entry)
        ? entry
        : [];
      const filters = FORM_READERS.filters(value)?.value;
      return typeof repository === 'string' && filters
        ? [[repository, filters] as const]
        : [];
    });
  };
  return {
    filters: (repository) =>
      kept().find(([name]) => name === repository)?.[1] ?? FIRST_FILTERS,
    keepFilters: (repository, filters) => {
      const others = kept().filter(([name]) => name !== repository);
      const all = [...others, [repository, filters] as const];
      void store.update(KEY.filters, all.slice(-FILTERS_KEPT));
    },
    columns: () => {
      const { pull } = FIRST_COLUMNS;
      // What was stored without a column of the pull requests is still a choice about the others.
      const stored = { pull, ...store.get<object>(KEY.columns) };
      return FORM_READERS.columns(stored)?.value ?? FIRST_COLUMNS;
    },
    keepColumns: (columns) => void store.update(KEY.columns, columns),
  };
}
