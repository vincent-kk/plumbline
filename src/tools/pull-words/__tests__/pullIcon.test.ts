// filid:contract AC-pull-words-icon
import { expect, it } from 'vitest';
import { PULL_TEXT } from '../constants/pullText';
import { pullIcon } from '../lib/pullIcon';

it('is that of the state with its color, and without one that of the grade', () => {
  const { icon } = PULL_TEXT.grades.unconfirmed;
  expect(pullIcon({ state: 'closed' }, icon)).toMatchObject({
    icon: 'git-pull-request-closed',
    color: 'plumbline.pullRequest.closedForeground',
  });
  expect(pullIcon({}, icon)).toEqual({ icon: 'git-merge' });
});
