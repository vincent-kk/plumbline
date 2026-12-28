import { MINIMUM_GIT } from './minimumGit';

/** What is told where there is no git that can be used, wherever something needs it. */
export const GIT_UNUSABLE = {
  missing: {
    text: 'Git not found',
    tooltip: 'Plumbline needs git on the search path.',
  },
  old: {
    text: `Git ${MINIMUM_GIT} or later required`,
    tooltip:
      'The installed git is older than the version Plumbline is tested with.',
  },
} as const;
