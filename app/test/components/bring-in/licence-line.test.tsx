// @vitest-environment happy-dom
/**
 * The licence line (B1245; ADR 0151 D13): every family has a placeholder sentence until B1253's
 * words, closed licences name the author, names in words, and Read the licence only for an
 * `https:` link.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LICENCE_FAMILIES,
  LICENCE_PLACEHOLDER_WORDS,
  LicenceLine,
  licenceWords,
} from '../../../src/renderer/src/components/bring-in/LicenceLine';

afterEach(cleanup);

describe('the licence line', () => {
  it('has a placeholder sentence for every family', () => {
    for (const family of LICENCE_FAMILIES) {
      expect(LICENCE_PLACEHOLDER_WORDS[family]('Ann').trim(), family).not.toBe('');
    }
    expect(Object.keys(LICENCE_PLACEHOLDER_WORDS).sort()).toEqual([...LICENCE_FAMILIES].sort());
  });

  it('names the author where the licence asks to be asked', () => {
    for (const family of ['all-rights-reserved', 'none', 'no-derivatives', 'credit'] as const) {
      expect(LICENCE_PLACEHOLDER_WORDS[family]('Ann Example'), family).toContain('Ann Example');
    }
  });

  it('says all rights reserved as ADR 0151 D13 words it', () => {
    expect(licenceWords('LicenseRef-All-Rights-Reserved', { author: 'Ann' })).toEqual({
      family: 'all-rights-reserved',
      name: 'All rights reserved',
      sentence:
        'You may change it for your own game. Ask Ann before you share what you made from it.',
    });
  });

  it('treats no licence as all rights reserved, naming no one when no author is given', () => {
    const words = licenceWords('');
    expect(words.family).toBe('none');
    expect(words.name).toBe('No licence found');
    expect(words.sentence).toContain('Ask its author');
  });

  it('names open licences in words', () => {
    expect(licenceWords('Apache-2.0').name).toBe('Apache 2.0');
    expect(licenceWords('GPL-3.0-or-later').name).toBe('GPL 3.0 or later');
    expect(licenceWords('LGPL-2.1-only').name).toBe('LGPL 2.1');
    expect(licenceWords('CC-BY-4.0', { name: 'Creative Commons Attribution 4.0' }).name).toBe(
      'Creative Commons Attribution 4.0',
    );
  });

  it('links the author’s own terms only over https', () => {
    const { rerender } = render(
      <LicenceLine licenceId="LicenseRef-Custom" licenceUrl="https://example.com/licence" />,
    );
    expect(screen.getByTestId('licence-line').dataset.family).toBe('own-terms');
    expect(screen.getByRole('link', { name: 'Read the licence' }).getAttribute('href')).toBe(
      'https://example.com/licence',
    );
    rerender(<LicenceLine licenceId="LicenseRef-Custom" licenceUrl="javascript:alert(1)" />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
