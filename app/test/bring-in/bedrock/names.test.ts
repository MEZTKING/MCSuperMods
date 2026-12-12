/** Bedrock's names read back into Java's (ADR 0151 R4, ADR 0155 D16): the facts in reverse. */
import { describe, expect, it } from 'vitest';
import {
  javaKeyOf,
  javaLocaleOf,
  javaSoundEventOf,
  madeByMsm,
  readingOf,
  splitMsmName,
} from '../../../src/renderer/src/bring-in/bedrock/names';
import { addonFacts } from './facts';

describe('Bedrock names to Java names (ADR 0151 R4)', () => {
  it('pairs every Bedrock language code with the Java locale the export pairs it with', async () => {
    const facts = await addonFacts();
    for (const [locale, code] of Object.entries(facts.languages.fromJava)) {
      expect(javaLocaleOf(code, facts)).toBe(locale);
    }
    expect(javaLocaleOf('xx_XX', facts)).toBeNull();
  });

  it('reads each thing form back into Java’s key form, the inverse of the export’s', async () => {
    const facts = await addonFacts();
    const keys = facts.languages.keys;
    const java = readingOf(facts).javaKeys;
    const of = (form: string, id: string): string => form.replace('<identifier>', id);
    const javaOf = (form: string, ns: string, path: string): string =>
      form.replace('<namespace>', ns).replace('<path>', path);
    expect(javaKeyOf(of(keys.block, 'msm:soft_stone'), facts)).toEqual({
      key: javaOf(java.block, 'msm', 'soft_stone'),
    });
    expect(javaKeyOf(of(keys.item, 'msm:lump'), facts)).toEqual({
      key: javaOf(java.item, 'msm', 'lump'),
    });
    expect(javaKeyOf(of(keys.entity, 'msm:critter'), facts)).toEqual({
      key: javaOf(java.entity, 'msm', 'critter'),
    });
    expect(javaKeyOf(of(keys.spawnEgg, 'msm:critter'), facts)).toEqual({
      key: javaOf(java.spawnEgg, 'msm', 'critter'),
    });
    expect(javaKeyOf(keys.packName, facts)).toEqual({ pack: 'name' });
    expect(javaKeyOf(keys.packDescription, facts)).toEqual({ pack: 'description' });
    expect(javaKeyOf(of(keys.block, 'stone'), facts)).toEqual({ own: true });
    expect(javaKeyOf(of(keys.block, `${facts.identifiers.reserved[0]}:stone`), facts)).toEqual({
      own: true,
    });
    expect(javaKeyOf(of(keys.block, ':x'), facts)).toEqual({ own: true });
    expect(javaKeyOf('msm.made_up.words', facts)).toEqual({ key: 'msm.made_up.words' });
  });

  it('gives an MSM export’s namespaces back and keeps other names in the new mod', async () => {
    const facts = await addonFacts();
    expect(splitMsmName('ruby_mod/golem/body')).toEqual({
      namespace: 'ruby_mod',
      path: 'golem/body',
    });
    expect(splitMsmName('loose')).toBeNull();
    expect(splitMsmName('/x')).toBeNull();
    expect(javaSoundEventOf('ruby_mod.golem.hum', true, 'mine')).toEqual({
      namespace: 'ruby_mod',
      path: 'golem.hum',
    });
    expect(javaSoundEventOf('mob.critter.say', false, 'mine')).toEqual({
      namespace: 'mine',
      path: 'mob.critter.say',
    });
    expect(javaSoundEventOf('plain', true, 'mine')).toEqual({ namespace: 'mine', path: 'plain' });
    const pack = {
      folder: '',
      from: 'top' as const,
      name: 'x',
      description: '',
      uuid: null,
      version: null,
      minEngineVersion: null,
      moduleTypes: [],
      authors: [],
      generatedWith: [facts.manifest.generatedWith],
    };
    expect(madeByMsm(pack, facts)).toBe(true);
    expect(madeByMsm({ ...pack, generatedWith: ['another_tool'] }, facts)).toBe(false);
  });

  it('refuses facts without a reading part', async () => {
    const facts = await addonFacts();
    const { reading: _, ...without } = facts;
    expect(() => readingOf(without)).toThrow(/no reading part/);
  });
});
