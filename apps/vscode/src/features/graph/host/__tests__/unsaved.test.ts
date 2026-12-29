// filid:contract AC-graph-host-unsaved
import * as fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createHostWindow } from '../lib/view/createHostWindow';
import { runsFixture } from './helpers/runsFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('text that is not saved in an editor', () => {
  const repository = TestRepository.create();
  afterEach(() => repository.dispose());

  it('is told with a preview, of the files of the repository, also through a link', async () => {
    repository.write('src/a.txt', '1');
    repository.commit('One');
    repository.run(['branch', 'side']);
    const page = await runsFixture(repository);
    const link = repository.sibling('link');
    fs.symlinkSync(repository.root, link, 'junction');
    const changed = async (path: string) => {
      const document = new FakeDocument(path, '1');
      await document.type('x', [0, 0]);
      return document;
    };
    const { workspace } = await import('#vscode/__tests__/helpers/fakeVscode');
    workspace.textDocuments = [
      await changed(`${link}/src/a.txt`),
      new FakeDocument(`${repository.root}/src/b.txt`, '1'),
      await changed(`${repository.root}/gone/c.txt`),
      await changed(`${repository.root}/..notes`),
      await changed(`${repository.root}-other/d.txt`),
      { uri: vscode.Uri.parse('untitled:e.txt'), isDirty: true },
    ];
    const nothing = () => undefined;
    const { unsavedFiles } = createHostWindow(nothing, {
      ...{ write: nothing, show: nothing },
    });
    page.host.vscode.unsaved = [...(await unsavedFiles())];
    workspace.textDocuments = [];
    const input = { ref: 'refs/heads/side' };
    expect(await page.ask('switch-branch', input)).toMatchObject({
      unsaved: ['src/a.txt', 'gone/c.txt', '..notes'],
    });
    page.host.vscode.unsaved = [];
    expect(await page.ask('switch-branch', input)).not.toHaveProperty(
      'unsaved',
    );
    page.dispose();
  });
});
