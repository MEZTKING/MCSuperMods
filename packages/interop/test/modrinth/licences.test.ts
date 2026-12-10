import { describe, expect, it } from 'vitest';
import { type LicenceFamily, licenceFamily } from '../../src/index';

describe('licenceFamily', () => {
  it('names the family of each single licence Modrinth gives', () => {
    const cases: [string, LicenceFamily][] = [
      ['MIT', 'open'],
      ['Apache-2.0', 'open'],
      ['BSD-3-Clause', 'open'],
      ['Zlib', 'open'],
      ['CC0-1.0', 'public-domain'],
      ['Unlicense', 'public-domain'],
      ['CC-BY-4.0', 'credit'],
      ['CC-BY-SA-4.0', 'open-same-licence'],
      ['GPL-3.0-only', 'open-same-licence'],
      ['LGPL-2.1-or-later', 'open-same-licence'],
      ['GPL-2.0+', 'open-same-licence'],
      ['MPL-2.0', 'open-same-licence'],
      ['AGPL-3.0-only', 'open-same-licence'],
      ['CC-BY-NC-4.0', 'non-commercial'],
      ['CC-BY-NC-SA-4.0', 'non-commercial'],
      ['CC-BY-ND-4.0', 'no-derivatives'],
      ['CC-BY-NC-ND-4.0', 'no-derivatives'],
      ['LicenseRef-All-Rights-Reserved', 'all-rights-reserved'],
      ['ARR', 'all-rights-reserved'],
      ['LicenseRef-Custom', 'own-terms'],
      ['LicenseRef-Made-Up-Terms', 'own-terms'],
      ['A-Licence-Nobody-Knows', 'own-terms'],
      ['LicenseRef-Unknown', 'none'],
      ['', 'none'],
      ['   ', 'none'],
    ];
    expect(cases.map(([id]) => [id, licenceFamily(id)])).toEqual(cases);
  });

  it('reads no id at all as none', () => {
    expect(licenceFamily(null)).toBe('none');
    expect(licenceFamily(undefined)).toBe('none');
  });

  it('takes the freer side of OR and the stricter side of AND, with brackets and exceptions', () => {
    expect(licenceFamily('MIT OR Apache-2.0')).toBe('open');
    expect(licenceFamily('GPL-3.0-only OR MIT')).toBe('open');
    expect(licenceFamily('MIT AND CC-BY-NC-4.0')).toBe('non-commercial');
    expect(licenceFamily('(MIT OR CC0-1.0) AND CC-BY-SA-4.0')).toBe('open-same-licence');
    expect(licenceFamily('GPL-2.0-or-later WITH Classpath-exception-2.0')).toBe(
      'open-same-licence',
    );
    expect(licenceFamily('mit or apache-2.0')).toBe('open');
    expect(licenceFamily('LicenseRef-Custom AND LicenseRef-Made-Up')).toBe('own-terms');
    expect(licenceFamily('MIT AND LicenseRef-Custom')).toBe('own-terms');
    expect(licenceFamily('LicenseRef-Custom OR MIT')).toBe('open');
  });

  it('reads a broken expression as the author’s own terms', () => {
    expect(licenceFamily('MIT OR')).toBe('own-terms');
    expect(licenceFamily('(MIT')).toBe('own-terms');
    expect(licenceFamily('MIT Apache-2.0')).toBe('own-terms');
    expect(licenceFamily('AND MIT')).toBe('own-terms');
    expect(licenceFamily('MIT WITH')).toBe('own-terms');
  });
});
