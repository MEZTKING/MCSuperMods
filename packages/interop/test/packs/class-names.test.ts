import { describe, expect, it } from 'vitest';
import { readClassNames } from '../../src/index';
import { madeUpClassFile, madeUpFabricMod } from '../helpers/made-up-packs';

describe('readClassNames', () => {
  it('reads a class’s own name and steps over its code', () => {
    expect(readClassNames(madeUpClassFile({ name: 'msm/made_up/MadeUpMod' }))).toEqual({
      name: 'msm.made_up.MadeUpMod',
      mixinTargets: [],
    });
  });

  it('reads the two classes a @Mixin names, past another annotation with one nested', () => {
    const bytes = madeUpFabricMod()['msm/made_up/mixin/SoftStoneMixin.class'];
    expect(readClassNames(bytes as Uint8Array)).toEqual({
      name: 'msm.made_up.mixin.SoftStoneMixin',
      mixinTargets: ['msm.made_up.target.Stone', 'msm.made_up.target.Stone$Inner'],
    });
  });

  it('reads targets written as strings, from the visible annotations too', () => {
    const bytes = madeUpClassFile({
      name: 'msm/made_up/mixin/HiddenMixin',
      mixinTargets: ['msm.made_up.target.Hidden', 'msm/made_up/target/Other'],
      visible: true,
    });
    expect(readClassNames(bytes)?.mixinTargets).toEqual([
      'msm.made_up.target.Hidden',
      'msm.made_up.target.Other',
    ]);
  });

  it('answers null for bytes that are not a class file or are cut short', () => {
    const whole = madeUpClassFile({ name: 'msm/made_up/A', mixinValue: ['msm/made_up/B'] });
    expect(readClassNames(new TextEncoder().encode('MSM made-up, not a class'))).toBeNull();
    expect(readClassNames(new Uint8Array(0))).toBeNull();
    for (let cut = 0; cut < whole.byteLength; cut += 7) {
      expect(readClassNames(whole.subarray(0, cut))).toBeNull();
    }
    const badTag = whole.slice();
    badTag[10] = 99; // The first constant's tag.
    expect(readClassNames(badTag)).toBeNull();
  });
});
