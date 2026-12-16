import { describe, expect, it } from 'vitest';
import { LOADERS_SETTING as FROM_INDEX, ProblemCodes } from '../src/index';
import {
  LOADERS_SETTING,
  loadersSetting,
  projectLoaders,
  readProjectLoaders,
} from '../src/project/loaders';

describe('projectLoaders (ADR 0159 D6)', () => {
  it('names the setting msm.loaders, in the index and the subpath alike', () => {
    expect(LOADERS_SETTING).toBe('msm.loaders');
    expect(FROM_INDEX).toBe(LOADERS_SETTING);
  });

  it('is Fabric when the setting is absent, with no problem', () => {
    expect(readProjectLoaders({})).toEqual({ loaders: ['fabric'], problems: [] });
  });

  it('reads Fabric alone', () => {
    expect(projectLoaders({ [LOADERS_SETTING]: ['fabric'] })).toEqual(['fabric']);
  });

  it('reads NeoForge alone', () => {
    expect(projectLoaders({ [LOADERS_SETTING]: ['neoforge'] })).toEqual(['neoforge']);
  });

  it('reads both and keeps their order, the first being where Play runs', () => {
    expect(projectLoaders({ [LOADERS_SETTING]: ['neoforge', 'fabric'] })).toEqual([
      'neoforge',
      'fabric',
    ]);
    expect(projectLoaders({ [LOADERS_SETTING]: ['fabric', 'neoforge', 'fabric'] })).toEqual([
      'fabric',
      'neoforge',
    ]);
  });

  it('drops an unknown name with a warning', () => {
    const read = readProjectLoaders({ [LOADERS_SETTING]: ['quilt', 'neoforge'] });
    expect(read.loaders).toEqual(['neoforge']);
    expect(read.problems).toHaveLength(1);
    expect(read.problems[0]).toMatchObject({
      severity: 'warning',
      code: ProblemCodes.projectUnknownLoader,
      file: 'msm.project.json',
    });
    expect(read.problems[0]?.message).toContain('"quilt"');
  });

  it('is Fabric when nothing known is left or the value is not a list', () => {
    expect(readProjectLoaders({ [LOADERS_SETTING]: ['forge'] }).loaders).toEqual(['fabric']);
    const read = readProjectLoaders({ [LOADERS_SETTING]: 'neoforge' });
    expect(read.loaders).toEqual(['fabric']);
    expect(read.problems.map((problem) => problem.code)).toEqual([
      ProblemCodes.projectUnknownLoader,
    ]);
  });
});

describe('loadersSetting', () => {
  it('writes nothing when a project without the setting stays on Fabric', () => {
    expect(loadersSetting(['fabric'], {})).toBeUndefined();
  });

  it('writes NeoForge or both in the offered order', () => {
    expect(loadersSetting(['neoforge'], {})).toEqual(['neoforge']);
    expect(loadersSetting(['neoforge', 'fabric'], {})).toEqual(['fabric', 'neoforge']);
  });

  it('writes Fabric back once the project has the setting', () => {
    expect(loadersSetting(['fabric'], { [LOADERS_SETTING]: ['neoforge'] })).toEqual(['fabric']);
  });

  it('keeps the order of a project that already names the same loaders', () => {
    expect(
      loadersSetting(['fabric', 'neoforge'], { [LOADERS_SETTING]: ['neoforge', 'fabric'] }),
    ).toEqual(['neoforge', 'fabric']);
  });
});
