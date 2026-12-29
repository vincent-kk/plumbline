// Window check of the button that writes a commit message, with VS Code's own Git extension and a made-up program: no
// program of this machine is ever asked.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { installProgram } from '@plumbline/tools/src/__tests__/helpers/installProgram';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { open, pause, readUntil } from './windowHelpers';

/** The part of the interface of the Git extension that is used here. */
interface Git {
  getAPI(version: 1): {
    openRepository(root: vscode.Uri): Promise<unknown>;
    readonly repositories: readonly {
      readonly rootUri: vscode.Uri;
      readonly inputBox: { value: string };
    }[];
  };
}

const MESSAGE = 'feat: add a door';
/** Speaks as `claude` does: it tells one model, and answers a text once `hold` is gone. */
const programIn = (folder: string) => `const folder = ${JSON.stringify(folder)};
const say = (one) => console.log(JSON.stringify(one));
fs.appendFileSync(folder + '/starts', 'started\\n');
const answer = () => {
  if (fs.existsSync(folder + '/hold')) {
    setTimeout(answer, 50);
    return;
  }
  say({ type: 'system', subtype: 'init', tools: [], mcp_servers: [], apiKeySource: 'none' });
  say({ type: 'result', is_error: false, result: '${MESSAGE}' });
};
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  if (line.includes('control_request')) {
    const models = [{ value: 'one', displayName: 'One' }];
    say({ type: 'control_response', response: { subtype: 'success', response: { models, account: {} } } });
  } else {
    fs.writeFileSync(folder + '/heard', line);
    answer();
  }
});`;

async function wait(label: string, isDone: () => boolean): Promise<void> {
  assert.ok(await readUntil(isDone, Boolean), `waited too long for ${label}`);
}

/** Presses the button in two repositories, stops one, and changes a box meanwhile. */
export async function checkCommitMessageWindow(): Promise<void> {
  const repositories = [TestRepository.create(), TestRepository.create()];
  const [first, second] = repositories as [TestRepository, TestRepository];
  const folder = first.sibling('program');
  fs.mkdirSync(folder);
  const at = (name: string) => path.join(folder, name);
  const claude = installProgram(at('claude'), programIn(folder));
  const settings = vscode.workspace.getConfiguration('plumbline.commitMessage');
  const set = (key: string, value?: string) =>
    settings.update(key, value, vscode.ConfigurationTarget.Global);
  try {
    for (const repository of repositories) {
      repository.write('a.txt', 'one\n');
      repository.commit('Seed the file');
      repository.write('a.txt', 'two\n');
    }
    const extension = vscode.extensions.getExtension<Git>('vscode.git');
    assert.ok(extension, 'the Git extension is not there');
    const git = (await extension.activate()).getAPI(1);
    const boxOf = async ({ root }: TestRepository) => {
      await git.openRepository(vscode.Uri.file(root));
      const found = git.repositories.find(
        // It still has the repositories of the checks before, whose folders are gone.
        ({ rootUri: { fsPath } }) =>
          fs.existsSync(fsPath) &&
          fs.realpathSync.native(fsPath) === fs.realpathSync.native(root),
      );
      assert.ok(found, 'the Git extension did not open the repository');
      return found;
    };
    const [one, two] = [await boxOf(first), await boxOf(second)];
    await open(path.join(first.root, 'a.txt'), 0);
    await set('claudePath', claude);
    await set('provider', 'claude');
    const write = ({ rootUri }: typeof one) =>
      vscode.commands.executeCommand('plumbline.commitMessage.write', {
        rootUri,
      });

    await write(two);
    assert.equal(two.inputBox.value, MESSAGE);
    assert.equal(one.inputBox.value, '', 'the other box was written into');
    const heard = fs.readFileSync(at('heard'), 'utf8');
    assert.match(heard, /-one.*\+two/);
    assert.match(heard, /Seed the file/);

    // A press on the other button leaves the box as it is, and ends the program.
    fs.rmSync(at('heard'));
    fs.writeFileSync(at('hold'), '');
    const stopped = write(one);
    await wait('the text to arrive', () => fs.existsSync(at('heard')));
    await vscode.commands.executeCommand('plumbline.commitMessage.stop');
    await stopped;
    assert.equal(one.inputBox.value, '');

    // What the user types meanwhile stays. Its message waits for a button, so the command goes on.
    fs.rmSync(at('heard'));
    void write(one);
    await wait('the second text', () => fs.existsSync(at('heard')));
    one.inputBox.value = 'typed';
    fs.rmSync(at('hold'));
    await pause(1_000);
    assert.equal(one.inputBox.value, 'typed', 'the text of the user is lost');
    await vscode.commands.executeCommand('notifications.clearAll');
    const starts = fs.readFileSync(at('starts'), 'utf8').trim().split('\n');
    assert.equal(starts.length, 3, 'a press starts one program');
  } finally {
    fs.rmSync(at('hold'), { force: true });
    await set('provider');
    await set('claudePath');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repositories.forEach((repository) => repository.dispose());
  }
}
