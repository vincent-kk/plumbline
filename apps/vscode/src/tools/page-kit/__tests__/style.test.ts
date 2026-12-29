// filid:contract AC-page-kit-style
import { expect, it } from 'vitest';
import { PAGE_STYLE } from '#vscode/features/commit-details/piece';
import { piece } from '@plumbline/core/tools/safe-text';
import { COUNTS_STYLE } from '../constants/countsStyle';
import { TURNING_STYLE } from '../constants/turningStyle';
import { colorRules } from '../lib/colorRules';

it('gives each kind the color of the theme that it names', () => {
  const kinds = { open: { color: 'plumbline.pullRequest.openForeground' } };
  expect(colorRules(kinds).join('')).toBe(
    '.open { color: var(--vscode-plumbline-pullRequest\\.openForeground); }\n',
  );
  expect(colorRules(kinds, (kind) => piece`.row ${kind} b`).join('')).toMatch(
    /^\.row \.open b \{ color: var\(/,
  );
});

it('stops what turns for the system and for the setting of the editor', () => {
  expect(TURNING_STYLE).toMatch(
    /prefers-reduced-motion: reduce\) \{ \.codicon-loading, \.turns \{ animation: none; \} \}/,
  );
  expect(TURNING_STYLE).toContain(
    'body.vscode-reduce-motion :is(.codicon-loading, .turns) { animation: none; }',
  );
});

it('names no class that the piece of Commit Details has, which stands in the graph beside it', () => {
  const classesOf = (style: string) =>
    new Set(
      [...style.matchAll(/\.([a-z][\w-]*)(?=[^{}]*\{)/g)].map(([, one]) => one),
    );
  const commitDetails = classesOf(PAGE_STYLE);
  expect(commitDetails.size).toBeGreaterThan(5);
  const shared = [...classesOf(`${COUNTS_STYLE}${TURNING_STYLE}`)];
  expect(shared).toContain('line-counts');
  expect(shared.filter((one) => commitDetails.has(one))).toEqual([]);
});
