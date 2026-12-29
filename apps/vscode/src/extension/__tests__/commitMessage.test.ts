// filid:contract AC-extension-commit-message
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { Result } from '@plumbline/core/tools/git';
import type { ModelFailure } from '@plumbline/core/tools/text-model';
import type { ModelChoice } from '@plumbline/core/src/tools/text-model/types/textModel';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { chooseModel } from '../lib/commit-message/chooseModel';
import { createMessageWriter } from '../lib/commit-message/createMessageWriter';
import { failureText } from '../lib/commit-message/failureText';
import { modelOf } from '../lib/commit-message/modelOf';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NO_KEYS = {
  get: async () => undefined,
  store: async () => undefined,
  delete: async () => undefined,
};

/** A window with repositories, a model that answers as a test says, and settings that can be written. */
const setUp = (count = 1) => {
  const repositories = Array.from({ length: count }, () => {
    const repository = TestRepository.create();
    repository.write('a.txt', '1\n');
    return repository;
  });
  const boxes = repositories.map(({ root }) => ({
    rootUri: vscode.Uri.file(root),
    inputBox: { value: '' },
  }));
  const settings = new Map<string, unknown>([
    ['commitMessage.provider', 'claude'],
  ]);
  vi.spyOn(vscode.workspace, 'getConfiguration').mockImplementation(
    () =>
      ({
        get: (key: string) => settings.get(key),
        update: async (key: string, value: unknown) =>
          void settings.set(key, value),
      }) as unknown as vscode.WorkspaceConfiguration,
  );
  const asked: { text: string; model?: string; effort?: string }[] = [];
  const withheld: number[][] = [];
  const now = {
    answer: { ok: true, value: 'feat: add it' } as Result<string, ModelFailure>,
    wait: undefined as Promise<void> | undefined,
    models: { ok: true, value: [] } as Result<ModelChoice[], ModelFailure>,
    git: true,
  };
  const run = vi.spyOn(vscode.commands, 'executeCommand');
  const writer = createMessageWriter({
    runner: testRunner(),
    secrets: NO_KEYS,
    onWithheld: (...counts) => void withheld.push(counts),
    openGit: async () => (now.git ? { repositories: boxes } : undefined),
    modelOf: () => ({
      models: async () => now.models,
      write: async (question, signal) => {
        asked.push(question);
        const stopped = new Promise<Result<string, ModelFailure>>((done) =>
          signal.addEventListener('abort', () =>
            done({ ok: false, error: { kind: 'cancelled' } }),
          ),
        );
        const answer = Promise.resolve(now.wait).then(() => now.answer);
        return Promise.race([stopped, answer]);
      },
    }),
  });
  const say = vi.spyOn(vscode.window, 'showInformationMessage');
  const first = [...run.mock.calls];
  run.mockClear();
  return {
    ...{ asked, boxes, first, now, repositories, run, say, settings, writer },
    withheld,
    box: boxes[0]!.inputBox,
    press: (at = 0) => writer.write({ rootUri: boxes[at]!.rootUri }),
    said: () => say.mock.calls.map(([text]) => String(text)),
    /** Answers the next messages with their button. */
    pressButton: () => say.mockResolvedValue({ title: 'pressed' }),
    dispose: () => repositories.forEach((one) => one.dispose()),
  };
};

describe('the button that writes a commit message', () => {
  let made: ReturnType<typeof setUp>;
  beforeEach(() => (made = setUp()));
  afterEach(() => {
    made.dispose();
    vi.restoreAllMocks();
  });

  it('puts it into the empty box without a word, and shows the other button meanwhile', async () => {
    const { asked, box, press, run, said, settings } = made;
    settings.set('commitMessage.model', 'one');
    settings.set('commitMessage.effort', 'low');
    await press();
    expect(box.value).toBe('feat: add it');
    expect(asked).toMatchObject([{ model: 'one', effort: 'low' }]);
    expect(asked[0]?.text).toContain('+1');
    expect(said()).toEqual([]);
    expect(run.mock.calls).toEqual([
      ['setContext', 'plumbline.writingCommitMessage', true],
      ['setContext', 'plumbline.writingCommitMessage', false],
    ]);
  });

  it('offers to write in a window that still holds what an extension host before this one said', () => {
    expect(made.first).toEqual([
      ['setContext', 'plumbline.writingCommitMessage', false],
    ]);
  });

  it('takes the text in the box for a hint, and replaces it without a word', async () => {
    const { asked, box, press, said } = made;
    box.value = 'the lock';
    await press();
    expect(asked[0]?.text).toContain('<hint>\nthe lock\n</hint>');
    expect([box.value, said()]).toEqual(['feat: add it', []]);
  });

  it('leaves a box alone that was changed meanwhile, until it is told to use it', async () => {
    const { box, now, press, pressButton, said } = made;
    const write = async () => {
      const waited = Promise.withResolvers<void>();
      now.wait = waited.promise;
      const pressed = press();
      await vi.waitFor(() => expect(made.asked.length).toBeGreaterThan(0));
      box.value = 'typed';
      waited.resolve();
      await pressed;
    };
    await write();
    expect([box.value, said()]).toEqual([
      ...[
        'typed',
        [
          'The message is ready, but you changed the box meanwhile, so your text was left as it is.',
        ],
      ],
    ]);
    made.asked.length = 0;
    box.value = '';
    pressButton();
    await write();
    expect(said().slice(1)).toEqual([said()[0]]);
    expect(box.value).toBe('feat: add it');
  });

  it('offers a message only when a commit was made meanwhile, which may not fit any more', async () => {
    const { asked, box, now, press, pressButton, repositories, said } = made;
    const write = async () => {
      const waited = Promise.withResolvers<void>();
      now.wait = waited.promise;
      asked.length = 0;
      const pressed = press();
      await vi.waitFor(() => expect(asked).toHaveLength(1));
      repositories[0]?.commit('Own');
      waited.resolve();
      await pressed;
    };
    await write();
    expect([box.value, said()]).toEqual([
      '',
      [
        'The message is ready, but what you will commit may have changed meanwhile, so it was not put into the box.',
      ],
    ]);
    repositories[0]?.write('a.txt', '2\n');
    pressButton();
    await write();
    expect(box.value).toBe('feat: add it');
  });

  it('stops without a word, and asks no second time meanwhile', async () => {
    const { asked, box, now, press, said, writer } = made;
    now.wait = new Promise(() => undefined);
    const pressed = press();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await press();
    writer.stop();
    await pressed;
    expect([asked.length, box.value, said()]).toEqual([1, '', []]);
  });

  it('says only in the log that not all of a file was sent', async () => {
    const { box, press, said, settings, withheld } = made;
    await press();
    expect(withheld).toEqual([]);
    box.value = '';
    settings.set('commitMessage.namesOnly', ['a.txt']);
    await press();
    expect([withheld, said()]).toEqual([[[1, 0]], []]);
  });

  it('tells why there is no message, and leaves the box alone', async () => {
    const { box, now, press, pressButton, run, said } = made;
    box.value = 'mine';
    now.answer = {
      ok: false,
      error: { kind: 'failed', words: 'See [this](command:quit)' },
    };
    await press();
    now.answer = { ok: false, error: { kind: 'not-found' } };
    pressButton();
    await press();
    now.git = false;
    await press();
    expect(said()).toEqual([
      'Claude gave an error. See [this] (command:quit)',
      'Claude was not found. Install its program, or set its path in the settings of Plumbline.',
      expect.stringContaining('Git extension'),
    ]);
    expect(run).toHaveBeenCalledWith(
      ...['workbench.action.openSettings', 'plumbline.commitMessage'],
    );
    expect(box.value).toBe('mine');
  });
});

it('writes for the repository of the button, and asks when there is none', async () => {
  const made = setUp(2);
  const { boxes, press, writer } = made;
  const pick = vi.spyOn(vscode.window, 'showQuickPick');
  await press(1);
  expect(pick).not.toHaveBeenCalled();
  expect(boxes.map(({ inputBox }) => inputBox.value)).toEqual([
    ...['', 'feat: add it'],
  ]);
  await writer.write(undefined);
  expect(boxes[0]?.inputBox.value).toBe('');
  pick.mockImplementation(async (items) => (await items)[0]);
  await writer.write(undefined);
  expect(boxes[0]?.inputBox.value).toBe('feat: add it');
  made.dispose();
  vi.restoreAllMocks();
});

describe('the choice of a model', () => {
  let made: ReturnType<typeof setUp>;
  /** Answers each list by the label of an item, or by going away. */
  const choose = (...labels: (string | undefined)[]) => {
    const lists: string[][] = [];
    vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(
      async (given) => {
        const items = (await given) as unknown as vscode.QuickPickItem[];
        lists.push(items.map(({ label }) => label));
        const label = labels.shift();
        return items.find((one) => one.label === label);
      },
    );
    return lists;
  };
  const kept = () =>
    ['provider', 'model', 'effort'].map((key) =>
      made.settings.get(`commitMessage.${key}`),
    );
  beforeEach(() => {
    made = setUp();
    made.settings.clear();
    made.now.models = {
      ok: true,
      value: [
        { name: 'one', label: 'One', efforts: ['low', 'high'] },
        { name: 'two', label: 'Two', efforts: [] },
      ],
    };
  });
  afterEach(() => {
    made.dispose();
    vi.restoreAllMocks();
  });

  it('asks who, which model and how much, and keeps all three', async () => {
    const lists = choose('Codex', 'One', 'high');
    await made.writer.choose();
    expect(lists).toEqual([
      ...[
        ['Claude', 'Codex', 'Anthropic API key', 'OpenAI API key', 'Nobody'],
        ['Default', 'One', 'Two', 'Another Model…'],
      ],
      ['Default', 'low', 'high'],
    ]);
    expect(kept()).toEqual(['codex', 'one', 'high']);
    choose('Claude', 'Two');
    await made.writer.choose();
    expect(kept()).toEqual(['claude', 'two', undefined]);
    expect(choose('Nobody')).toEqual([]);
    await made.writer.choose();
    expect(kept()).toEqual(['off', 'two', undefined]);
  });

  it('offers the families first, each with what it is now, and every model behind them', async () => {
    const named = (name: string, efforts: string[]) => ({
      ...{ name, label: name, efforts },
    });
    made.now.models = {
      ok: true,
      value: [
        named('gpt-6.2-astra', ['low']),
        named('gpt-6.3-astra', ['low', 'max']),
        named('gpt-7', []),
      ],
    };
    const lists = choose('Codex', 'Astra', 'max');
    const pick = vi.mocked(vscode.window.showQuickPick);
    await made.writer.choose();
    expect(lists.slice(1)).toEqual([
      ['Default', 'Astra', 'Specific Version…'],
      ['Default', 'low', 'max'],
    ]);
    expect(await pick.mock.calls[1]?.[0]).toMatchObject([
      {},
      { description: 'The newest one, now Astra 6.3' },
      {},
    ]);
    expect(kept()).toEqual(['codex', 'astra', 'max']);
    const all = choose('Codex', 'Specific Version…', 'gpt-6.2-astra', 'low');
    await made.writer.choose();
    expect(all[2]).toEqual([
      ...['gpt-6.2-astra', 'gpt-6.3-astra', 'gpt-7', 'Another Model…'],
    ]);
    expect(kept()).toEqual(['codex', 'gpt-6.2-astra', 'low']);
    choose('Claude', 'Specific Version…', undefined);
    await made.writer.choose();
    expect(kept()).toEqual(['codex', 'gpt-6.2-astra', 'low']);
  });

  it('says of a family no more than it knows', async () => {
    const opus = { name: 'opus', label: 'Opus', efforts: [] };
    made.now.models = { ok: true, value: [{ ...opus, isFamily: true }] };
    choose('Claude', 'Opus');
    const pick = vi.mocked(vscode.window.showQuickPick);
    await made.writer.choose();
    expect(await pick.mock.calls[1]?.[0]).toMatchObject([
      ...[{}, { label: 'Opus', description: 'The newest one' }, {}],
    ]);
    expect(kept()).toEqual(['claude', 'opus', undefined]);
  });

  it('says where the button is only when it was not there', async () => {
    made.settings.set('commitMessage.provider', 'off');
    const at =
      'writes your commit messages now. The button is at the head of Source Control.';
    for (const [name, now] of [
      ['Claude', [`Claude ${at}`]],
      // The button is there already.
      ['Codex', []],
      ['Nobody', []],
      ['Codex', [`Codex ${at}`]],
    ] as const) {
      made.say.mockClear();
      choose(name, 'Default');
      await made.writer.choose();
      expect(made.said()).toEqual(now);
    }
  });

  it('says at once what is sent, and to whom', async () => {
    const pick = vi.spyOn(vscode.window, 'showQuickPick');
    pick.mockResolvedValue(undefined);
    await made.writer.choose();
    const [items] = pick.mock.calls[0] ?? [];
    const sent =
      'your changes with nearby lines, new files, the last ten messages and your draft';
    expect(await items).toMatchObject([
      { label: 'Claude', detail: `Sends Anthropic ${sent}` },
      { label: 'Codex', detail: `Sends OpenAI ${sent}` },
      {
        ...{ label: 'Anthropic API key', detail: `Sends Anthropic ${sent}` },
        description: 'Paid for by use, with a key of yours',
      },
      { label: 'OpenAI API key', detail: `Sends OpenAI ${sent}` },
      { label: 'Nobody', detail: 'Takes the button away from Source Control' },
    ]);
  });

  it.each([
    [[undefined]],
    [['Codex', undefined]],
    [['Codex', 'One', undefined]],
  ])('keeps nothing when the user goes away: %j', async (labels) => {
    choose(...labels);
    await made.writer.choose();
    expect(kept()).toEqual([undefined, undefined, undefined]);
  });

  it('takes a name that is in no list, also when there is none', async () => {
    made.settings.set('commitMessage.provider', 'claude');
    const input = vi.spyOn(vscode.window, 'showInputBox');
    input.mockResolvedValueOnce(' three ').mockResolvedValueOnce('');
    choose('Claude', 'Another Model…');
    await made.writer.choose();
    expect(kept()).toEqual(['claude', 'three', undefined]);
    made.now.models = { ok: false, error: { kind: 'failed', words: 'Odd' } };
    input.mockResolvedValueOnce('four').mockResolvedValueOnce('max');
    choose('Codex');
    await made.writer.choose();
    expect(made.said()).toEqual([
      'The models could not be listed. Codex gave an error. Odd',
    ]);
    expect(kept()).toEqual(['codex', 'four', 'max']);
  });

  it('ends where the program is missing, not signed in or asks somebody else', async () => {
    for (const kind of [
      ...(['not-found', 'signed-out', 'other-provider'] as const),
    ]) {
      choose('Claude');
      const models = async () => ({ ok: false, error: { kind } }) as const;
      const chosen = await chooseModel('off', () => ({ models }), NO_KEYS);
      expect(chosen).toBeUndefined();
    }
    expect(made.said()).toHaveLength(3);
  });

  it('comes first when nobody writes yet', async () => {
    made.settings.set('commitMessage.provider', 'ask');
    choose('Claude', 'Default');
    await made.press();
    expect(kept()).toEqual(['claude', undefined, undefined]);
    expect(made.box.value).toBe('feat: add it');
    made.settings.set('commitMessage.provider', 'ask');
    made.box.value = '';
    made.asked.length = 0;
    choose(undefined);
    await made.press();
    expect([made.asked, made.box.value, kept()[0]]).toEqual([[], '', 'ask']);
  });
});

it('has words for each reason but a cancellation', () => {
  const kinds = [
    ...['no-changes', 'conflicts', 'empty-answer', 'long-answer', 'not-found'],
    ...['signed-out', 'other-provider', 'uses-key', 'has-tools', 'no-answer'],
    ...['key-refused', 'unknown-model'],
  ] as const;
  const texts = kinds.map((kind) => failureText({ kind }, 'codex'));
  expect(new Set(texts).size).toBe(kinds.length);
  expect(failureText({ kind: 'limited', words: '' }, 'codex')).toBe(
    'Codex has reached a limit of your subscription. Try again later, or choose another model.',
  );
  const words = 'Why';
  expect([
    failureText({ kind: 'refused-effort', words }, 'openai-key'),
    failureText({ kind: 'unreachable', code: 'ENOTFOUND' }, 'openai-key'),
  ]).toEqual([
    'OpenAI API does not take this effort for the model. Choose another one. Why',
    'OpenAI API could not be reached. Check your network and the proxy settings of VS Code. (ENOTFOUND)',
  ]);
  // Each of these can be known only after the text was sent.
  for (const kind of ['uses-key', 'has-tools'] as const) {
    expect(failureText({ kind }, 'claude')).not.toContain('Nothing was sent');
  }
  expect(failureText({ kind: 'cancelled' }, 'codex')).toBeUndefined();
});

it('finds no program of this machine in a test, but for one that the settings name', async () => {
  const around = {
    environment: process.env,
    home: '/nobody',
    kind: 'macos',
    isTest: true,
  } as const;
  for (const writer of ['claude', 'codex'] as const) {
    const { signal } = new AbortController();
    const hidden = modelOf(writer, { paths: {} }, around);
    expect(await hidden.models(signal)).toEqual({
      ...{ ok: false, error: { kind: 'not-found' } },
    });
    const named = modelOf(writer, { paths: { [writer]: '/nobody/x' } }, around);
    expect(await named.models(signal)).toMatchObject({ ok: false });
  }
});
