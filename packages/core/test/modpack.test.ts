import { describe, expect, it } from 'vitest';
import {
  createModpack,
  isFabricLoaderVersion,
  isModpackKeptPath,
  isModpackLoaderVersion,
  isModpackProjectPath,
  type Modpack,
  ModpackFormatError,
  type ModpackKeptFile,
  modpackKeptLocation,
  modpackLoader,
  parseModpack,
  serialiseModpack,
  withModpackLoader,
} from '../src/index';

const mod = {
  projectId: 'P7dR8mSH',
  versionId: 'nJlcvFfj',
  title: 'Sodium',
  fileName: 'sodium-fabric.jar',
  url: 'https://cdn.modrinth.com/data/AANobbMI/versions/abcdefgh/sodium-fabric.jar',
  sha1: 'a'.repeat(40),
  sha512: 'b'.repeat(128),
  size: 1024,
};

function pack(overrides: Partial<Modpack> = {}): Modpack {
  return { ...createModpack('My pack', 'mc-9.9-msm-test'), ...overrides };
}

describe('modpack files', () => {
  it('round-trips through sorted, 2-space JSON', () => {
    const value = pack({
      summary: 'Rubies and more',
      projects: [{ path: '../ruby_mod' }, { path: 'D:/mods/other' }],
      mods: [mod],
    });
    const text = serialiseModpack(value);
    expect(text.startsWith('{\n  "formatVersion": 1,\n  "mods": [')).toBe(true);
    expect(text.endsWith('}\n')).toBe(true);
    expect(parseModpack(text)).toEqual(value);
  });

  it('drops unknown keys and defaults missing lists', () => {
    const text = JSON.stringify({
      formatVersion: 1,
      name: 'A',
      version: '1',
      targetId: 'mc-9.9-msm-test',
      extra: true,
    });
    expect(parseModpack(text)).toEqual({
      formatVersion: 1,
      name: 'A',
      version: '1',
      targetId: 'mc-9.9-msm-test',
      projects: [],
      mods: [],
    });
  });

  it('refuses bad files with a reason', () => {
    const base = JSON.parse(serialiseModpack(pack())) as Record<string, unknown>;
    const cases: Record<string, unknown>[] = [
      { ...base, formatVersion: 2 },
      { ...base, name: '' },
      { ...base, projects: [{ path: 'a' }, { path: 'A' }] },
      { ...base, projects: [{ path: 'a\\b' }] },
      { ...base, mods: [{ ...mod, url: 'https://example.com/x.jar' }] },
      { ...base, mods: [{ ...mod, sha512: 'xyz' }] },
      { ...base, mods: [{ ...mod, fileName: '../x.jar' }] },
      { ...base, mods: [mod, { ...mod, fileName: 'other.jar' }] },
    ];
    for (const value of cases) {
      expect(() => parseModpack(JSON.stringify(value))).toThrow(ModpackFormatError);
    }
    expect(() => parseModpack('{')).toThrow(ModpackFormatError);
  });

  it('accepts relative, sibling and absolute member paths only', () => {
    for (const path of ['ruby', '../ruby', 'mods/ruby', '/home/me/ruby', 'C:/Users/me/ruby']) {
      expect(isModpackProjectPath(path)).toBe(true);
    }
    for (const path of ['', '/', 'C:/', 'a//b', './a', 'a\\b', 'a/./b']) {
      expect(isModpackProjectPath(path)).toBe(false);
    }
  });

  it('writes a modpack without kept files exactly as before', () => {
    const value = pack({ mods: [mod] });
    const text = serialiseModpack(value);
    expect(text).not.toContain('kept');
    expect(text).not.toContain('env');
    expect(parseModpack(text)).toEqual(value);
    expect(parseModpack(text)).not.toHaveProperty('kept');
  });
});

const kept = (path: string, side: ModpackKeptFile['side'], digit = 'c'): ModpackKeptFile => ({
  path,
  side,
  sha512: digit.repeat(128),
  size: 12,
});

describe('kept files', () => {
  it('round-trips, sorted by path and then side, whatever order they were given in', () => {
    const value = pack({
      kept: [
        kept('options.txt', 'client'),
        kept('config/msm.toml', 'server'),
        kept('config/msm.toml', 'both'),
        kept('config/msm.toml', 'client'),
        kept('mods/msm-helper.jar', 'both', 'd'),
      ],
    });
    const text = serialiseModpack(value);
    const read = parseModpack(text);
    expect(read.kept?.map((file) => `${file.side}:${file.path}`)).toEqual([
      'both:config/msm.toml',
      'client:config/msm.toml',
      'server:config/msm.toml',
      'both:mods/msm-helper.jar',
      'client:options.txt',
    ]);
    expect(serialiseModpack(read)).toBe(text);
    const shuffled = JSON.parse(text) as { kept: unknown[] };
    shuffled.kept.reverse();
    expect(serialiseModpack(parseModpack(JSON.stringify(shuffled)))).toBe(text);
  });

  it("keeps a pinned mod's env", () => {
    const value = pack({ mods: [{ ...mod, env: { client: 'unsupported', server: 'required' } }] });
    expect(parseModpack(serialiseModpack(value))).toEqual(value);
    const base = JSON.parse(serialiseModpack(value)) as { mods: { env: unknown }[] };
    for (const env of [{ client: 'sometimes', server: 'required' }, { client: 'required' }, 'x']) {
      const changed = structuredClone(base);
      (changed.mods[0] as { env: unknown }).env = env;
      expect(() => parseModpack(JSON.stringify(changed))).toThrow(ModpackFormatError);
    }
  });

  it('refuses bad kept files with a reason', () => {
    const base = JSON.parse(serialiseModpack(pack())) as Record<string, unknown>;
    const cases: unknown[] = [
      'not a list',
      [kept('../x', 'both')],
      [kept('/x', 'both')],
      [kept('C:/x', 'both')],
      [kept('a\\b', 'both')],
      [kept('a//b', 'both')],
      [kept('mods/NUL.txt', 'both')],
      [{ ...kept('x', 'both'), side: 'everywhere' }],
      [{ ...kept('x', 'both'), sha512: 'abc' }],
      [{ ...kept('x', 'both'), size: -1 }],
      [{ ...kept('x', 'both'), size: 1.5 }],
      [kept('x', 'both'), kept('X', 'both')],
    ];
    for (const value of cases) {
      expect(() => parseModpack(JSON.stringify({ ...base, kept: value }))).toThrow(
        ModpackFormatError,
      );
    }
    expect(
      parseModpack(JSON.stringify({ ...base, kept: [kept('x', 'both'), kept('x', 'client')] }))
        .kept,
    ).toHaveLength(2);
  });

  it('checks kept paths as a .mrpack index does, and places their bytes by side', () => {
    for (const path of ['config/a.toml', 'options.txt', 'resourcepacks/My looks/pack.mcmeta']) {
      expect(isModpackKeptPath(path)).toBe(true);
    }
    for (const path of [
      '',
      '/a',
      'a/',
      '../a',
      'a/./b',
      'C:/a',
      'a:b',
      'a\\b',
      'con',
      'lpt1.txt',
    ]) {
      expect(isModpackKeptPath(path)).toBe(false);
    }
    expect(modpackKeptLocation(kept('config/a.toml', 'client'))).toBe('kept/client/config/a.toml');
  });
});

describe("a brought-in modpack's own Fabric Loader (ADR 0151 F19, B1351)", () => {
  it('round-trips fabricLoader, written in its sorted place', () => {
    const value = pack({ mods: [mod], fabricLoader: '0.99.0-beta.2+build.7' });
    const text = serialiseModpack(value);
    expect(text).toContain('  "fabricLoader": "0.99.0-beta.2+build.7",\n  "formatVersion": 1,');
    expect(parseModpack(text)).toEqual(value);
  });

  it('reads a file without fabricLoader as before and writes it without one', () => {
    const value = pack({ mods: [mod] });
    const text = serialiseModpack(value);
    expect(text).not.toContain('fabricLoader');
    expect(parseModpack(text)).not.toHaveProperty('fabricLoader');
  });

  it('refuses a fabricLoader that is not a version', () => {
    const base = JSON.parse(serialiseModpack(pack())) as Record<string, unknown>;
    for (const bad of ['', 'latest', '1..2', '../0.1', 7, '0.1 beta']) {
      expect(() => parseModpack(JSON.stringify({ ...base, fabricLoader: bad }))).toThrow(
        ModpackFormatError,
      );
    }
    for (const good of ['0.20.1', '1', '0.17.0-beta.1', '0.0.1-msm', '0.16.14+build.3']) {
      expect(isFabricLoaderVersion(good), good).toBe(true);
    }
  });
});

describe('a NeoForge modpack and its own NeoForge build (ADR 0159 D6, D7; B1415)', () => {
  it('round-trips loader and neoforge, and reads a Fabric modpack as before', () => {
    const value = pack({ mods: [mod], loader: 'neoforge', neoforge: '99.0.1-beta' });
    const text = serialiseModpack(value);
    expect(text).toContain('  "loader": "neoforge",');
    expect(text).toContain('  "neoforge": "99.0.1-beta",');
    expect(parseModpack(text)).toEqual(value);
    expect(modpackLoader(parseModpack(text))).toBe('neoforge');
    const fabric = parseModpack(serialiseModpack(pack({ mods: [mod] })));
    expect(fabric).not.toHaveProperty('loader');
    expect(modpackLoader(fabric)).toBe('fabric');
  });

  it('reads a file that names Fabric as one that names none', () => {
    const base = JSON.parse(serialiseModpack(pack())) as Record<string, unknown>;
    expect(parseModpack(JSON.stringify({ ...base, loader: 'fabric' }))).toEqual(pack());
  });

  it('refuses a loader it does not know, a bad build, and a build of the other loader', () => {
    const base = JSON.parse(serialiseModpack(pack())) as Record<string, unknown>;
    for (const bad of [
      { loader: 'quilt' },
      { loader: 'neoforge', neoforge: 'latest' },
      { neoforge: '99.0.1' },
      { loader: 'neoforge', fabricLoader: '0.99.0' },
    ]) {
      expect(() => parseModpack(JSON.stringify({ ...base, ...bad })), JSON.stringify(bad)).toThrow(
        ModpackFormatError,
      );
    }
    expect(isModpackLoaderVersion('99.0.0.34-beta')).toBe(true);
    expect(isModpackLoaderVersion('90.1.48')).toBe(true);
  });

  it('moves a modpack between loaders, dropping the other loader’s own build', () => {
    const fabric = pack({ fabricLoader: '0.99.0' });
    const neo = withModpackLoader(fabric, 'neoforge');
    expect(neo).toEqual({ ...pack(), loader: 'neoforge' });
    expect(withModpackLoader({ ...neo, neoforge: '99.0.1-beta' }, 'fabric')).toEqual(pack());
    expect(withModpackLoader(neo, 'neoforge')).toEqual(neo);
  });
});
