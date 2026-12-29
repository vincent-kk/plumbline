// filid:contract AC-extension-settings
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CODE_LENS_FORM,
  FILE_BLAME_STYLE,
  FILES_VIEW_MODE,
  SETTING_KEY,
  SETTINGS_SECTION,
  TITLE_WIDTH,
  WATCHED_SETTINGS,
} from '../constants/settings';
import { readSettings } from '../lib/settings/readSettings';

const source = (values: Record<string, unknown>) => ({
  get: (section: string) => values[section],
});

describe('readSettings', () => {
  it('returns display settings and result settings as separate objects', () => {
    const settings = readSettings(source({ 'git.maxProcesses': 3 }));
    expect(settings.display).toEqual({
      gitMaxProcesses: 3,
      cacheMaxSizeMb: 512,
      cacheMaxIdleDays: 90,
      codeLensEnabled: true,
      codeLensForm: 'recentChangeAndAuthors',
      fileBlameStyle: 'bands',
      fileBlameTitleWidth: TITLE_WIDTH.usual,
      filesViewMode: 'tree',
      hoverShowAuthorPicture: true,
      pullRequestLookUpAutomatically: true,
    });
    expect(settings.results).toEqual({
      blameDetectMovedLines: true,
      blameUseIgnoreRevsFile: true,
    });
  });

  it.each([[undefined], [null], [0], [9], [2.5], ['4'], [Number.NaN]])(
    'reads an invalid plumbline.git.maxProcesses %j as unset',
    (value) => {
      expect(
        readSettings(source({ 'git.maxProcesses': value })).display
          .gitMaxProcesses,
      ).toBeUndefined();
    },
  );

  it.each([[1], [8]])('accepts the bound %i', (value) => {
    expect(
      readSettings(source({ 'git.maxProcesses': value })).display
        .gitMaxProcesses,
    ).toBe(value);
  });

  it('reads the cache limits, and an invalid one as its default', () => {
    const read = (values: Record<string, unknown>) =>
      readSettings(source(values)).display;
    expect(
      read({ 'cache.maxSizeMb': 32, 'cache.maxIdleDays': 1 }),
    ).toMatchObject({ cacheMaxSizeMb: 32, cacheMaxIdleDays: 1 });
    expect(read({ 'cache.maxSizeMb': 4096 }).cacheMaxSizeMb).toBe(4096);
    for (const value of [31, 4097, 2.5, '512', null]) {
      expect(
        read({ 'cache.maxSizeMb': value }).cacheMaxSizeMb,
        String(value),
      ).toBe(512);
    }
    for (const value of [0, 1.5, '90', -3]) {
      expect(
        read({ 'cache.maxIdleDays': value }).cacheMaxIdleDays,
        String(value),
      ).toBe(90);
    }
  });

  it.each([
    ...[20, 47, 80].map((one) => [one, one]),
    ...[
      [19, 20],
      [-5, 20],
      [0, 20],
      [81, 80],
      [1e9, 80],
      [40.4, 40],
    ],
    ...[undefined, null, '40', true, Number.NaN].map((one) => [
      one,
      TITLE_WIDTH.usual,
    ]),
  ])('reads %j as titles of %i letters beside the code', (value, letters) => {
    const { display } = readSettings(source({ 'fileBlame.titleWidth': value }));
    expect(display.fileBlameTitleWidth).toBe(letters);
  });

  it('reads the blame settings, and a value that is not a boolean as on', () => {
    const read = (values: Record<string, unknown>) =>
      readSettings(source(values)).results;
    expect(
      read({
        'blame.detectMovedLines': false,
        'blame.useIgnoreRevsFile': false,
      }),
    ).toEqual({
      blameDetectMovedLines: false,
      blameUseIgnoreRevsFile: false,
    });
    expect(
      read({ 'blame.detectMovedLines': 'false', 'blame.useIgnoreRevsFile': 0 }),
    ).toEqual({
      blameDetectMovedLines: true,
      blameUseIgnoreRevsFile: true,
    });
  });

  it('reads the code lens, whole-file blame and hover settings, and an invalid one as its default', () => {
    expect(
      readSettings(source({ 'fileBlame.style': 'bandsAndCommits' })).display
        .fileBlameStyle,
    ).toBe('bandsAndCommits');
    // A word that is no value any more can still stand in the settings of a user.
    expect(
      readSettings(source({ 'fileBlame.style': 'bandsAndLines' })).display
        .fileBlameStyle,
    ).toBe('bands');
    for (const [value, mode] of [
      ['list', 'list'],
      ['List', 'tree'],
    ]) {
      const { display } = readSettings(source({ 'files.viewMode': value }));
      expect(display.filesViewMode).toBe(mode);
    }
    for (const [value, isShown] of [
      [false, false],
      ['no', true],
    ] as const) {
      const { display } = readSettings(
        source({
          'hover.showAuthorPicture': value,
          'pullRequest.lookUpAutomatically': value,
        }),
      );
      expect(display).toMatchObject({
        hoverShowAuthorPicture: isShown,
        pullRequestLookUpAutomatically: isShown,
      });
    }
    expect(readSettings(source({})).display).toMatchObject({
      codeLensEnabled: true,
      codeLensForm: 'recentChangeAndAuthors',
    });
    expect(
      readSettings(
        source({ 'codeLens.enabled': false, 'codeLens.form': 'recentChange' }),
      ).display,
    ).toMatchObject({ codeLensEnabled: false, codeLensForm: 'recentChange' });
    expect(
      readSettings(
        source({ 'codeLens.enabled': 'no', 'codeLens.form': 'other' }),
      ).display,
    ).toMatchObject({
      codeLensEnabled: true,
      codeLensForm: 'recentChangeAndAuthors',
    });
  });
});

/** What the manifest says of a setting. */
interface Contributed {
  readonly default?: unknown;
  readonly enum?: string[];
  readonly maximum?: number;
  readonly minimum?: number;
  readonly type?: string;
}

describe('the setting constants', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
  ) as {
    contributes: {
      configuration: { properties: Record<string, Contributed> }[];
    };
  };
  const contributed = Object.assign(
    {},
    ...manifest.contributes.configuration.map((group) => group.properties),
  ) as Record<string, Contributed>;

  it('name every setting the manifest contributes, and each watched group has one', () => {
    const names = Object.values(SETTING_KEY).map(
      (key) => `${SETTINGS_SECTION}.${key}`,
    );
    expect(names.sort()).toEqual(Object.keys(contributed).sort());
    expect(WATCHED_SETTINGS).toEqual({
      blame: 'plumbline.blame',
      codeLens: 'plumbline.codeLens',
      fileBlame: 'plumbline.fileBlame',
      files: 'plumbline.files',
      github: 'plumbline.github',
      hover: 'plumbline.hover',
      pullRequest: 'plumbline.pullRequest',
    });
    for (const group of Object.values(WATCHED_SETTINGS)) {
      expect(names.some((name) => name.startsWith(`${group}.`))).toBe(true);
    }
  });

  it('have the bounds and the default of the manifest', () => {
    const { least, most, usual } = TITLE_WIDTH;
    expect(contributed['plumbline.fileBlame.titleWidth']).toMatchObject({
      ...{ type: 'integer', default: usual, minimum: least, maximum: most },
    });
  });

  it('list the choices the manifest offers', () => {
    expect(contributed['plumbline.codeLens.form']?.enum).toEqual(
      Object.values(CODE_LENS_FORM),
    );
    expect(contributed['plumbline.fileBlame.style']?.enum).toEqual(
      Object.values(FILE_BLAME_STYLE),
    );
    expect(contributed['plumbline.files.viewMode']?.enum).toEqual(
      Object.values(FILES_VIEW_MODE),
    );
  });
});
