/**
 * A NeoForge modpack in main (ADR 0159 D6, D7; B1415): its own instance's recipe on NeoForge with
 * the pack's own build and no Fabric API, Update mods and a mod's look-up asking Modrinth with the
 * modpack's loader, and a brought-in NeoForge pack's own build written into `msm.modpack.json`.
 * Nothing reaches the network: Modrinth is a stub, the targets are picked by their facts.
 */

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createModpack, parseModpack } from '@msm/core';
import { type RecipeTargetFacts, recipeFor } from '@msm/interop';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createModpackService,
  modpackRecipeTargetFacts,
  modpackRunAction,
} from '../../src/main/platform/modpacks';
import { writeFileAtomic } from '../../src/main/platform/node-platform';
import { targetsWith } from '../helpers/target-with';

let temp: string;
let roots: string[];
let picks: (string | null)[];

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-modpack-neoforge-'));
  roots = [];
  picks = [];
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

function service(options: {
  download?: (url: string) => Promise<Uint8Array>;
  post?: (url: string, body: string) => Promise<Uint8Array>;
}) {
  return createModpackService({
    settings: {
      modpackRoots: async () => roots,
      addModpackRoot: async (root) => {
        if (!roots.includes(root)) roots.push(root);
        return roots;
      },
      removeModpackRoot: async (root) => {
        roots = roots.filter((entry) => entry !== root);
        return roots;
      },
    },
    pickDirectory: async () => picks.shift() ?? null,
    writeFileAtomic,
    caseInsensitive: false,
    ...(options.download === undefined ? {} : { download: options.download }),
    ...(options.post === undefined ? {} : { post: options.post }),
  });
}

const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

/** A target with NeoForge facts, as the recipe takes them. */
async function recipeFacts(): Promise<RecipeTargetFacts> {
  const bundle = targetsWith((target) => target.neoforge)[0];
  if (bundle === undefined) throw new Error('No built-in target has NeoForge.');
  const { target } = bundle;
  const neoforge = await target.loadNeoForgeFacts?.();
  if (neoforge === undefined) throw new Error('No NeoForge facts.');
  return {
    mcVersion: target.mcVersion,
    channel: target.channel,
    java: target.java,
    ...(target.fabric === undefined ? {} : { fabric: target.fabric }),
    neoforge,
  };
}

const sodium = {
  projectId: 'AANobbMI',
  versionId: 'NEOVER01',
  title: 'Made-up Sodium',
  fileName: 'made-up-neoforge.jar',
  url: 'https://cdn.modrinth.com/data/AANobbMI/versions/NEOVER01/made-up-neoforge.jar',
  sha1: 'a'.repeat(40),
  sha512: 'b'.repeat(128),
  size: 7,
};

describe("a NeoForge modpack's own instance", () => {
  it('runs on NeoForge with its jars and Modrinth mods, and no Fabric API', async () => {
    const facts = await recipeFacts();
    const modpack = { ...createModpack('Neo pack', 'mc-test'), loader: 'neoforge' as const };
    const action = modpackRunAction({ ...modpack, mods: [sodium] }, ['neo_mod']);
    expect(action).toEqual({
      kind: 'modpack',
      name: 'Neo pack',
      modIds: ['neo_mod'],
      extraMods: [{ fileName: sodium.fileName, projectId: sodium.projectId }],
      loader: 'neoforge',
    });
    const recipe = recipeFor(
      action,
      { namespace: 'neo_mod', modId: null, playsWithoutMods: false },
      modpackRecipeTargetFacts(facts, modpack),
    );
    expect(recipe.loader).toMatchObject({ kind: 'neoforge', version: facts.neoforge?.version });
    expect(recipe.mods.map((mod) => mod.role)).toEqual(['content', 'extra']);
  });

  it('runs a brought-in pack on its own NeoForge build, with the channel its name says', async () => {
    const facts = await recipeFacts();
    const modpack = { loader: 'neoforge' as const, neoforge: '99.0.1-beta' };
    const own = modpackRecipeTargetFacts(facts, modpack);
    expect(own.neoforge).toMatchObject({ version: '99.0.1-beta', channel: 'beta' });
    expect(
      modpackRecipeTargetFacts(facts, { ...modpack, neoforge: '99.0.1' }).neoforge,
    ).toMatchObject({ version: '99.0.1', channel: 'stable' });
    // A Fabric modpack's recipe is as before.
    expect(modpackRecipeTargetFacts(facts, {})).toBe(facts);
    const fabric = modpackRunAction({ ...createModpack('Fab', 'mc-test') }, ['fab_mod']);
    expect(fabric).not.toHaveProperty('loader');
    expect(
      recipeFor(
        fabric,
        { namespace: 'fab_mod', modId: null, playsWithoutMods: false },
        facts,
      ).mods.map((mod) => mod.role),
    ).toEqual(['content', 'fabric-api']);
  });
});

describe('Modrinth asked with the modpack’s loader', () => {
  it('asks Update mods with NeoForge for a NeoForge modpack, Fabric by default', async () => {
    const bodies: string[] = [];
    const s = service({
      post: async (_url, body) => {
        bodies.push(body);
        return json({});
      },
    });
    await s.checkMods(['a'.repeat(40)], '99.2', 'neoforge');
    await s.checkMods(['a'.repeat(40)], '99.2');
    expect(bodies.map((body) => (JSON.parse(body) as { loaders: string[] }).loaders)).toEqual([
      ['neoforge'],
      ['fabric'],
    ]);
  });

  it('refuses by name a mod with no NeoForge version for a NeoForge modpack', async () => {
    const asked: string[] = [];
    const s = service({
      download: async (url) => {
        asked.push(url);
        return url.includes('/version?')
          ? json([])
          : json({ id: 'FABONLY1', title: 'Fabric Only Mod', project_type: 'mod' });
      },
    });
    await expect(s.lookupMod('fabric-only', '99.2', 'neoforge')).rejects.toThrow(
      'Fabric Only Mod has no NeoForge version for Minecraft 99.2.',
    );
    expect(decodeURIComponent(asked[1] ?? '')).toContain('loaders=["neoforge"]');
    await expect(s.lookupMod('fabric-only', '99.2')).rejects.toThrow(
      'Fabric Only Mod has no Fabric version for Minecraft 99.2.',
    );
  });
});

describe('a brought-in NeoForge modpack’s own build', () => {
  it('is kept in msm.modpack.json beside the loader, and a bad one is left out', async () => {
    const s = service({});
    for (const [name, neoforge, kept] of [
      ['Neo pack', '99.0.1-beta', '99.0.1-beta'],
      ['Neo pack two', 'not a version', undefined],
    ] as const) {
      const folder = await mkdtemp(join(temp, 'pack-'));
      picks.push(folder);
      const answer = await s.bringIn({
        handle: 'no-handle',
        name,
        version: '1.0.0',
        targetId: 'mc-made-up',
        loader: 'neoforge',
        neoforge,
        fabricLoader: '0.99.0',
        mods: [sodium],
        kept: [],
      });
      if (!answer.ok) throw new Error(answer.reason);
      const modpack = parseModpack(await readFile(join(folder, 'msm.modpack.json'), 'utf8'));
      expect(modpack.loader).toBe('neoforge');
      expect(modpack.neoforge).toBe(kept);
      expect(modpack).not.toHaveProperty('fabricLoader');
    }
  });
});
