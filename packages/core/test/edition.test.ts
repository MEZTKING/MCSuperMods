import { describe, expect, it } from 'vitest';
import { EDITION_SETTING as FROM_INDEX, ProblemCodes, stableStringify } from '../src/index';
import { projectDocument } from '../src/io/save';
import {
  EDITION_SETTING,
  editionHasBedrock,
  editionSetting,
  projectEdition,
  readProjectEdition,
} from '../src/project/edition';

describe('projectEdition (ADR 0160 D1)', () => {
  it('names the setting msm.edition, in the index and the subpath alike', () => {
    expect(EDITION_SETTING).toBe('msm.edition');
    expect(FROM_INDEX).toBe(EDITION_SETTING);
  });

  it('is Java when the setting is absent, with no problem', () => {
    expect(readProjectEdition({})).toEqual({ edition: 'java', problems: [] });
  });

  it('reads each edition', () => {
    expect(projectEdition({ [EDITION_SETTING]: 'java' })).toBe('java');
    expect(projectEdition({ [EDITION_SETTING]: 'bedrock' })).toBe('bedrock');
    expect(projectEdition({ [EDITION_SETTING]: 'both' })).toBe('both');
  });

  it('reads an unknown value as Java with the warning project.edition-unknown', () => {
    for (const value of ['pocket', 'Bedrock', 3, ['bedrock'], null]) {
      const read = readProjectEdition({ [EDITION_SETTING]: value });
      expect(read.edition).toBe('java');
      expect(read.problems).toHaveLength(1);
      expect(read.problems[0]).toMatchObject({
        severity: 'warning',
        code: ProblemCodes.projectEditionUnknown,
        file: 'msm.project.json',
      });
    }
    expect(ProblemCodes.projectEditionUnknown).toBe('project.edition-unknown');
  });

  it('says which editions are made for Bedrock', () => {
    expect(editionHasBedrock('java')).toBe(false);
    expect(editionHasBedrock('bedrock')).toBe(true);
    expect(editionHasBedrock('both')).toBe(true);
  });
});

describe('editionSetting', () => {
  it('writes nothing when a mod without the setting stays on Java', () => {
    expect(editionSetting('java', {})).toBeUndefined();
  });

  it('writes Bedrock or Both on a mod without the setting', () => {
    expect(editionSetting('bedrock', {})).toBe('bedrock');
    expect(editionSetting('both', {})).toBe('both');
  });

  it('writes nothing when the setting already holds the choice, and Java back once it is set', () => {
    expect(editionSetting('both', { [EDITION_SETTING]: 'both' })).toBeUndefined();
    expect(editionSetting('java', { [EDITION_SETTING]: 'bedrock' })).toBe('java');
  });

  it('is written among the settings with keys sorted', () => {
    const text = stableStringify(
      projectDocument({
        formatVersion: 1,
        name: 'Ruby',
        namespaces: [],
        plugins: [],
        settings: { 'msm.loaders': ['fabric'], [EDITION_SETTING]: 'bedrock', 'msm.addOn': true },
        targets: ['mc-99.0'],
      } as never),
    );
    const settings = text.slice(text.indexOf('"settings"'));
    expect(settings.indexOf('"msm.addOn"')).toBeLessThan(settings.indexOf('"msm.edition"'));
    expect(settings.indexOf('"msm.edition"')).toBeLessThan(settings.indexOf('"msm.loaders"'));
    expect(text).toContain('"msm.edition": "bedrock"');
  });
});
