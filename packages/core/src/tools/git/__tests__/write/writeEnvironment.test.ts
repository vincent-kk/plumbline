// filid:contract AC-git-write-environment
import { describe, expect, it } from 'vitest';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { SystemKind } from '#core/tools/platform';
import { writeEnvironment } from '../../lib/write/environment/writeEnvironment';

const SET = {
  ...{ GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: ':', GIT_SEQUENCE_EDITOR: ':' },
};
const of = (
  inherited: Record<string, string | undefined>,
  kind: SystemKind = 'linux',
) => writeEnvironment(inherited, kind);
const DESKTOP = '/Applications/My App.app/resources/extensions/git/dist';
const SERVER = '/home/u/.vscode-server/bin/abc/extensions/git/dist';
const WINDOWS = 'C:\\Program Files\\App\\resources\\extensions\\git\\dist';

describe('the environment of a write', () => {
  it('is that of the user', () => {
    const user = {
      ...{ PATH: '/bin', LANG: 'ko_KR.UTF-8', SSH_AUTH_SOCK: '/s' },
      ...{ GIT_SSH_COMMAND: 'ssh -v', GIT_CONFIG_GLOBAL: '/g' },
      ...{ GIT_AUTHOR_NAME: 'Ann', GIT_ASKPASS: '/usr/bin/ask' },
      SSH_ASKPASS: '/usr/bin/ask',
    };
    expect(of({ ...user, EMPTY: undefined })).toEqual({ ...user, ...SET });
  });

  it('leads to no other repository, by any variable git names', () => {
    const repository = TestRepository.create();
    const names = repository
      .text(['rev-parse', '--local-env-vars'])
      .split('\n');
    repository.dispose();
    expect(names).toContain('GIT_INDEX_FILE');
    const counted = { GIT_CONFIG_KEY_0: 'a.b', GIT_CONFIG_VALUE_10: 'c' };
    const set = Object.fromEntries(names.map((name) => [name, 'x']));
    expect(of({ ...set, ...counted })).toEqual(SET);
  });

  it('has nothing of the commit that an editor was started for', () => {
    const ofCommit = {
      ...{ GIT_AUTHOR_NAME: 'Old', GIT_AUTHOR_EMAIL: 'o@x' },
      ...{ GIT_AUTHOR_DATE: '1 +0000', GIT_COMMITTER_DATE: '1 +0000' },
      ...{ GIT_CHERRY_PICK_HELP: 'x', GIT_REFLOG_ACTION: 'x' },
      GIT_EXEC_PATH: '/x',
    };
    const committer = { GIT_COMMITTER_NAME: 'Me', GIT_COMMITTER_EMAIL: 'm@x' };
    const all = { ...ofCommit, ...committer };
    expect(of({ ...all, GIT_INDEX_FILE: 'x' })).toEqual({
      ...committer,
      ...SET,
    });
    expect(of({ ...all, GIT_PREFIX: '' })).toEqual({ ...committer, ...SET });
    expect(of(all)).toEqual({ ...all, ...SET });
  });

  it('opens no editor, whatever the user set', () => {
    expect(of({ GIT_EDITOR: 'vim', GIT_SEQUENCE_EDITOR: 'vim' })).toEqual(SET);
  });

  it.each([
    ['of a desktop', DESKTOP, `${DESKTOP}/askpass.sh`],
    ['of a server', SERVER, `${SERVER}/ssh-askpass.sh`],
    ['of Windows', WINDOWS, `${WINDOWS}\\askpass.sh`],
    ['in a place of its own', '/opt/x', '/opt/x/askpass.sh'],
  ])('has no password program of VS Code %s', (_, folder, program) => {
    const main = {
      VSCODE_GIT_ASKPASS_MAIN: `${folder}${folder.includes('\\') ? '\\' : '/'}askpass-main.js`,
      VSCODE_GIT_IPC_HANDLE: '/tmp/s',
    };
    const both = { GIT_ASKPASS: program, SSH_ASKPASS: program };
    expect(of({ ...main, ...both })).toEqual(SET);
    expect(of({ ...main, GIT_ASKPASS: '/usr/bin/ask' })).toEqual({
      ...{ GIT_ASKPASS: '/usr/bin/ask', ...SET },
    });
  });

  it('has none either when only the program is left of the variables', () => {
    expect(of({ GIT_ASKPASS: `${DESKTOP}/askpass.sh` })).toEqual(SET);
  });

  it('knows the names on Windows in any letters', () => {
    const inherited = { Git_Dir: 'x', git_editor: 'vim', Path: 'C:' };
    expect(of(inherited, 'windows')).toEqual({ Path: 'C:', ...SET });
    expect(of(inherited)).toEqual({ ...inherited, ...SET });
  });
});
