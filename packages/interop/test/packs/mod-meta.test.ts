import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  mixinClassPath,
  readFabricModJson,
  readMixinConfig,
  readModsToml,
  readQuiltModJson,
  readTomlTables,
} from '../../src/index';
import { jsonText, madeUpFabricMod, madeUpNeoForgeMod } from '../helpers/made-up-packs';

function bytes(value: string | Uint8Array | undefined): Uint8Array {
  if (value === undefined) throw new Error('Missing made-up file.');
  return typeof value === 'string' ? strToU8(value) : value;
}

describe('readFabricModJson', () => {
  it('reads everything a Fabric mod says about itself', () => {
    const result = readFabricModJson(bytes(madeUpFabricMod()['fabric.mod.json']));
    expect(result).toEqual({
      ok: true,
      meta: {
        loader: 'fabric',
        id: 'msm_made_up',
        version: '1.2.3',
        name: 'MSM Made-up Mod',
        description: 'A mod MSM wrote for its tests.',
        authors: ['MSM', 'Test Helper'],
        contact: {
          homepage: 'https://example.invalid/mod',
          sources: 'https://example.invalid/src',
        },
        licences: ['MIT'],
        icon: 'assets/msm_made_up/icon_64.png',
        environment: '*',
        entrypoints: [
          { kind: 'main', classNames: ['msm.made_up.MadeUpMod'] },
          { kind: 'client', classNames: ['msm.made_up.MadeUpClient'] },
          { kind: 'msm-extra', classNames: ['msm.made_up.Extra::hook'] },
        ],
        mixins: [
          { config: 'msm_made_up.mixins.json', environment: null },
          { config: 'msm_made_up.client.mixins.json', environment: 'client' },
        ],
        accessWidener: 'msm_made_up.accesswidener',
        depends: [
          { id: 'fabricloader', versions: ['>=0.1'] },
          { id: 'minecraft', versions: ['~1.0', '~2.0'] },
          { id: 'msm-library', versions: ['*'] },
        ],
        recommends: [{ id: 'msm-helper', versions: ['*'] }],
        suggests: [{ id: 'msm-extra', versions: ['>=1'] }],
        breaks: [{ id: 'msm-old', versions: ['<1'] }],
        jars: ['META-INF/jars/msm-library.jar'],
      },
    });
  });

  it('reads a mod file with comments, and refuses one without an id or not JSON', () => {
    const commented = readFabricModJson(
      strToU8('{ // MSM\n "id": "msm_x", "license": ["MIT", "CC0-1.0"], }'),
    );
    expect(commented.ok && commented.meta.licences).toEqual(['MIT', 'CC0-1.0']);
    expect(readFabricModJson(strToU8('{"name":"x"}'))).toEqual({
      ok: false,
      reason: 'The mod’s fabric.mod.json file does not name the mod.',
    });
    expect(readFabricModJson(strToU8('nope'))).toEqual({
      ok: false,
      reason: 'The mod’s fabric.mod.json file is not readable JSON.',
    });
  });
});

describe('readQuiltModJson', () => {
  it('reads a Quilt mod and its dependencies', () => {
    const result = readQuiltModJson(
      strToU8(
        jsonText({
          schema_version: 1,
          quilt_loader: {
            group: 'msm.made_up',
            id: 'msm_quilted',
            version: '0.1.0',
            metadata: {
              name: 'MSM Quilted',
              description: 'Made up.',
              contributors: { MSM: 'Owner', Helper: 'Contributor' },
              contact: { issues: 'https://example.invalid/issues' },
              license: [{ id: 'MIT', name: 'MIT', url: 'https://example.invalid' }, 'CC0-1.0'],
              icon: 'assets/msm_quilted/icon.png',
            },
            entrypoints: { init: 'msm.made_up.Quilted' },
            depends: ['quilt_loader', { id: 'msm_lib', versions: '>=1', optional: true }],
            breaks: [{ id: 'msm_old' }],
            jars: ['META-INF/jars/inner.jar'],
          },
          mixin: 'msm_quilted.mixins.json',
          access_widener: ['msm_quilted.accesswidener'],
          minecraft: { environment: 'client' },
        }),
      ),
    );
    expect(result.ok && result.meta).toMatchObject({
      loader: 'quilt',
      id: 'msm_quilted',
      name: 'MSM Quilted',
      authors: ['MSM', 'Helper'],
      licences: ['MIT', 'CC0-1.0'],
      environment: 'client',
      entrypoints: [{ kind: 'init', classNames: ['msm.made_up.Quilted'] }],
      mixins: [{ config: 'msm_quilted.mixins.json', environment: null }],
      accessWidener: 'msm_quilted.accesswidener',
      depends: [{ id: 'quilt_loader', versions: ['*'] }],
      suggests: [{ id: 'msm_lib', versions: ['>=1'] }],
      breaks: [{ id: 'msm_old', versions: ['*'] }],
      jars: ['META-INF/jars/inner.jar'],
    });
  });
});

describe('readModsToml', () => {
  it('reads a NeoForge mod’s id, version, name and licence', () => {
    const mods = readModsToml(
      bytes(madeUpNeoForgeMod()['META-INF/neoforge.mods.toml']),
      'neoforge',
    );
    expect(mods).toHaveLength(1);
    expect(mods[0]).toMatchObject({
      loader: 'neoforge',
      id: 'msm_made_up_neo',
      version: '4.5.6',
      name: 'MSM "Neo" Mod',
      description: 'A made-up mod\nover two lines with a [bracket] and a # hash.',
      authors: ['MSM'],
      licences: ['MIT'],
      icon: 'msm_logo.png',
    });
  });

  it('reads a Forge file with two mods and ignores everything else', () => {
    const toml = [
      "license='All rights reserved'",
      '[[mods]]',
      "modId='msm_one'",
      'version="1"',
      '[[mods]]',
      'modId = "msm_two" # second',
      "displayName = 'Two'",
      '[[mods]]',
      'displayName = "no id"',
    ].join('\r\n');
    const mods = readModsToml(strToU8(toml), 'forge');
    expect(mods.map((mod) => [mod.id, mod.version, mod.name, mod.licences])).toEqual([
      ['msm_one', '1', null, ['All rights reserved']],
      ['msm_two', null, 'Two', ['All rights reserved']],
    ]);
  });

  it('reads tables and simple values and skips what it does not read', () => {
    const tables = readTomlTables(
      [
        'a = 1_000',
        'b = true',
        'c = [1, "]", { d = 2 }]',
        "'quoted key' = 'x'",
        'e.f = "dotted"',
        'broken line',
        '[t."sub table"]',
        'g = """',
        'two',
        'lines"""',
        "h = '''raw \\n'''",
        'i = "\\u00e9"',
      ].join('\n'),
    );
    expect(tables).toEqual([
      { name: '', array: false, values: { a: 1000, b: true, 'quoted key': 'x', 'e.f': 'dotted' } },
      { name: 't.sub table', array: false, values: { g: 'two\nlines', h: 'raw \\n', i: 'é' } },
    ]);
  });
});

describe('readMixinConfig', () => {
  it('reads the package and the class lists, and the class file paths', () => {
    const config = readMixinConfig(bytes(madeUpFabricMod()['msm_made_up.mixins.json']));
    expect(config).toEqual({
      package: 'msm.made_up.mixin',
      mixins: ['SoftStoneMixin'],
      client: ['SoftScreenMixin'],
      server: [],
    });
    if (config === null) return;
    expect(mixinClassPath(config, 'SoftStoneMixin')).toBe('msm/made_up/mixin/SoftStoneMixin.class');
    expect(mixinClassPath(config, 'inner.Other')).toBe('msm/made_up/mixin/inner/Other.class');
    expect(readMixinConfig(strToU8('[1]'))).toBeNull();
  });
});
