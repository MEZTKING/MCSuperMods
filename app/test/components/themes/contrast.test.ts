import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_TOKEN_NAMES } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_LOOK } from '../../../src/renderer/src/themes/built-in';
import {
  CONTRAST_PAIRS,
  checkTheme,
  contrastRatio,
} from '../../../src/renderer/src/themes/contrast';

const SUNSET = {
  id: 'sample.looks.sunset',
  name: 'Sunset',
  light: {
    bg: '#fff4e8',
    panel: '#ffffff',
    border: '#e0c4a8',
    text: '#2a1a10',
    muted: '#6e5440',
    accent: '#b4441c',
    error: '#a01818',
    warning: '#7a5000',
  },
  dark: {
    bg: '#22140c',
    panel: '#2e1c12',
    border: '#5a3a26',
    text: '#f6e6d6',
    muted: '#c0a088',
    accent: '#ff9a5c',
    error: '#ff8a80',
    warning: '#f0c060',
  },
};

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });

  it('matches WCAG 2 for a known pair', () => {
    // #767676 on white is the classic 4.54 to 1.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});

describe('checkTheme (B848)', () => {
  it('accepts a readable theme and lower-cases its colours', () => {
    const check = checkTheme(
      { ...SUNSET, light: { ...SUNSET.light, bg: '#FFF4E8' } },
      'sample.looks',
      'Sample looks',
    );
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.theme.light.bg).toBe('#fff4e8');
    expect(check.theme.pluginName).toBe('Sample looks');
  });

  it('accepts the built-in look by the same rules', () => {
    const check = checkTheme(
      { id: 'msm.built-in', name: 'Built in', ...BUILT_IN_LOOK },
      'msm',
      'MCSuperMods',
    );
    expect(check.ok).toBe(true);
  });

  it('checks the pairs the brief names', () => {
    expect(CONTRAST_PAIRS).toEqual([
      { fore: 'text', back: 'bg', min: 4.5 },
      { fore: 'text', back: 'panel', min: 4.5 },
      { fore: 'accent', back: 'panel', min: 3 },
      { fore: 'error', back: 'panel', min: 3 },
    ]);
  });

  const cases: [string, Record<string, unknown>, string][] = [
    [
      'text on the background',
      { light: { ...SUNSET.light, text: '#c8c8c8', bg: '#ffffff' } },
      'In light colours, text on the background is too hard to read (1.6 to 1; it needs 4.5 to 1).',
    ],
    [
      'text on a panel',
      { dark: { ...SUNSET.dark, panel: '#c0a088' } },
      'In dark colours, text on a panel is too hard to read',
    ],
    [
      'the accent on a panel',
      { light: { ...SUNSET.light, accent: '#ffd0b0' } },
      'In light colours, the accent colour on a panel is too hard to read',
    ],
    [
      'errors on a panel',
      { dark: { ...SUNSET.dark, error: '#3a1a1a' } },
      'In dark colours, error text on a panel is too hard to read',
    ],
    [
      'a colour that is not #rrggbb',
      { light: { ...SUNSET.light, muted: 'red' } },
      'In light colours, quiet text is not a colour like #1d1d1b.',
    ],
    ['a missing side', { dark: undefined }, 'It has no dark colours.'],
    ['an id of another plugin', { id: 'other.theme' }, 'Its id must start with "sample.looks.".'],
    ['no name', { name: '  ' }, 'It has no name.'],
  ];
  for (const [what, change, reason] of cases) {
    it(`refuses ${what}, saying which`, () => {
      const check = checkTheme({ ...SUNSET, ...change }, 'sample.looks', 'Sample looks');
      expect(check.ok).toBe(false);
      if (check.ok) return;
      expect(check.refused.reason).toContain(reason);
      expect(check.refused.pluginName).toBe('Sample looks');
    });
  }

  it('refuses data that is not an object', () => {
    const check = checkTheme('sunset', 'sample.looks', 'Sample looks');
    expect(check.ok).toBe(false);
  });
});

describe('the built-in look', () => {
  const css = readFileSync(
    join(import.meta.dirname, '../../../src/renderer/src/styles.css'),
    'utf8',
  );

  it('agrees with styles.css in light and dark colours', () => {
    const body = css.slice(css.indexOf('@theme {'), css.indexOf('}', css.indexOf('@theme {')));
    const values = [
      ...body.matchAll(/--color-([a-z]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\);/g),
    ];
    const side = (index: 2 | 3) =>
      Object.fromEntries(
        values
          .filter((match) => (THEME_TOKEN_NAMES as readonly string[]).includes(match[1] ?? ''))
          .map((match) => [match[1], match[index]]),
      );
    expect(side(2)).toEqual({ ...BUILT_IN_LOOK.light });
    expect(side(3)).toEqual({ ...BUILT_IN_LOOK.dark });
  });
});
