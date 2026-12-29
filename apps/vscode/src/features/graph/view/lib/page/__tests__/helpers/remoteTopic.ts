import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';

/**
 * A repository on `main` with a branch `topic` that follows `o/topic`, and somebody else who pushes there. Both have a line
 * in `shared`.
 */
export function remoteTopic() {
  const mine = TestRepository.create();
  const git = (...words: string[]) => mine.run(words);
  mine.write('shared', 'first');
  mine.commit('One');
  git('init', '-q', '--bare', '-b', 'main', mine.sibling('server.git'));
  git('remote', 'add', 'o', mine.sibling('server.git'));
  git('push', '-q', '-u', 'o', 'main');
  git('checkout', '-q', '-b', 'topic');
  mine.write('topic', '1');
  mine.commit('Topic');
  git('push', '-q', '-u', 'o', 'topic');
  git('checkout', '-q', 'main');
  git('clone', '-q', mine.sibling('server.git'), mine.sibling('theirs'));
  const theirs = mine.adopt('theirs');
  theirs.run(['checkout', '-q', 'topic']);
  return {
    ...{ mine, git },
    server: mine.adopt('server.git'),
    current: () => mine.text(['branch', '--show-current']),
    idOf: (name: string) => mine.text(['rev-parse', name]),
    /** Commits on the branch of the remote. @returns The commit. */
    theyCommit: (file = 'theirs') => {
      theirs.write(file, 'theirs');
      const id = theirs.commit('Theirs');
      theirs.run(['push', '-q']);
      return id;
    },
    /** Commits on `topic` here, and goes back to `main`. @returns The commit. */
    iCommit: () => {
      git('checkout', '-q', 'topic');
      mine.write('mine', 'mine');
      const id = mine.commit('Mine');
      git('checkout', '-q', 'main');
      return id;
    },
  };
}
