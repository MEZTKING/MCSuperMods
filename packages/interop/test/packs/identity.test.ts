import { describe, expect, it } from 'vitest';
import {
  findPackRoot,
  identifyPack,
  isBedrockManifest,
  isJunkPath,
  splitJunk,
} from '../../src/index';
import {
  madeUpDataPack,
  madeUpFabricMod,
  madeUpNeoForgeMod,
  madeUpResourcePack,
} from '../helpers/made-up-packs';

const kindOf = (paths: string[], manifest?: unknown) =>
  identifyPack(paths, manifest === undefined ? {} : { manifest: manifest as never }).kind;

describe('identifyPack', () => {
  it('names a data pack, a resource pack and both in one', () => {
    expect(kindOf(Object.keys(madeUpDataPack()))).toBe('datapack');
    expect(kindOf(Object.keys(madeUpResourcePack()))).toBe('resourcepack');
    expect(kindOf([...Object.keys(madeUpDataPack()), ...Object.keys(madeUpResourcePack())])).toBe(
      'datapack-and-resourcepack',
    );
  });

  it('counts files in an overlay folder, and a pack without pack.mcmeta', () => {
    const overlayOnly = identifyPack(['pack.mcmeta', 'msm_new/data/msm/recipe/a.json']);
    expect(overlayOnly).toEqual({
      kind: 'datapack',
      hasPackMeta: true,
      hasData: true,
      hasAssets: false,
    });
    expect(identifyPack(['assets/msm/textures/a.png'])).toEqual({
      kind: 'resourcepack',
      hasPackMeta: false,
      hasData: false,
      hasAssets: true,
    });
  });

  it('names each kind of mod, a mod marker winning over its content', () => {
    expect(kindOf(Object.keys(madeUpFabricMod()))).toBe('fabric-mod');
    expect(kindOf(['quilt.mod.json', 'assets/msm/lang/en_gb.json'])).toBe('quilt-mod');
    expect(kindOf(Object.keys(madeUpNeoForgeMod()))).toBe('neoforge-mod');
    expect(kindOf(['META-INF/mods.toml', 'data/msm/recipe/a.json'])).toBe('forge-mod');
  });

  it('names a modpack, a Bedrock pack, a world and the unknown', () => {
    expect(kindOf(['modrinth.index.json', 'overrides/config/a.txt'])).toBe('modpack');
    const manifest = { format_version: 2, header: { name: 'MSM made-up', uuid: 'x' } };
    expect(isBedrockManifest(manifest)).toBe(true);
    expect(kindOf(['manifest.json', 'textures/a.png'], manifest)).toBe('bedrock-pack');
    expect(kindOf(['manifest.json', 'textures/a.png'], { name: 'not bedrock' })).toBe('unknown');
    expect(kindOf(['manifest.json'])).toBe('unknown');
    expect(kindOf(['level.dat', 'region/r.0.0.mca'])).toBe('world');
    expect(kindOf(['META-INF/MANIFEST.MF', 'msm/Library.class'])).toBe('unknown');
    expect(kindOf(['README.txt'])).toBe('unknown');
    expect(kindOf([])).toBe('unknown');
  });

  it('names a template made with MCSuperMods, and nothing else that holds a template.json (B1456)', () => {
    const template = [
      'template.json',
      'elements/{{namespace}}/msm/block/{{name}}.json',
      'picture.png',
    ];
    expect(kindOf(template)).toBe('msm-template');
    expect(kindOf(['template.json'])).toBe('unknown');
    expect(kindOf(['template.json', 'pack.mcmeta', 'elements/a/b.json'])).toBe('unknown');
    expect(kindOf(['template.json', 'data/msm/recipe/a.json', 'pack.mcmeta'])).toBe('datapack');
  });
});

describe('findPackRoot', () => {
  it('takes the top when a marker is there, else the one folder holding one', () => {
    expect(
      findPackRoot([{ path: 'pack.mcmeta', size: 1, nested: false, tooLarge: false }]).prefix,
    ).toBe('');
    const entry = (path: string) => ({ path, size: 1, nested: false, tooLarge: false });
    expect(findPackRoot([entry('Mod/META-INF/MANIFEST.MF'), entry('Mod/a.class')]).prefix).toBe(
      'Mod/',
    );
    expect(findPackRoot([entry('World/level.dat'), entry('World/region/r.0.0.mca')]).prefix).toBe(
      'World/',
    );
    // Two top folders, or one without a marker: the top stays the root.
    expect(findPackRoot([entry('A/pack.mcmeta'), entry('B/pack.mcmeta')]).prefix).toBe('');
    expect(findPackRoot([entry('A/data/x/a.json')]).prefix).toBe('');
    expect(findPackRoot([entry('A/pack.mcmeta'), entry('readme.txt')]).prefix).toBe('');
  });
});

describe('junk', () => {
  it('names macOS and Windows junk wherever it is', () => {
    expect(isJunkPath('__MACOSX/pack/._pack.mcmeta')).toBe(true);
    expect(isJunkPath('pack/__MACOSX/x')).toBe(true);
    expect(isJunkPath('assets/.DS_Store')).toBe(true);
    expect(isJunkPath('THUMBS.DB')).toBe(true);
    expect(isJunkPath('assets/Desktop.ini')).toBe(true);
    expect(isJunkPath('assets/__MACOSX')).toBe(false);
    expect(isJunkPath('assets/msm/textures/thumbs.png')).toBe(false);
    expect(splitJunk([{ path: 'a.json' }, { path: '.DS_Store' }])).toEqual({
      kept: [{ path: 'a.json' }],
      junk: [{ path: '.DS_Store' }],
    });
  });
});
