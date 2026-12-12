import type { BedrockAddonFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  archiveNestedReader,
  folderNestedReader,
  type OpenedPack,
  openBedrockPacks,
  openPackArchive,
  openPackFolder,
  type PackLimits,
  PackReadError,
} from '../../../src/index';
import {
  inFolder,
  type MadeUpFiles,
  madeUpBedrockBehaviourPack,
  madeUpBedrockResourcePack,
  madeUpResourcePack,
  memoryFolder,
  rangeOf,
  zipOf,
} from '../../helpers/made-up-packs';
import { addonFacts } from './facts';

async function openZip(files: MadeUpFiles, limits: Partial<PackLimits> = {}) {
  const bytes = zipOf(files);
  const read = rangeOf(bytes);
  const archive = await openPackArchive(read, bytes.length, { limits });
  return { archive, readNested: archiveNestedReader(read, archive) };
}

async function bedrockIn(files: MadeUpFiles, limits: Partial<PackLimits> = {}) {
  const facts = await addonFacts();
  const { archive, readNested } = await openZip(files, limits);
  return { facts, opened: await openBedrockPacks(archive, facts, { readNested }) };
}

function addon(facts: BedrockAddonFacts, extra: MadeUpFiles = {}): MadeUpFiles {
  const pack = facts.paths.extensions.pack;
  return {
    [`MSM looks${pack}`]: zipOf(madeUpBedrockResourcePack(facts)),
    [`MSM rules${pack}`]: zipOf(madeUpBedrockBehaviourPack(facts)),
    ...extra,
  };
}

const text = async (pack: OpenedPack, path: string): Promise<string> =>
  new TextDecoder().decode(await pack.read(path));

describe('openBedrockPacks (ADR 0151 R4)', () => {
  it('finds one pack at the top and gives the files as they are', async () => {
    const facts = await addonFacts();
    const files = madeUpBedrockResourcePack(facts);
    const { archive, readNested } = await openZip(files);
    const opened = await openBedrockPacks(archive, facts, { readNested });
    expect(opened?.addon).toBe(false);
    expect(opened?.pack).toBe(archive);
    expect(opened?.packs.map(({ folder, from }) => [folder, from])).toEqual([['', 'top']]);
    expect(opened?.packs[0]?.manifest.ok).toBe(true);
  });

  it('finds one pack inside the one folder of a zip', async () => {
    const { facts, opened } = await bedrockIn({
      ...inFolder('MSM looks', madeUpBedrockResourcePack(await addonFacts())),
      '__MACOSX/MSM looks/._x': 'junk',
    });
    expect(opened?.packs.map(({ folder, from }) => [folder, from])).toEqual([
      ['MSM looks/', 'folder'],
    ]);
    expect(opened?.packs[0]?.manifest.ok && opened.packs[0].manifest.manifest.name).toBe(
      'MSM made-up looks',
    );
    void facts;
  });

  it('opens both packs of an add-on one level deep, each below a folder named after it', async () => {
    const facts = await addonFacts();
    const pack = facts.paths.extensions.pack;
    const { opened } = await bedrockIn(
      addon(facts, { [`read me${pack}.txt`]: 'MSM made-up words' }),
    );
    expect(opened?.addon).toBe(true);
    expect(opened?.packs.map(({ folder, from }) => [folder, from])).toEqual([
      [`MSM looks${pack}/`, 'mcpack'],
      [`MSM rules${pack}/`, 'mcpack'],
    ]);
    const paths = opened?.pack.listing.entries.map((entry) => entry.path) ?? [];
    expect(paths).not.toContain(`MSM looks${pack}`);
    expect(paths).toContain(`read me${pack}.txt`);
    expect(paths).toContain(`MSM looks${pack}/${facts.paths.manifest}`);
    expect(paths).toContain(`MSM rules${pack}/${facts.paths.behaviour.functions}/hello.mcfunction`);
    const pack0 = opened?.pack as OpenedPack;
    expect(
      await text(pack0, `MSM rules${pack}/${facts.paths.behaviour.functions}/hello.mcfunction`),
    ).toBe('say MSM made-up words\n');
    expect(await text(pack0, `read me${pack}.txt`)).toBe('MSM made-up words');
    await expect(pack0.read(`MSM looks${pack}`)).rejects.toThrow(PackReadError);
    expect(pack0.listing.totalBytes).toBe(
      pack0.listing.entries.reduce((sum, entry) => sum + entry.size, 0),
    );
  });

  it('finds the packs of an add-on as folders, and in the one folder of the add-on', async () => {
    const facts = await addonFacts();
    const files = {
      ...inFolder('RP', madeUpBedrockResourcePack(facts)),
      ...inFolder('BP', madeUpBedrockBehaviourPack(facts)),
    };
    const { opened } = await bedrockIn(files);
    expect(opened?.packs.map(({ folder, from }) => [folder, from])).toEqual([
      ['BP/', 'folder'],
      ['RP/', 'folder'],
    ]);
    const { opened: deeper } = await bedrockIn(inFolder('My add-on', addon(facts)));
    expect(deeper?.packs.map(({ folder }) => folder)).toEqual([
      `My add-on/MSM looks${facts.paths.extensions.pack}/`,
      `My add-on/MSM rules${facts.paths.extensions.pack}/`,
    ]);
  });

  it("finds a .mcpack's pack inside its own one folder", async () => {
    const facts = await addonFacts();
    const pack = facts.paths.extensions.pack;
    const { opened } = await bedrockIn({
      [`Looks${pack}`]: zipOf(inFolder('Looks', madeUpBedrockResourcePack(facts))),
    });
    expect(opened?.packs.map(({ folder }) => folder)).toEqual([`Looks${pack}/Looks/`]);
    expect(
      await text(opened?.pack as OpenedPack, `Looks${pack}/Looks/${facts.paths.manifest}`),
    ).toContain('MSM made-up looks');
  });

  it('refuses, by name, a .mcpack that is no pack, a damaged one and one with a hostile path', async () => {
    const facts = await addonFacts();
    const pack = facts.paths.extensions.pack;
    const damaged = zipOf(madeUpBedrockResourcePack(facts)).slice(0, 40);
    const { opened } = await bedrockIn(
      addon(facts, {
        [`Java${pack}`]: zipOf(madeUpResourcePack()),
        [`Broken${pack}`]: damaged,
        [`Hostile${pack}`]: zipOf({ ...madeUpBedrockResourcePack(facts), '../outside.png': 'x' }),
      }),
    );
    expect(opened?.packs).toHaveLength(2);
    const refused = Object.fromEntries(
      (opened?.refused ?? []).map((one) => [one.path, one.reason]),
    );
    expect(refused[`Java${pack}`]).toContain('no manifest.json');
    expect(refused[`Broken${pack}`]).toContain('not a zip');
    expect(refused[`Hostile${pack}`]).toContain('outside');
  });

  it('lists an archive inside a .mcpack and never opens it', async () => {
    const facts = await addonFacts();
    const pack = facts.paths.extensions.pack;
    const { opened } = await bedrockIn({
      [`Looks${pack}`]: zipOf({
        ...madeUpBedrockResourcePack(facts),
        [`deeper${pack}`]: zipOf(madeUpBedrockResourcePack(facts)),
      }),
    });
    const deeper = opened?.pack.listing.entries.find((entry) =>
      entry.path.endsWith(`deeper${pack}`),
    );
    expect(deeper?.nested).toBe(true);
    await expect(opened?.pack.read(deeper?.path as string)).rejects.toThrow(/does not open it/);
  });

  it('refuses a .mcpack over the largest file, and the add-on over the limits counted together', async () => {
    const facts = await addonFacts();
    const files = addon(facts);
    const outerCount = Object.keys(files).length;
    const looks = madeUpBedrockResourcePack(facts);
    const rules = madeUpBedrockBehaviourPack(facts);
    // Each pack alone fits, both together do not.
    const entries = outerCount + Object.keys(looks).length + Object.keys(rules).length - 1;
    await expect(bedrockIn(files, { maxEntries: entries })).rejects.toThrow(/more than/);
    const total = Object.values(looks).reduce(
      (sum, value) =>
        sum + (typeof value === 'string' ? new TextEncoder().encode(value).length : value.length),
      0,
    );
    const outerBytes = zipOf(looks).length + zipOf(rules).length;
    await expect(bedrockIn(files, { maxTotalBytes: outerBytes + total + 10 })).rejects.toThrow(
      /unpacks to more than/,
    );
    const { opened } = await bedrockIn(files, { maxEntryBytes: zipOf(rules).length });
    expect(opened?.packs.map(({ folder }) => folder)).toEqual([
      `MSM rules${facts.paths.extensions.pack}/`,
    ]);
    expect(opened?.refused[0]?.reason).toContain('larger than');
  });

  it('answers nothing for a Java pack, a world or a zip of loose files', async () => {
    const facts = await addonFacts();
    for (const files of [
      madeUpResourcePack(),
      { 'level.dat': 'x' },
      { 'a.txt': 'a', 'b/c.txt': 'c' },
      { [facts.paths.manifest]: '{"format_version": 2}' },
    ]) {
      const { opened } = await bedrockIn(files);
      expect(opened).toBeNull();
    }
  });

  it('opens the .mcpack files of a folder through the folder reader, inside the folder', async () => {
    const facts = await addonFacts();
    const pack = facts.paths.extensions.pack;
    const reader = memoryFolder('/made-up/addon', addon(facts), {
      [`Outside${pack}`]: '/made-up/elsewhere.zip',
    });
    const folder = await openPackFolder(reader, '/made-up/addon');
    const opened = await openBedrockPacks(folder, facts, {
      readNested: folderNestedReader(reader, folder),
    });
    expect(opened?.packs).toHaveLength(2);
    expect(
      await text(opened?.pack as OpenedPack, `MSM looks${pack}/${facts.paths.manifest}`),
    ).toContain('MSM made-up looks');
    await expect(folderNestedReader(reader, folder)('../elsewhere.zip', 100)).rejects.toThrow(
      PackReadError,
    );
  });
});
