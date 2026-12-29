// filid:contract AC-commit-details-gates
import { describe, expect, it } from 'vitest';
import { HOSTILE_TEXTS } from '@plumbline/tools/src/__tests__/helpers/hostileTexts';
import { detailsModel } from '../lib/model/detailsModel';
import { detailsPage } from '../lib/page/detailsPage';
import { factsOf, NOW } from './helpers/facts';

const HOSTILE = [
  ...HOSTILE_TEXTS,
  '</p><script>alert(1)</script>',
  '" onload="x" style="y',
  "' onclick='x",
];

describe('what others wrote', () => {
  it('makes no element and no attribute wherever it stands', () => {
    for (const text of HOSTILE) {
      const url = `https://github.com/o/r/pull/1?${text}`;
      const pulls = [
        {
          ...{ number: 1, url, title: text, state: 'open' as const },
        },
      ];
      const info = { ...factsOf().info, authorName: text, summary: text };
      const drawn = detailsPage(
        detailsModel(
          factsOf({
            info,
            message: `${text}\n\n${text}`,
            trace: {
              circumstance: 'auth-required',
              host: text,
              isStored: false,
              pulls,
            },
          }),
          NOW,
        ),
      );
      const tags = [...drawn.matchAll(/<\/?([\w-]+)((?:\s[^<>]*)?)>/g)];
      // Every tag is one of ours, whole, and nothing else has its signs.
      expect(drawn.replace(/<\/?[\w-]+(?:\s[^<>]*)?>/g, ''), text).not.toMatch(
        /[<>]/,
      );
      for (const [, tag, attributes = ''] of tags) {
        expect(tag).toMatch(/^(a|button|div|em|img|li|p|span|strong|ul)$/);
        const names = attributes
          .replace(/"[^"]*"/g, '')
          .split(/[\s=/]+/)
          .filter(Boolean);
        for (const name of names) {
          expect(name).toMatch(
            /^(alt|aria-[a-z]+|class|data-[a-z]+|height|hidden|href|role|src|title|width)$/,
          );
        }
      }
      expect(drawn).not.toMatch(/src="(?!data:image)/);
    }
  });
});
