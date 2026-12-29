// filid:contract AC-extension-kept-choices
import { describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { keepChoice } from '../lib/settings/keepChoice';
import { keepHeatmapStyle } from '../lib/settings/keepHeatmapStyle';
import { turnWrapOff } from '../lib/settings/turnWrapOff';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('what was chosen in a view', () => {
  const { Global, Workspace } = vscode.ConfigurationTarget;

  it.each([
    ['of the user', undefined, Global],
    ['of the workspace that has it', 'tree', Workspace],
  ])('is written into the settings %s', async (_, workspaceValue, target) => {
    const written: unknown[][] = [];
    const settings = {
      inspect: () => ({ workspaceValue }),
      update: async (...given: unknown[]) => void written.push(given),
    };
    await keepChoice(settings, 'files.viewMode', 'list');
    expect(written).toEqual([['files.viewMode', 'list', target]]);
  });

  it.each([
    ['nothing when it is written', async () => undefined, []],
    [
      'an error when it is not',
      async () => Promise.reject(new Error('/home/ann/settings.json')),
      [['The setting plumbline.fileBlame.style could not be changed.']],
    ],
  ])('tells %s of the commits of the heatmap', async (_, update, told) => {
    const tell = vi.spyOn(vscode.window, 'showErrorMessage');
    tell.mockClear();
    const onFault = vi.fn();
    const settings = { inspect: () => undefined, update };
    await keepHeatmapStyle(settings, 'bands', onFault);
    expect(tell.mock.calls).toEqual(told);
    expect(onFault).toHaveBeenCalledTimes(told.length);
  });

  it.each([
    ['nothing when it is written', async () => undefined, []],
    [
      'an error when it is not',
      async () => Promise.reject(new Error('/home/ann/settings.json')),
      [['Word wrap could not be turned off in your user settings.']],
    ],
  ])('tells %s of word wrap for a language', async (_, update, told) => {
    const written = vi.fn(update);
    const settings = vi
      .spyOn(vscode.workspace, 'getConfiguration')
      .mockReturnValue({
        update: written,
      } as object as vscode.WorkspaceConfiguration);
    const tell = vi.spyOn(vscode.window, 'showErrorMessage');
    tell.mockClear();
    const onFault = vi.fn();
    expect(await turnWrapOff('markdown', onFault)).toBe(told.length === 0);
    // The last one has it written for the language alone.
    expect(settings.mock.calls).toEqual([
      ['editor', { languageId: 'markdown' }],
    ]);
    expect(written.mock.calls).toEqual([['wordWrap', 'off', Global, true]]);
    expect(tell.mock.calls).toEqual(told);
    expect(onFault).toHaveBeenCalledTimes(told.length);
    settings.mockRestore();
  });
});
