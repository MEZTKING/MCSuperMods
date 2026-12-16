/**
 * Brought-in NeoForge mods (ADR 0159 D7; B1416): a made-up NeoForge mod brought in becomes a mod
 * made for NeoForge where its version has a build, its add-on too, so Play runs both in a NeoForge
 * instance; **Add to my open mod** adds NeoForge to a mod made for Fabric only in the same undo
 * step as the files (the offer itself: `components/bring-in/neoforge-offer.test.ts`); a Fabric mod and a version without NeoForge change nothing. Every
 * file is MSM's own made-up bytes and words.
 */

import { LOADERS_SETTING, type Project } from '@msm/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addOnProject, makeAddOn, requiredModsOf } from '../../src/renderer/src/bring-in/add-on';
import { addToMod, readPackFiles } from '../../src/renderer/src/bring-in/add-to-mod';
import { broughtInLoaders, writeNewMod } from '../../src/renderer/src/bring-in/write';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import type { BringInOpened } from '../../src/shared/bring-in';
import { DEFAULT_TARGET, packMcmeta } from './fixture';
import { type BringInRig, bringInRig, madeUpSource, newModPlugins } from './write-session';

const NS = 'msm_neo_glow';

/** A made-up NeoForge mod's files: its description, a class's name, a picture's words and data. */
function neoforgeMod() {
  return {
    'META-INF/neoforge.mods.toml': [
      'modLoader = "javafml"',
      'loaderVersion = "[1,)"',
      'license = "MIT"',
      '[[mods]]',
      `modId = "${NS}"`,
      'version = "1.0.0"',
      'displayName = "MSM Neo Glow"',
      `[[dependencies.${NS}]]`,
      'modId = "neoforge"',
      'type = "required"',
      'versionRange = "[1,)"',
      '',
    ].join('\n'),
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    [`assets/${NS}/lang/en_us.json`]: { json: { [`item.${NS}.glow_dust`]: 'Glow Dust' } },
    [`data/${NS}/recipe/glow_dust.json`]: {
      json: {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:glowstone_dust'],
        result: { id: 'minecraft:glowstone_dust', count: 2 },
      },
    },
  };
}

/** A made-up data pack for a Fabric-only mod to start from. */
function fabricPack() {
  return {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    'data/msm_fabric_own/function/hello.mcfunction': 'say Hello\n',
  };
}

let rig: BringInRig;

beforeEach(async () => {
  rig = await bringInRig();
});

afterEach(async () => {
  await rig.dispose();
});

/** Brings `opened` in as a new mod with the loaders the window gives it, and opens it. */
async function bringIn(
  opened: BringInOpened,
  name: string,
  target: { neoforge?: 'stable' | 'beta' } = DEFAULT_TARGET,
): Promise<{ session: ProjectSession; root: string }> {
  const loaders = broughtInLoaders(opened.identity.kind, target);
  const plan = await rig.map(opened);
  const session = rig.session();
  const outcome = await writeNewMod(
    { bringIn: rig.service, open: (root) => session.openPath(root) },
    {
      handle: opened.handle,
      parent: await rig.parent(),
      folderName: name,
      keepOriginal: true,
      plan,
      name,
      registry: session.registry,
      plugins: newModPlugins(),
      source: { ...madeUpSource(opened.name), kind: opened.identity.kind as never },
      ...(loaders === undefined ? {} : { loaders }),
    },
  );
  if (!outcome.ok) throw new Error(outcome.reason);
  return { session, root: outcome.root };
}

const settingsOf = (session: ProjectSession) =>
  (session.snapshot.project as Project).settings as Record<string, unknown>;

describe('which loader a brought-in mod is for (ADR 0159 D7)', () => {
  it('is NeoForge for a NeoForge mod where the version has NeoForge, and Fabric otherwise', () => {
    expect(broughtInLoaders('neoforge-mod', { neoforge: 'beta' })).toEqual(['neoforge']);
    expect(broughtInLoaders('neoforge-mod')).toEqual(['neoforge']);
    expect(broughtInLoaders('neoforge-mod', {})).toBeUndefined();
    expect(broughtInLoaders('fabric-mod', { neoforge: 'stable' })).toBeUndefined();
    expect(broughtInLoaders('forge-mod', { neoforge: 'stable' })).toBeUndefined();
    expect(broughtInLoaders('datapack', { neoforge: 'stable' })).toBeUndefined();
  });

  it('does not ask for NeoForge itself as a mod Play does not put in', () => {
    const need = (id: string) => ({ id, versions: ['*'] });
    expect(
      requiredModsOf({ depends: [need('neoforge'), need('minecraft'), need('msm_lib')] }).map(
        (each) => each.id,
      ),
    ).toEqual(['msm_lib']);
  });

  it('writes the add-on’s loaders only when given', async () => {
    const session = rig.session();
    const laid = (loaders?: ['neoforge']) =>
      addOnProject({
        mod: madeUpSource('neo.jar'),
        base: { original: 'original/neo.jar' },
        namespaces: [NS],
        folderName: 'Neo changes',
        targetId: session.target.id,
        plugins: [],
        registry: session.registry,
        ...(loaders === undefined ? {} : { loaders }),
      }).project.settings;
    expect(laid(['neoforge'])[LOADERS_SETTING]).toEqual(['neoforge']);
    expect(laid()[LOADERS_SETTING]).toBeUndefined();
  });
});

describe('a NeoForge mod brought in, and its add-on', () => {
  it('makes a new mod for NeoForge, and an add-on for NeoForge from its copy', async () => {
    const opened = await rig.openPack(neoforgeMod(), 'msm-neo-glow-1.0.0.jar');
    expect(opened.identity.kind).toBe('neoforge-mod');
    const { session, root } = await bringIn(opened, 'MSM Neo Glow');
    expect(settingsOf(session)[LOADERS_SETTING]).toEqual(['neoforge']);

    const said = await makeAddOn(
      { bringIn: rig.service, open: (at) => session.openPath(at) },
      {
        root,
        mod: { ...madeUpSource(opened.name), sha512: opened.sha512 as string },
        targetId: session.target.id,
        target: session.target,
        plugins: newModPlugins(),
        registry: session.registry,
      },
    );
    expect(said).toBeNull();
    // The add-on is open now: made for NeoForge, so Play puts the mod in a NeoForge instance.
    expect(session.snapshot.project?.name).toBe('Made-up pack changes');
    expect(settingsOf(session)[LOADERS_SETTING]).toEqual(['neoforge']);
  });

  it('stays Fabric’s on a version without NeoForge, and for a Fabric mod', async () => {
    const neo = await rig.openPack(neoforgeMod(), 'msm-neo-glow-1.0.0.jar');
    const without = await bringIn(neo, 'Neo without', {});
    expect(settingsOf(without.session)[LOADERS_SETTING]).toBeUndefined();
    const pack = await rig.openPack(fabricPack(), 'msm-fabric-own.zip');
    const fabric = await bringIn(pack, 'Fabric own');
    expect(settingsOf(fabric.session)[LOADERS_SETTING]).toBeUndefined();
  });
});

describe('Add to my open mod with a NeoForge mod (ADR 0159 D7)', () => {
  it('adds NeoForge to a mod made for Fabric only in the same undo step as the files', async () => {
    const pack = await rig.openPack(fabricPack(), 'msm-fabric-own.zip');
    const { session } = await bringIn(pack, 'Fabric own');
    const neo = await rig.openPack(neoforgeMod(), 'msm-neo-glow-1.0.0.jar');
    const plan = await rig.map(neo);
    const loaders = ['fabric', 'neoforge'];
    const result = await addToMod(session, {
      plan,
      packName: 'MSM Neo Glow',
      read: (paths) => readPackFiles(rig.service, neo.handle, paths),
      source: madeUpSource(neo.name),
      // As `write-step.ts`' `neoforgeOffer` gives them (its own test is with the dialog's).
      settings: { [LOADERS_SETTING]: loaders },
    });
    expect(result.recordWritten).toBe(true);
    expect(settingsOf(session)[LOADERS_SETTING]).toEqual(['fabric', 'neoforge']);
    const ns = session.snapshot.project?.namespaces.map((each) => each.name) ?? [];
    expect(ns).toContain(NS);
    // One Undo takes the files and the loader back out together.
    expect(session.undo()).toBe(true);
    expect(settingsOf(session)[LOADERS_SETTING]).toBeUndefined();
    expect(session.snapshot.project?.namespaces.map((each) => each.name)).not.toContain(NS);
    await session.flushAssetFiles();
  });
});
