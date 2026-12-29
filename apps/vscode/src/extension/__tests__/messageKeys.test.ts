// filid:contract AC-extension-message-keys
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { FakeAnswer } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import {
  fakeServer,
  KEY,
} from '@plumbline/core/src/tools/text-model/__tests__/helpers/fakeServer';
import { createAnthropicModel } from '@plumbline/core/src/tools/text-model/lib/anthropic/createAnthropicModel';
import { createOpenaiModel } from '@plumbline/core/src/tools/text-model/lib/openai/createOpenaiModel';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { KEY_PLACE } from '../constants/commitMessage';
import { createMessageWriter } from '../lib/commit-message/createMessageWriter';
import { modelOf } from '../lib/commit-message/modelOf';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PLACE = 'plumbline.commitMessage.anthropicKey';
const can = { supported: true };
const LISTED = {
  body: {
    data: [
      {
        ...{ id: 'one', display_name: 'One' },
        capabilities: { effort: { ...can, low: can, high: can } },
      },
      { id: 'two', display_name: 'Two' },
    ],
  },
};
const WRITTEN = {
  body: {
    ...{ stop_reason: 'end_turn', status: 'completed' },
    content: [{ type: 'text', text: 'feat: add it' }],
  },
};
const REFUSED = {
  ...{ status: 401, body: { error: { message: `No ${KEY}` } } },
};

/** A window whose models are asked at a server of this machine. */
const setUp = async () => {
  const now = {
    ...{ list: LISTED as FakeAnswer, text: WRITTEN as FakeAnswer },
    /** Called when git is to read. */
    onGit: () => {},
  };
  const git = testRunner();
  const runner = {
    ...git,
    run: (...asked: Parameters<typeof git.run>) => {
      now.onGit();
      return git.run(...asked);
    },
  };
  const server = await fakeServer((path) =>
    path.startsWith('/v1/models') ? now.list : now.text,
  );
  const repository = TestRepository.create();
  repository.write('a.txt', '1\n');
  const box = { value: '' };
  const rootUri = vscode.Uri.file(repository.root);
  const settings = new Map<string, unknown>();
  vi.spyOn(vscode.workspace, 'getConfiguration').mockImplementation(
    () =>
      ({
        get: (key: string) => settings.get(key),
        update: async (key: string, value: unknown) =>
          void settings.set(key, value),
      }) as unknown as vscode.WorkspaceConfiguration,
  );
  const kept = new Map<string, string>();
  const secrets = {
    get: async (place: string) => kept.get(place),
    store: async (place: string, key: string) => void kept.set(place, key),
    delete: async (place: string) => void kept.delete(place),
  };
  const writer = createMessageWriter({
    onWithheld: () => undefined,
    ...{ runner, secrets },
    openGit: async () => ({ repositories: [{ rootUri, inputBox: box }] }),
    // A program has no key, and a server stands for it here.
    modelOf: (who, { key = KEY_PLACE[who] ? '' : KEY }) =>
      (who === 'openai-key' ? createOpenaiModel : createAnthropicModel)(
        server.options({ key }),
      ),
  });
  const say = vi.spyOn(vscode.window, 'showInformationMessage');
  const run = vi.spyOn(vscode.commands, 'executeCommand');
  const field = vi.spyOn(vscode.window, 'showInputBox');
  const lists: string[][] = [];
  return {
    ...{ box, field, kept, lists, now, run, say, secrets, server, settings },
    writer,
    press: () => writer.write({ rootUri }),
    said: () => say.mock.calls.map(([text]) => String(text)),
    /** Answers each list by the label of an item, or by going away. */
    pick: (...labels: string[]) =>
      vi
        .spyOn(vscode.window, 'showQuickPick')
        .mockImplementation(async (given) => {
          const items = (await given) as unknown as vscode.QuickPickItem[];
          lists.push(items.map(({ label }) => label));
          const label = labels.shift();
          return items.find((one) => one.label === label);
        }),
    chosen: () =>
      ['provider', 'model', 'effort'].map((key) =>
        settings.get(`commitMessage.${key}`),
      ),
    dispose: () => {
      server.dispose();
      repository.dispose();
    },
  };
};

type Made = Awaited<ReturnType<typeof setUp>>;

/** Changes who writes, as another window or the user by hand does. */
const chosenNow =
  (provider: string) =>
  ({ settings }: Made) =>
    void settings.set('commitMessage.provider', provider);

describe('an API key for commit messages', () => {
  let made: Made;
  beforeEach(async () => (made = await setUp()));
  afterEach(() => {
    made.dispose();
    vi.restoreAllMocks();
  });

  it('is asked for in a hidden field and kept, and is nowhere else', async () => {
    const { box, chosen, field, kept, lists, press, run, said, settings } =
      made;
    field.mockResolvedValue(` ${KEY}\n`);
    made.pick('Anthropic API key', 'One', 'high');
    await press();
    expect(field).toHaveBeenCalledOnce();
    expect(field.mock.calls[0]?.[0]).toMatchObject({ password: true });
    expect(lists).toEqual([
      ['Claude', 'Codex', 'Anthropic API key', 'OpenAI API key', 'Nobody'],
      ['One', 'Two', 'Another Model…'],
      ['Default', 'low', 'high'],
    ]);
    expect(chosen()).toEqual(['anthropic-key', 'one', 'high']);
    expect([...kept]).toEqual([[PLACE, KEY]]);
    expect(box.value).toBe('feat: add it');
    expect(made.server.asked().at(-1)).toMatchObject({ model: 'one' });
    const seen = [
      said(),
      lists,
      [...settings],
      run.mock.calls,
      field.mock.calls,
    ];
    expect(JSON.stringify(seen)).not.toContain(KEY);
  });

  it('is not kept when the server refuses it or lists nothing', async () => {
    const { chosen, field, kept, now, pick, said, writer } = made;
    field.mockResolvedValue(KEY);
    for (const list of [REFUSED, { ...REFUSED, status: 403 }, { body: {} }]) {
      now.list = list;
      pick('Anthropic API key');
      await writer.choose();
    }
    expect([kept.size, chosen()]).toEqual([
      ...[0, [undefined, undefined, undefined]],
    ]);
    expect(said()).toEqual([
      'The models could not be listed. Anthropic API did not accept the key. The key was not stored.',
      'The models could not be listed. Anthropic API gave an error. No *** The key was not stored.',
      'The models could not be listed. Anthropic API gave an error. The answer has no list of models. The key was not stored.',
    ]);
  });

  it('tells when VS Code cannot store it, and keeps the settings', async () => {
    const { chosen, field, pick, said, secrets, writer } = made;
    field.mockResolvedValue(KEY);
    secrets.store = () => Promise.reject(new Error(KEY));
    pick('Anthropic API key', 'One', 'Default');
    await writer.choose();
    expect(chosen()).toEqual([undefined, undefined, undefined]);
    expect(said()).toEqual(['VS Code could not store the key.']);
  });

  it('sends nothing when the user goes away after the key, whatever model was set before', async () => {
    const { box, field, press, server, settings } = made;
    settings.set('commitMessage.provider', 'anthropic-key');
    settings.set('commitMessage.model', 'claude-one-1');
    field.mockResolvedValue(KEY);
    made.pick('Anthropic API key');
    await press();
    expect(server.seen.map(({ path }) => path)).toEqual([
      '/v1/models?limit=1000',
    ]);
    expect(box.value).toBe('');
  });

  it.each<[string, string, (made: Made) => void]>([
    ['another writer', 'anthropic-key', chosenNow('openai-key')],
    ['nobody', 'anthropic-key', chosenNow('off')],
    ['another key', 'anthropic-key', ({ kept }) => kept.set(PLACE, 'other')],
    ['no key', 'anthropic-key', ({ kept }) => kept.delete(PLACE)],
    ['another program', 'claude', chosenNow('codex')],
  ])(
    'sends nothing after a change to %s while git reads',
    async (_, provider, change) => {
      const { box, kept, now, press, run, said, server, settings } = made;
      kept.set(PLACE, KEY);
      kept.set('plumbline.commitMessage.openaiKey', KEY);
      settings.set('commitMessage.provider', provider);
      settings.set('commitMessage.model', 'claude-one-1');
      await press();
      expect(server.seen).toHaveLength(1);
      box.value = '';
      // The models of a family are not listed either.
      settings.set('commitMessage.model', 'opus');
      now.onGit = () => change(made);
      await press();
      expect([server.seen.length, box.value, said()]).toEqual([1, '', []]);
      expect(run).toHaveBeenLastCalledWith(
        ...['setContext', 'plumbline.writingCommitMessage', false],
      );
    },
  );

  it('sends nothing after a change while the models are listed for a family', async () => {
    const { box, kept, now, press, said, server, settings } = made;
    kept.set(PLACE, KEY);
    settings.set('commitMessage.provider', 'anthropic-key');
    settings.set('commitMessage.model', 'opus');
    now.list = { body: { data: [{ id: 'claude-opus-5-5' }] }, afterMs: 200 };
    const pressed = press();
    await vi.waitFor(() => expect(server.seen).toHaveLength(1));
    kept.delete(PLACE);
    await pressed;
    expect(server.seen.map(({ method }) => method)).toEqual(['GET']);
    expect([box.value, said()]).toEqual(['', []]);
  });

  it('is used for one message when the button is pressed twice', async () => {
    const { kept, press, server, settings } = made;
    kept.set(PLACE, KEY);
    settings.set('commitMessage.provider', 'anthropic-key');
    settings.set('commitMessage.model', 'claude-one-1');
    await Promise.all([press(), press()]);
    expect(server.seen).toHaveLength(1);
  });

  it('tells when VS Code can neither read nor delete it', async () => {
    const { kept, lists, pick, press, said, secrets, settings, writer } = made;
    kept.set(PLACE, KEY);
    const { get } = secrets;
    secrets.delete = () => Promise.reject(new Error(KEY));
    pick('Anthropic API key', 'Delete the Stored Key');
    await writer.choose();
    secrets.get = () => Promise.reject(new Error(KEY));
    settings.set('commitMessage.provider', 'anthropic-key');
    pick('Anthropic API key');
    await press();
    expect(said()).toEqual([
      'VS Code could not delete the key. It is still stored.',
      'VS Code could not read the stored key.',
    ]);
    secrets.get = get;
    expect(lists).toHaveLength(3);
  });

  it('is used again, replaced, and deleted', async () => {
    const { field, kept, lists, pick, said, server, writer } = made;
    kept.set(PLACE, KEY);
    pick('Anthropic API key', 'Use the Stored Key', 'One', 'Default');
    await writer.choose();
    expect(field).not.toHaveBeenCalled();
    expect(lists[1]).toEqual([
      ...['Use the Stored Key', 'Enter Another Key…', 'Delete the Stored Key'],
    ]);
    const other = `${KEY}-other`;
    field.mockResolvedValue(other);
    pick('Anthropic API key', 'Enter Another Key…', 'One', 'Default');
    await writer.choose();
    expect(server.seen.at(-1)?.headers.authorization).toBe(`Bearer ${other}`);
    expect(kept.get(PLACE)).toBe(other);
    pick('Anthropic API key', 'Delete the Stored Key');
    await writer.choose();
    expect(kept.size).toBe(0);
    expect(said().at(-1)).toBe(
      'The key was deleted from VS Code. It stays valid until you delete it at Anthropic too.',
    );
  });

  it('is asked for by a press when it is missing', async () => {
    const { box, field, press, server, settings } = made;
    settings.set('commitMessage.provider', 'anthropic-key');
    settings.set('commitMessage.model', 'claude-one-1');
    made.pick();
    await press();
    expect([server.seen.length, box.value]).toEqual([0, '']);
    field.mockResolvedValue(KEY);
    made.pick('Anthropic API key', 'Two', 'Default');
    await press();
    expect(box.value).toBe('feat: add it');
  });

  it('lets the user write an effort where the server tells of none', async () => {
    const { chosen, field, lists, now, pick, writer } = made;
    now.list = { body: { data: [{ id: 'gpt', created: 1 }] } };
    field.mockResolvedValueOnce(KEY).mockResolvedValueOnce('low');
    pick('OpenAI API key', 'gpt', 'Another Effort…');
    await writer.choose();
    expect(lists.slice(1)).toEqual([
      ['gpt', 'Another Model…'],
      ['Default', 'Another Effort…'],
    ]);
    expect(chosen()).toEqual(['openai-key', 'gpt', 'low']);
    expect([...made.kept]).toEqual([
      ['plumbline.commitMessage.openaiKey', KEY],
    ]);
  });

  it('offers to choose again where that helps', async () => {
    const { kept, now, pick, press, said, say, settings } = made;
    kept.set(PLACE, KEY);
    settings.set('commitMessage.provider', 'anthropic-key');
    settings.set('commitMessage.model', 'gone');
    say.mockResolvedValue({ title: 'pressed' });
    const picked = pick();
    const effort = { error: { message: 'No such effort' } };
    for (const [text, times] of [
      [{ ...REFUSED, status: 404 }, 1],
      [REFUSED, 2],
      [{ status: 400, body: effort }, 3],
      [{ ...REFUSED, status: 429 }, 3],
    ] as const) {
      now.text = text;
      await press();
      expect(picked).toHaveBeenCalledTimes(times);
    }
    expect(said()).toEqual([
      'Anthropic API has no such model for your key. Choose another one.',
      'Anthropic API did not accept the key.',
      'Anthropic API does not take this effort for the model. Choose another one. No such effort',
      'Anthropic API has reached a limit of your account, or there is nothing left to pay with. No ***',
    ]);
  });

  it('asks for no name of a model when the stored key is refused', async () => {
    const { field, kept, now, pick, said, writer } = made;
    kept.set(PLACE, KEY);
    now.list = REFUSED;
    pick('Anthropic API key', 'Use the Stored Key');
    await writer.choose();
    expect(said()).toEqual(['Anthropic API did not accept the key.']);
    expect(field).not.toHaveBeenCalled();
  });
});

it('asks no server in a test', async () => {
  const around = {
    environment: {},
    home: '/nobody',
    kind: 'macos',
    isTest: true,
  } as const;
  const { signal } = new AbortController();
  for (const writer of ['anthropic-key', 'openai-key'] as const) {
    const model = modelOf(writer, { paths: {}, key: KEY }, around);
    expect(await model.models(signal)).toEqual({
      ...{ ok: false, error: { kind: 'unreachable', code: 'ECONNREFUSED' } },
    });
  }
});
