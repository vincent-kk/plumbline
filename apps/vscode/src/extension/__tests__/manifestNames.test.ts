// filid:contract AC-extension-names
import * as fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  BLAME_DEFERRED_CONTEXT_KEY,
  CAN_SHOW_COMMITS_CONTEXT_KEY,
  SHOWS_COMMITS_CONTEXT_KEY,
} from '#vscode/features/blame/constants/contextKeys';
import { HOVER_SELECTOR } from '#vscode/features/blame/constants/fileSelector';
import {
  HAS_COMMIT_KEY,
  PIN_STATE,
  PINNED_KEY,
  ROW_CONTEXT,
  SIDE_BAR_VIEW,
} from '#vscode/features/commit-details/constants/views';
import {
  FILES_VIEW_MODE,
  SETTING_KEY,
  SETTINGS_SECTION,
} from '../constants/settings';
import {
  CAN_OPEN_FILE_CONTEXT_KEY,
  CAN_RETURN_CONTEXT_KEY,
  CAN_STRIP_CONTEXT_KEY,
  CUT_REVIEW_SCHEME,
  COMMENTS,
  HAS_FILES_CONTEXT_KEY,
  REVIEWER_VIEW,
} from '#vscode/features/pull-request/host/constants/views';
import { CUT_COMMIT_SCHEME } from '#vscode/tools/commit-acts/constants/cutCommitScheme';
import { cutName } from '#vscode/tools/revisions/lib/changes/cut/cutName';
import { CONTRIBUTED_COMMANDS } from '#vscode/__tests__/extension/contributedCommands';
import { PROVIDER, WRITING_CONTEXT_KEY } from '../constants/commitMessage';
import { SCREENS } from '../constants/screens';
import { TITLE_ANSWERS } from '../constants/titleAnswers';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const { contributes }: typeof import('../../../package.json') = JSON.parse(
  fs.readFileSync('package.json', 'utf8'),
);
const VIEWS: readonly string[] = [
  ...Object.values(SIDE_BAR_VIEW),
  REVIEWER_VIEW,
];
const ANSWERS = Object.values(TITLE_ANSWERS);
/** Every condition of the manifest, wherever it stands. */
const conditions = [
  ...JSON.stringify(contributes).matchAll(/"when":"((?:[^"\\]|\\.)*)"/g),
].map(([, when = '']) => when);
const found = (pattern: RegExp) =>
  [
    ...new Set(
      conditions.flatMap((when) =>
        [...when.matchAll(pattern)].map(([, name = '']) => name),
      ),
    ),
  ].toSorted();

describe('the names that the manifest and the code share', () => {
  it('are the same views', () => {
    const views = Object.values(contributes.views).flat();
    expect(views.map(({ id }) => id).toSorted()).toEqual(VIEWS.toSorted());
    for (const view of found(/\bview == ([\w.]+)/g)) {
      expect(VIEWS).toContain(view);
    }
  });

  it('are the views that the list of the status bar goes to', () => {
    const { commitDetails, review } = SCREENS;
    // The list offers them in this order.
    expect(Object.keys(SCREENS)).toEqual([
      ...['graph', 'review', 'commitDetails', 'messages'],
    ]);
    for (const { command } of [commitDetails, review]) {
      expect(VIEWS.map((view) => `${view}.focus`)).toContain(command);
    }
  });

  it('are the same conditions, with their values', () => {
    const keys = found(/(?<!config\.)(plumbline\.\w+)/g);
    expect(keys.filter((key) => !VIEWS.includes(key))).toEqual(
      [
        ...[BLAME_DEFERRED_CONTEXT_KEY, CAN_SHOW_COMMITS_CONTEXT_KEY],
        SHOWS_COMMITS_CONTEXT_KEY,
        ...[HAS_COMMIT_KEY, PINNED_KEY, CAN_STRIP_CONTEXT_KEY],
        ...[CAN_RETURN_CONTEXT_KEY, CAN_OPEN_FILE_CONTEXT_KEY],
        ...[HAS_FILES_CONTEXT_KEY, WRITING_CONTEXT_KEY],
        ...ANSWERS.map(({ contextKey }) => contextKey),
      ].toSorted(),
    );
    const valuesOf = (key: string) =>
      found(new RegExp(`${key.replace('.', '\\.')} == ([\\w-]+)`, 'g'));
    expect(valuesOf(PINNED_KEY)).toEqual(Object.values(PIN_STATE).toSorted());
  });

  it('are the same buttons that one waits for, with a command for what became of a press', () => {
    const { commands, menus } = contributes;
    for (const { command: id, contextKey: key } of ANSWERS) {
      const isOne = ({ command }: { readonly command: string }) =>
        command === id || command.startsWith(`${id}.`);
      const own = [...menus['view/title'], ...menus['editor/title']].filter(
        isOne,
      );
      const [first] = own;
      const [when, where = ''] = first?.when.split(` && !${key}`) ?? [];
      // Each takes the place of the others.
      expect(own).toEqual([
        {
          ...{ command: id, group: first?.group },
          when: `${when} && !${key}${where}`,
        },
        ...['running', 'done'].map((state) => ({
          command: `${id}.${state}`,
          when: `${when} && ${key} == ${state}`,
          group: first?.group,
        })),
      ]);
      const looks = commands.filter(isOne);
      expect(new Set(looks.map(({ title }) => title)).size).toBe(1);
      expect(looks.slice(1)).toMatchObject([
        {
          // VS Code would turn the ground of the button with an icon of its own.
          icon: {
            light: 'assets/turning-light.svg',
            dark: 'assets/turning-dark.svg',
          },
        },
        { icon: '$(check)' },
      ]);
    }
  });

  it('are the same kinds of tabs', () => {
    expect(found(/resourceScheme == ([\w-]+)/g)).toEqual([
      'file',
      CUT_COMMIT_SCHEME,
      CUT_REVIEW_SCHEME,
    ]);
  });

  it('are the same kinds of documents with a blame, by which a command that acts on a line is offered', () => {
    expect(found(/resourceScheme =~ \/\^\(([\w|-]+)\)\$/g)).toEqual([
      HOVER_SELECTOR.map(({ scheme }) => scheme).join('|'),
    ]);
  });

  it('are the same places of the open files, by which a tab has a button only where there are others', () => {
    const page = (start: number, end: number) => ({ start, end, total: 9 });
    const names = [page(0, 3), page(3, 6), page(6, 9)].map(
      (one) => cutName('own', {}, one).path,
    );
    const shownFor = (way: string) =>
      contributes.menus['editor/title']
        .filter(({ command }) => command.endsWith(`.open${way}Files`))
        .map(({ when }) => {
          const [, wanted = ''] =
            /resourceExtname =~ \/(.+)\//.exec(when) ?? [];
          return names.map((name) => new RegExp(wanted).test(name));
        });
    const next = [true, true, false];
    expect(shownFor('Next')).toEqual([next, next]);
    expect(shownFor('Previous')).toEqual([
      ...[next.toReversed(), next.toReversed()],
    ]);
  });

  it('are the same settings, by which a button is there', () => {
    expect(found(/config\.(plumbline\.[\w.]+)/g)).toEqual([
      `${SETTINGS_SECTION}.${SETTING_KEY.messageProvider}`,
      `${SETTINGS_SECTION}.${SETTING_KEY.filesViewMode}`,
    ]);
    expect(found(/viewMode [!=]= (\w+)/g)).toEqual([FILES_VIEW_MODE.list]);
    expect(found(/provider [!=]= (\w+)/g)).toEqual([PROVIDER.off]);
    // The button is hidden for that one value only, not before somebody was chosen.
    expect(found(/provider ([!=]=)/g)).toEqual(['!=']);
  });

  it('are the same commands as in the list of the window check', () => {
    const names = contributes.commands.map(({ command }) => command);
    expect(names.toSorted()).toEqual(CONTRIBUTED_COMMANDS);
  });

  it('are the same comments of a review', () => {
    expect(found(/commentController == (\w+)/g)).toEqual([COMMENTS.controller]);
    expect(found(/\bcomment == (\w+)/g)).toEqual([COMMENTS.waiting]);
  });

  it('are the same rows of a history', () => {
    expect(found(/viewItem == (\w+)/g)).toEqual([ROW_CONTEXT.withPull]);
    const patterns = found(/viewItem =~ \/([^/]+)\//g);
    expect(patterns).toHaveLength(1);
    for (const context of Object.values(ROW_CONTEXT)) {
      expect(context).toMatch(new RegExp(patterns[0] ?? ''));
    }
  });
});
