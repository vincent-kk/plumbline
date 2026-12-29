import type { Sha } from '#core/tools/git';
import { merged, tracerFixture, type Said } from './tracerFixture';
import { watchedCommit } from './watchedCommit';

/** The address of the picture of an author who is named by a letter. */
export const pictureOf = (name: string) =>
  `https://avatars.githubusercontent.com/u/${name.charCodeAt(0)}`;

/** A repository on github.com with commits of authors, and a view that lists them. */
export function authorList() {
  const on = watchedCommit();
  on.setUrl('origin', 'o');
  /** Makes a commit for each letter, which names its author. */
  const commitLocally = (authors: string, title = '') =>
    [...authors].map((name, at) => ({
      name,
      id: on.history.commit(`${name}${at}${title}`),
    }));
  /** Makes them, and pushes all there are. */
  const commit = (authors: string, title = '') => {
    const made = commitLocally(authors, title);
    on.setRef('origin/main', made.at(-1)?.id ?? '');
    return made;
  };
  /** Opens a window whose GitHub knows the pull request 7 and the picture for each of the commits. */
  const setUp = (
    made: ReturnType<typeof commit>,
    options: Parameters<typeof tracerFixture>[0] = {},
  ) => {
    const nameOf = (id: Sha) => made.find((one) => one.id === id)?.name ?? '';
    const say = (id: Sha): Said => ({
      ...{ pulls: [merged(7)], authorPicture: pictureOf(nameOf(id)) },
    });
    const fixture = tracerFixture({ say, ...options });
    const { asked, state, tracer } = fixture;
    state.mails = new Map(
      made.map(({ id, name }) => [id, `${name}@x.invalid`]),
    );
    const ids = made.map(({ id }) => id);
    const list = (knownOnly = ids, commits: readonly Sha[] = []) =>
      tracer.watch('column', on.wt, commits, {
        ...{ knownOnly, showsAuthors: true },
      });
    return {
      ...{ ...fixture, ids, list },
      /** Goes away from the list and back to it. */
      lookAgain: async () => {
        list([]);
        list();
        await fixture.quiet();
      },
      /** Lets the clock reach the end of a limit of one second, and the timer fire that waits for it. */
      endLimit: async () => {
        state.now += 1;
        await new Promise((done) => setTimeout(done, 1200));
        await fixture.quiet();
      },
      pictures: () => ids.map((id) => tracer.picture(on.wt, id)),
      traces: () => ids.map((id) => tracer.get(on.wt, id)),
      /** The authors GitHub was asked for, in the order of the commits asked about. */
      authors: () =>
        asked.map((line) => nameOf(line.slice('o '.length))).join(''),
      all: made.map(({ name }) => pictureOf(name)),
      none: made.map(() => undefined),
    };
  };
  /** Opens one after another in which the numbers were stored without pictures. */
  const withNumbers = async (
    made: ReturnType<typeof commit>,
    options: Parameters<typeof tracerFixture>[0] = {},
  ) => {
    const former = setUp(made, { say: () => ({ pulls: [merged(7)] }) });
    former.state.mails = undefined;
    former.tracer.watch('a', on.wt, former.ids);
    await former.quiet();
    return setUp(made, { store: former.store, ...options });
  };
  return { on, commit, commitLocally, setUp, withNumbers };
}
