import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_TOKEN_NAMES } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_LOOK } from '../../../src/renderer/src/themes/built-in';
import {
  CONTRAST_PAIRS,
  checkTheme,
  contrastRatio,
  DERIVED_MIXES,
  mixOklab,
  tokenColour,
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

  it('checks the pairs the brief names, and the five of ADR 0143 D4 (B1052)', () => {
    expect(CONTRAST_PAIRS).toEqual([
      { fore: 'text', back: 'bg', min: 4.5 },
      { fore: 'text', back: 'panel', min: 4.5 },
      { fore: 'accent', back: 'panel', min: 3 },
      { fore: 'error', back: 'panel', min: 3 },
      { fore: 'muted', back: 'bg', min: 4.5 },
      { fore: 'muted', back: 'panel', min: 4.5 },
      { fore: 'on-accent', back: 'accent', min: 4.5 },
      { fore: 'border-strong', back: 'panel', min: 3 },
      { fore: 'muted', back: 'note', min: 4.5 },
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
      'quiet text on the background',
      { light: { ...SUNSET.light, muted: '#b09a88' } },
      'In light colours, quiet text on the background is too hard to read',
    ],
    [
      'quiet text on a panel',
      { dark: { ...SUNSET.dark, panel: '#6e5440', text: '#ffffff', accent: '#ffd0a0' } },
      'In dark colours, quiet text on a panel is too hard to read',
    ],
    [
      'the text of an accent button on the accent',
      { dark: { ...SUNSET.dark, accent: '#707070' } },
      'In dark colours, the text of an accent button on the accent colour is too hard to read',
    ],
    [
      "a control's edge on a panel",
      { light: { ...SUNSET.light, text: '#6a4a30', muted: '#7a5e48', border: '#f8f0e8' } },
      "In light colours, a control's edge on a panel is too hard to read",
    ],
    [
      'quiet text on a note',
      { light: { ...SUNSET.light, muted: '#6c6c6c', accent: '#000000' } },
      'In light colours, quiet text on a note is too hard to read',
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

describe('the derived tokens (ADR 0143 D4, B1052)', () => {
  // What Electron's Chromium paints for `color-mix(in oklab, ...)` of the built-in look, read
  // back from a canvas (an Electron window under xvfb, B1052): the unit tests have no browser, so
  // the values are pinned here.
  const BROWSER = {
    light: { 'border-strong': '#848481', 'surface-raised': '#f0f0ef', note: '#eaeee9' },
    dark: { 'border-strong': '#7a7b76', 'surface-raised': '#2e2f2c', note: '#212421' },
  } as const;
  const channels = (hex: string) =>
    [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));

  for (const side of ['light', 'dark'] as const) {
    for (const [token, painted] of Object.entries(BROWSER[side])) {
      it(`mixes ${token} in ${side} colours as the browser does, within 1 of 255 a channel`, () => {
        const ours = channels(
          tokenColour(BUILT_IN_LOOK[side], token as keyof typeof DERIVED_MIXES),
        );
        const theirs = channels(painted);
        ours.forEach((value, index) => {
          expect(Math.abs(value - (theirs[index] ?? 0))).toBeLessThanOrEqual(1);
        });
      });
    }

    it(`passes all nine pairs in ${side} colours`, () => {
      for (const pair of CONTRAST_PAIRS) {
        const ratio = contrastRatio(
          tokenColour(BUILT_IN_LOOK[side], pair.fore),
          tokenColour(BUILT_IN_LOOK[side], pair.back),
        );
        expect(ratio, `${pair.fore} on ${pair.back}`).toBeGreaterThanOrEqual(pair.min);
      }
    });
  }

  it('mixes the ends and the middle', () => {
    expect(mixOklab('#000000', '#ffffff', 1)).toBe('#000000');
    expect(mixOklab('#000000', '#ffffff', 0)).toBe('#ffffff');
    expect(mixOklab('#2f6f4e', '#2f6f4e', 0.5)).toBe('#2f6f4e');
  });

  it('agrees with the mixes styles.css writes', () => {
    const css = readFileSync(
      join(import.meta.dirname, '../../../src/renderer/src/styles.css'),
      'utf8',
    );
    for (const [token, mix] of Object.entries(DERIVED_MIXES)) {
      // The last definition: the first only names the token for Tailwind (`@theme inline`).
      const line =
        [...css.matchAll(new RegExp(`--color-${token}:\\s*([^;]+);`, 'g'))].at(-1)?.[1] ?? '';
      if (mix.share >= 1) {
        expect(line, token).toBe(`var(--color-${mix.from})`);
      } else {
        expect(line, token).toBe(
          `COLOR-MIX(in oklab, var(--color-${mix.from}) ${Math.round(mix.share * 100)}%, var(--color-${mix.into}))`,
        );
      }
    }
    expect(css).toContain('--color-scrim: COLOR-MIX(in oklab, var(--color-bg) 85%, transparent);');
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
