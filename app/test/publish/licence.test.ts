import { describe, expect, it } from 'vitest';
import {
  ALL_RIGHTS_RESERVED,
  LICENCE_CHOICES,
  licenceWords,
  modrinthLicence,
  OTHER_LICENCE,
} from '../../src/renderer/src/publish/licence';

describe('the licence on Modrinth (ADR 0152 D6)', () => {
  it('lists the picker’s licences in words, ending with All rights reserved and Something else', () => {
    expect(LICENCE_CHOICES.map((choice) => licenceWords(choice.id))).toEqual([
      'MIT',
      'Apache 2.0',
      'LGPL 3.0',
      'GPL 3.0',
      'MPL 2.0',
      'CC0',
      'CC BY 4.0',
      'CC BY-SA 4.0',
      'All rights reserved',
      OTHER_LICENCE,
    ]);
    expect(licenceWords('BSD-3-Clause')).toBe('BSD-3-Clause');
  });

  it('sends a common licence by its SPDX id and no link', () => {
    expect(modrinthLicence('mit')).toEqual({
      ok: true,
      fields: { licenceId: 'MIT', licenceUrl: null },
    });
    expect(modrinthLicence(ALL_RIGHTS_RESERVED)).toEqual({
      ok: true,
      fields: { licenceId: ALL_RIGHTS_RESERVED, licenceUrl: null },
    });
  });

  it('takes Something else as an SPDX id and a link', () => {
    expect(modrinthLicence('BSD-3-Clause', 'https://example.org/licence')).toEqual({
      ok: true,
      fields: { licenceId: 'BSD-3-Clause', licenceUrl: 'https://example.org/licence' },
    });
    expect(modrinthLicence('LicenseRef-My-Own')).toEqual({
      ok: false,
      problem: 'Give a link to your own licence’s words.',
    });
  });

  it('says what is missing', () => {
    expect(modrinthLicence(null)).toEqual({
      ok: false,
      problem: 'Choose a licence: it tells players what they may do with your mod.',
    });
    expect(modrinthLicence(OTHER_LICENCE)).toMatchObject({ ok: false });
    expect(modrinthLicence('MIT; drop table')).toMatchObject({ ok: false });
    expect(modrinthLicence('MIT', 'ftp://example.org')).toEqual({
      ok: false,
      problem: 'The link to your licence is not a web address.',
    });
  });
});
