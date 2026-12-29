// filid:contract AC-cli-servers
import { afterEach, describe, expect, it } from 'vitest';
import { programSetup } from './helpers/programSetup';

const SERVER = 'ghe.example.com';
const UNKNOWN =
  /its remote is not on github\.com, and no sign-in of gh to its server is known/;

describe('a remote that is not on github.com', () => {
  let program: Awaited<ReturnType<typeof programSetup>>;
  afterEach(() => program.dispose());
  /** Two commits, which came by one pull request, on a server as `origin` names it. */
  const open = async (
    options: NonNullable<Parameters<typeof programSetup>[0]>,
  ) => {
    program = await programSetup(options);
    const { numbers, push, repository } = program;
    for (const text of ['a\n', 'a\nb\n']) {
      repository.write('file.txt', text);
      numbers.set(repository.commit('Change (#7)'), [7]);
    }
    push();
  };

  it.each([
    [`https://${SERVER}/o/r.git`],
    [`git@${SERVER}:o/r.git`],
    [`ssh://git@${SERVER}:2222/o/r.git`],
  ])('is asked with the sign-in of gh to that server: %s', async (origin) => {
    await open({ origin, server: SERVER });
    const { answer, code, told } = await program.run('trace', 'file.txt');
    expect([code, told]).toEqual([0, '']);
    expect(answer).toContain(
      `#7 Work 7 (merged) https://${SERVER}/o/r/pull/7\n`,
    );
    expect(program.servers()).toEqual([SERVER]);
    expect(program.ghStarts()).toBe(1);
  });

  it('is known the next time without gh, also offline', async () => {
    await open({ origin: `https://${SERVER}/o/r`, server: SERVER });
    const one = await program.run('trace', 'file.txt');
    expect(one.answer).toContain('(merged)');
    const before = [program.ghStarts(), program.requests()];
    expect(await program.run('trace', 'file.txt')).toEqual(one);
    expect(await program.run('trace', 'file.txt', '--offline')).toEqual(one);
    expect([program.ghStarts(), program.requests()]).toEqual(before);
  });

  it('gives what is stored after the sign-in has ended, and asks for another one for the rest', async () => {
    await open({ origin: `https://${SERVER}/o/r`, server: SERVER });
    const one = await program.run('trace', 'file.txt');
    const requests = program.requests();
    program.signOut();
    expect(await program.run('trace', 'file.txt')).toEqual(one);
    program.repository.write('new.txt', 'a\n');
    program.repository.commit('New');
    program.push();
    const { answer, told } = await program.run('trace', 'new.txt');
    expect(answer).toContain('GitHub needs a sign-in');
    expect(told).toContain('for a GitHub Enterprise server with --hostname');
    expect(program.requests()).toBe(requests);
  });

  it('is asked nothing while gh is not signed in to it', async () => {
    await open({ origin: `https://${SERVER}/o/r` });
    const { answer, code } = await program.run('trace', 'file.txt');
    expect(code).toBe(0);
    expect(answer).toMatch(UNKNOWN);
    expect(answer).not.toContain(`https://${SERVER}`);
    expect(program.servers()).toEqual([]);
  });

  it('starts no gh for lines that are not committed', async () => {
    await open({ origin: `https://${SERVER}/o/r`, server: SERVER });
    program.repository.write('file.txt', 'a\nb\nnew\n');
    const { answer } = await program.run('trace', 'file.txt:3');
    expect(answer).toContain('not committed yet  [3]');
    expect(program.ghStarts()).toBe(0);
  });

  it('starts no gh when it is offline and nothing is known of the server', async () => {
    await open({ origin: `https://${SERVER}/o/r`, server: SERVER });
    const { answer } = await program.run('trace', 'file.txt', '--offline');
    expect(answer).toMatch(UNKNOWN);
    expect([program.ghStarts(), program.requests()]).toEqual([0, 0]);
  });
});
