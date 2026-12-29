// filid:contract AC-palette-shades
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../constants/palette';
import { distanceOf } from './helpers/distanceOf';

describe('the colors of the product', () => {
  it('are measured as the eye sees them', () => {
    expect(distanceOf('#000000', '#ffffff')).toBeCloseTo(100, 3);
    expect(distanceOf('#808080', '#808080')).toBe(0);
  });

  it.each(Object.entries(PALETTE))(
    'have shades in a theme of the kind %s that can be told apart, and one color that is none of them',
    (_kind, { apart, shades }) => {
      const steps = shades
        .slice(1)
        .map((shade, at) => distanceOf(shades[at]!, shade));
      expect(Math.min(...steps)).toBeGreaterThan(6);
      expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.35);
      const far = shades.map((shade) => distanceOf(shade, apart));
      expect(Math.min(...far)).toBeGreaterThan(18);
    },
  );
});
