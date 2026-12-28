// filid:contract AC-text-model-names
import { describe, expect, it } from 'vitest';
import { NAME_SHAPES } from '../constants/names';
import { modelFamilies } from '../lib/names/modelFamilies';
import { resolveName } from '../lib/names/resolveName';

const { anthropic, openai } = NAME_SHAPES;
const listed = (...names: string[]) =>
  names.map((name) => ({ name, label: name.toUpperCase() }));

describe('the name of a model in the settings', () => {
  const GPT = listed(
    ...['gpt-6.9-astra', 'gpt-6.10-astra', 'gpt-6-astra', 'gpt-6.10-sol'],
    ...['gpt-7', 'gpt-7-codex-mini', 'o3', 'whisper-1'],
  );
  it.each([
    ['astra', 'gpt-6.10-astra'],
    ['Astra', 'gpt-6.10-astra'],
    ['astra-6.9', 'gpt-6.9-astra'],
    ['astra 6.9', 'gpt-6.9-astra'],
    ['Astra_6-9', 'gpt-6.9-astra'],
    ['astra-6', 'gpt-6-astra'],
    ['astra-6.0', 'gpt-6-astra'],
    // It is not in the list, and whoever is asked says whether there is one.
    ['astra-5.2', 'gpt-5.2-astra'],
    ['astra-5.0', 'gpt-5-astra'],
    ['nova-7', 'gpt-7-nova'],
  ])('is one of its family: %s', (asked, name) => {
    expect(resolveName(asked, openai, GPT)).toBe(name);
  });

  it.each([
    ...['gpt-6-astra', 'gpt-7', 'gpt-5.1', 'o3', 'o4-mini', 'whisper-1'],
    ...['nova', 'GPT-6-Astra', 'gpt-7-codex-mini', 'one'],
    ...['claude-opus-5-5', 'astra-6.9-20261001', 'sonnet[1m]', 'a/b', ''],
  ])('goes on as it is when it is no family that there is: %j', (asked) => {
    expect(resolveName(asked, openai, GPT)).toBe(asked);
  });

  it('is a name in the list before it is a family', () => {
    const both = listed('gpt-6-astra', 'astra');
    expect(resolveName('astra', openai, both)).toBe('astra');
  });

  it.each([
    ['haiku', 'claude-haiku-5-5-20261001'],
    ['haiku-5.5', 'claude-haiku-5-5-20261001'],
    ['opus', 'claude-opus-5-6'],
    ['opus-5.6', 'claude-opus-5-6'],
    ['opus 5', 'claude-opus-5-20260301'],
    ['opus-4.1', 'claude-opus-4-1'],
    ['claude-3-5-sonnet-20241022', 'claude-3-5-sonnet-20241022'],
  ])('is read by the shape of Anthropic too: %s', (asked, name) => {
    const models = listed(
      ...['claude-opus-5-6-20261101', 'claude-opus-5-6', 'claude-opus-5-5'],
      ...['claude-opus-5-20260101', 'claude-opus-5-20260301'],
      ...['claude-haiku-5-5-20261001', 'claude-3-5-sonnet-20241022'],
    );
    expect(resolveName(asked, anthropic, models)).toBe(name);
  });
});

describe('the families of the models', () => {
  it('are told in the order of the list, each with its newest one', () => {
    const models = listed(
      ...['gpt-6.9-astra', 'gpt-7', 'gpt-6-sol', 'gpt-6.10-astra'],
      ...['claude-opus-5-5', 'claude-opus-5-6'],
    );
    expect(
      modelFamilies(models).map(({ label, name, newest }) => [
        ...[name, label, newest],
      ]),
    ).toEqual([
      ['astra', 'Astra', 'Astra 6.10'],
      ['sol', 'Sol', 'Sol 6'],
      ['opus', 'Opus', 'Opus 5.6'],
    ]);
  });

  it('are those that a program names by themselves, with the efforts of the model behind them', () => {
    const model = (name: string, resolved?: string, isFamily?: true) => ({
      ...{ name, label: name, efforts: [`of ${name}`] },
      ...(resolved && { resolved }),
      ...(isFamily && { isFamily }),
    });
    const models = [
      model('default', 'claude-fable-5-2'),
      // The program may not take the newest one, and says so.
      model('claude-opus-5-6'),
      model('opus', 'claude-opus-5-5', true),
      model('haiku', undefined, true),
      model('opus[1m]', 'claude-opus-5-6[1m]'),
    ];
    expect(modelFamilies(models)).toEqual([
      ...[
        {
          ...{ name: 'fable', label: 'Fable', newest: 'Fable 5.2' },
          efforts: ['of default'],
        },
        {
          ...{ name: 'opus', label: 'Opus', newest: 'Opus 5.5' },
          efforts: ['of opus'],
        },
        { name: 'haiku', label: 'Haiku', efforts: ['of haiku'] },
      ],
    ]);
  });
});
