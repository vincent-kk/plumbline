// filid:contract AC-cli-landed
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { programSetup } from './helpers/programSetup';

describe('landed', () => {
  let program: Awaited<ReturnType<typeof programSetup>>;
  beforeEach(async () => {
    program = await programSetup();
  });
  afterEach(() => program.dispose());

  it('has the merges of a commit, what is on the branch itself, and what is not in it', async () => {
    const { numbers, push, repository } = program;
    const commit = (name: string) => {
      repository.write(`${name}.txt`, name);
      return repository.commit(name);
    };
    const first = commit('First');
    repository.run(['checkout', '-q', '-b', 'topic']);
    const work = commit('Work');
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic']);
    const merge = repository.head();
    push();
    numbers.set(work, [7]);
    repository.run(['checkout', '-q', '-b', 'other']);
    const other = commit('Other');
    const words = ['landed', work, first, other, '--into', 'main'];
    const { answer, code } = await program.run(...words, '--json');
    expect(code).toBe(0);
    expect(JSON.parse(answer)).toMatchObject({
      into: 'main',
      commits: [
        {
          ...{ id: work, title: 'Work', way: 'merged' },
          merges: [{ id: merge, title: 'Merge topic' }],
          pull: { certainty: 'confirmed', pull: { number: 7 } },
        },
        { id: first, way: 'direct', merges: [], pull: { certainty: 'none' } },
        { id: other, way: 'absent', merges: [] },
      ],
    });
    const text = (await program.run(...words)).answer;
    expect(text).toContain(`  by ${merge.slice(0, 12)}  Merge topic\n`);
    expect(text).toContain('  on the line of main itself\n');
    expect(text).toContain('  not in main\n');
  });

  it('does not find a commit whose pull request was squashed, but tells that this is merged', async () => {
    const { numbers, push, repository } = program;
    repository.write('a.txt', 'a');
    repository.commit('First');
    repository.run(['checkout', '-q', '-b', 'topic']);
    repository.write('b.txt', 'b');
    const work = repository.commit('Work');
    repository.run(['update-ref', 'refs/remotes/origin/topic', 'topic']);
    repository.run(['checkout', '-q', 'main']);
    repository.run(['merge', '-q', '--squash', 'topic']);
    const squash = repository.commit('Work (#7)');
    push();
    numbers.set(work, [7]).set(squash, [7]);
    const words = ['landed', work, squash, '--into', 'main', '--json'];
    const pull = {
      certainty: 'confirmed',
      pull: { number: 7, state: 'merged' },
    };
    expect(JSON.parse((await program.run(...words)).answer)).toMatchObject({
      commits: [
        { id: work, way: 'absent', merges: [], pull },
        { id: squash, way: 'direct', merges: [], pull },
      ],
    });
  });

  it('says that absent is in doubt in a shallow clone, and only there', async () => {
    const { push, repository, run, runIn, shallowClone } = program;
    const [old, newest] = ['Old', 'Newest'].map((name) => {
      repository.write('a.txt', name);
      return repository.commit(name);
    });
    push();
    repository.run(['tag', 'v1', old!]);
    repository.run(['checkout', '-q', '-b', 'other']);
    repository.write('b.txt', 'b');
    const other = repository.commit('Other');
    const { root } = shallowClone('v1');
    const wayIn = async (said: ReturnType<typeof run>) => {
      const { answer, told } = await said;
      const { commits, isShallow } = JSON.parse(answer);
      const isTold = told.includes('git fetch --unshallow');
      return [commits[0].way, isShallow, isTold];
    };
    const landed = (id: string) => ['landed', id, '--into', 'main', '--json'];
    expect(await wayIn(runIn(root, landed(old!)))).toEqual([
      'absent',
      true,
      true,
    ]);
    expect(await wayIn(runIn(root, landed(newest!)))).toEqual([
      'direct',
      false,
      false,
    ]);
    expect(await wayIn(run(...landed(other)))).toEqual([
      'absent',
      false,
      false,
    ]);
  });

  it('says that a merge is in doubt where the line of the branch is cut off before it', async () => {
    const { repository, run, runIn, shallowClone } = program;
    const commit = (name: string) => {
      repository.write(`${name}.txt`, name);
      return repository.commit(name);
    };
    const [old] = ['Old', 'Middle', 'Newest'].map(commit);
    repository.run(['checkout', '-q', '-b', 'topic', old!]);
    const topic = commit('Topic');
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic']);
    const { root } = shallowClone();
    const deepen = ['fetch', '-q', '--depth=3', `file://${repository.root}`];
    repository.run([...deepen, 'main'], { cwd: root });
    const wayIn = async (said: ReturnType<typeof run>) => {
      const { answer, told } = await said;
      const { commits, isShallow } = JSON.parse(answer);
      const isTold = told.includes('git fetch --unshallow');
      return [commits[0].way, isShallow, isTold];
    };
    const landed = (id: string) => ['landed', id, '--into', 'main', '--json'];
    expect(await wayIn(run(...landed(old!)))).toEqual(['direct', false, false]);
    expect(await wayIn(runIn(root, landed(old!)))).toEqual([
      ...['merged', true, true],
    ]);
    expect(await wayIn(run(...landed(topic)))).toEqual([
      ...['merged', false, false],
    ]);
  });

  it('has no doubt about a merge above the end of a shallow clone', async () => {
    const { repository, runIn, shallowClone } = program;
    repository.write('a.txt', 'a');
    repository.commit('Old');
    const clone = shallowClone();
    clone.run(['checkout', '-q', '-b', 'topic']);
    clone.write('b.txt', 'b');
    const topic = clone.commit('Topic');
    clone.run(['checkout', '-q', 'main']);
    clone.run(['merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic']);
    const words = ['landed', topic, '--into', 'main', '--json'];
    const { answer, told } = await runIn(clone.root, words);
    expect(JSON.parse(answer)).toMatchObject({
      ...{ commits: [{ way: 'merged' }], isShallow: false },
    });
    expect(told).toBe('');
  });

  it('ends with a reason for a branch that is not there', async () => {
    program.repository.write('a.txt', 'a');
    program.repository.commit('One');
    expect(await program.run('landed', 'HEAD', '--into', 'gone')).toMatchObject(
      { code: 1, told: 'There is no commit gone.' },
    );
  });
});
