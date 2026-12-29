import type { GraphColumns, HostMessage } from '#vscode/features/graph/host';

type Told<K extends HostMessage['kind']> = Extract<
  HostMessage,
  { readonly kind: K }
>;

/** What decides which rows there are. */
type Choice = Pick<Told<'opened'>, 'filters' | 'form'>;

/** What is known of the repository that is shown: what the host told last, and what the user has chosen since. */
export interface RepositoryFacts {
  /** With all that was told of it and chosen since; missing until a repository was opened. */
  readonly opened: Told<'opened'> | undefined;
  readonly refs: Told<'refs'> | undefined;
  /** All branches to choose from. */
  readonly branches: Told<'branches'> | undefined;
  take(
    message: Told<
      'opened' | 'repositories' | 'form' | 'refs' | 'branches' | 'files-view'
    >,
  ): void;
  /** Keeps other columns, which the user chose on the page itself. */
  keepColumns(columns: GraphColumns): void;
  /**
   * Takes what the user chose at once, so that the next press goes on from it. What the host tells of an older request is passed over then.
   * @param request - The number by which the host was asked for it.
   */
  choose(choice: Partial<Choice>, request: number): void;
  /**
   * Goes back to what the host has when it refused the last choice.
   * @returns Whether that was one.
   */
  drop(request: number): boolean;
}

/** Creates them. Another repository has none of the references of the one before. */
export function createRepositoryFacts(): RepositoryFacts {
  let opened: Told<'opened'> | undefined;
  let refs: Told<'refs'> | undefined;
  let branches: Told<'branches'> | undefined;
  /** What the host has, as far as it told. */
  let told: Choice | undefined;
  /** The number of the last choice that the host has not answered; none of a request is 0. */
  let asked = 0;
  return {
    get opened() {
      return opened;
    },
    get refs() {
      return refs;
    },
    get branches() {
      return branches;
    },
    take: (message) => {
      if (message.kind === 'opened') {
        [opened, refs, branches] = [message, undefined, undefined];
        [told, asked] = [message, 0];
      } else if (message.kind === 'refs') {
        refs = message;
      } else if (message.kind === 'branches') {
        branches = message;
      } else if (opened !== undefined && message.kind === 'form') {
        const { filters, form, request } = message;
        told = { filters, form };
        if (request >= asked) {
          opened = { ...opened, ...told };
          asked = 0;
        }
      } else if (opened !== undefined) {
        opened =
          message.kind === 'files-view'
            ? { ...opened, ...message, kind: 'opened' }
            : // A reason that is missing in the message holds no longer.
              { ...opened, unfound: undefined, ...message, kind: 'opened' };
      }
    },
    keepColumns: (columns) => {
      opened = opened && { ...opened, columns };
    },
    choose: (choice, request) => {
      opened = opened && { ...opened, ...choice };
      asked = request;
    },
    drop: (request) => {
      const isLast = request === asked;
      if (isLast && opened !== undefined && told !== undefined) {
        const { filters, form } = told;
        opened = { ...opened, filters, form };
        asked = 0;
      }
      return isLast;
    },
  };
}
