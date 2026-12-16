/**
 * A CurseForge profile file (ADR 0133 D4, B768): a `.zip` the CurseForge app imports with
 * **Import**, **Import Profile .zip**, holding the content jar and Fabric API.
 *
 * MSM never writes a CurseForge instance: the app owns `minecraftinstance.json`, rewrites it
 * and nothing documents it (B760 N6). The profile is a file the user saves where they like and
 * imports themselves.
 *
 * The format (B760 N6; no official schema was found, so every field is verify at
 * implementation): `manifest.json` and `overrides/` at the top of the zip;
 * `manifestType: "minecraftModpack"`, `manifestVersion: 1`, `name`, `version`, `author`,
 * `minecraft: { version, modLoaders: [{ id: "fabric-<loader>", primary: true }] }`,
 * `files` (CurseForge project and file ids; empty here, ADR 0046 D8) and
 * `overrides: "overrides"`. The jars go in `overrides/mods/`. Because they are not hosted on
 * CurseForge, the app imports them only when the user chooses **All Files** and ticks its
 * acknowledgement, which MSM never does for them.
 *
 * Pure: the bytes of each mod come from the caller.
 */

import { type Zippable, zipSync } from 'fflate';
import { SAFE_VERSION, stableJson } from '../fabric/types';
import { isSafeSegment } from '../launchers/paths';
import { ownerLabel } from './names';
import { InstanceError, type RecipeMod, type RunRecipe } from './recipe';

/** The manifest's type and version (B760 N6, verify at implementation). */
export const CURSEFORGE_MANIFEST_TYPE = 'minecraftModpack';
export const CURSEFORGE_MANIFEST_VERSION = 1;

/** The folder inside the zip that the app copies over the new profile's game folder. */
export const CURSEFORGE_OVERRIDES = 'overrides';

/** The author written into every profile MSM makes. */
export const CURSEFORGE_PROFILE_AUTHOR = 'MCSuperMods';

/** A CurseForge profile's `manifest.json`, as MSM writes it. */
export interface CurseForgeManifest {
  manifestType: typeof CURSEFORGE_MANIFEST_TYPE;
  manifestVersion: typeof CURSEFORGE_MANIFEST_VERSION;
  name: string;
  version: string;
  author: string;
  minecraft: { version: string; modLoaders: { id: string; primary: boolean }[] };
  files: { projectID: number; fileID: number; required: boolean }[];
  overrides: typeof CURSEFORGE_OVERRIDES;
}

/** A profile ready to save. */
export interface CurseForgeProfile {
  /** A file name to offer in the save dialog (`<name>-<mc>-curseforge.zip`). */
  fileName: string;
  /** The profile's name, as the CurseForge app lists it. */
  name: string;
  manifest: CurseForgeManifest;
  /** The mod files in `overrides/mods/`, sorted. */
  mods: string[];
  /** The `.zip` bytes. */
  bytes: Uint8Array;
}

/** What {@link buildCurseForgeProfile} takes besides the recipe. */
export interface CurseForgeProfileOptions {
  /** The profile's version (default `1.0.0`). */
  version?: string;
  /** The bytes of each mod the recipe names. */
  bytesOf(mod: RecipeMod): Promise<Uint8Array>;
}

/**
 * The steps on the card, in the CurseForge app's own words (B760 N6; the labels and the click
 * count are a Windows check, verify at implementation).
 */
export const CURSEFORGE_IMPORT_STEPS: readonly string[] = [
  'Open the CurseForge app and choose Minecraft.',
  'Choose Import, then Import Profile .zip, then Choose .zip file, and pick the file you saved.',
  'When it asks about files that are not on CurseForge, choose All Files and tick the box to say you trust them: your mod and Fabric API are in the file itself.',
];

/** The profile's name as the CurseForge app lists it: `MCSuperMods <owner> (<mc>)`. */
export function curseForgeProfileName(recipe: RunRecipe): string {
  const label = ownerLabel(recipe.owner);
  if (label === '') throw new InstanceError('recipe.bad-input', 'The profile needs a name.');
  return `MCSuperMods ${label} (${recipe.mcVersion})`;
}

/** The file name offered in the save dialog: `<owner>-<mc>-curseforge.zip`. */
export function curseForgeProfileFileName(recipe: RunRecipe): string {
  const label = ownerLabel(recipe.owner).replace(/\s+/g, '-');
  if (label === '') throw new InstanceError('recipe.bad-input', 'The profile needs a name.');
  return `${label}-${recipe.mcVersion}-curseforge.zip`;
}

/** The manifest's loader id: `fabric-<loader version>` (B760 N6, the reader's prefixes). */
export function curseForgeLoaderId(recipe: RunRecipe): string {
  if (recipe.loader.kind === 'neoforge') {
    // ADR 0159 D6 (B1414): no NeoForge profile is made; Prism runs NeoForge's test instance.
    throw new InstanceError(
      'instance.loader-not-supported',
      'A CurseForge profile from MCSuperMods carries your mod with Fabric Loader, not NeoForge. For a NeoForge mod, use Prism Launcher.',
    );
  }
  if (recipe.loader.kind !== 'fabric' || recipe.loader.version === null) {
    throw new InstanceError(
      'instance.loader-not-supported',
      'A CurseForge profile from MCSuperMods carries your mod with Fabric Loader; this one has no mod loader.',
    );
  }
  if (!SAFE_VERSION.test(recipe.loader.version)) {
    throw new InstanceError('recipe.bad-input', 'The Fabric Loader version is not valid.');
  }
  return `fabric-${recipe.loader.version}`;
}

/** The `manifest.json` of a recipe's profile. */
export function curseForgeManifest(recipe: RunRecipe, version = '1.0.0'): CurseForgeManifest {
  if (!SAFE_VERSION.test(version)) {
    throw new InstanceError('recipe.bad-input', 'The profile version is not valid.');
  }
  return {
    manifestType: CURSEFORGE_MANIFEST_TYPE,
    manifestVersion: CURSEFORGE_MANIFEST_VERSION,
    name: curseForgeProfileName(recipe),
    version,
    author: CURSEFORGE_PROFILE_AUTHOR,
    minecraft: {
      version: recipe.mcVersion,
      modLoaders: [{ id: curseForgeLoaderId(recipe), primary: true }],
    },
    files: [],
    overrides: CURSEFORGE_OVERRIDES,
  };
}

/** Every entry is stamped 2000-01-01 00:00 local time, so the bytes depend only on the files. */
function fixedMtime(): Date {
  return new Date(2000, 0, 1);
}

/**
 * Builds the profile `.zip` for an instance recipe with a mod loader (the test recipe: the
 * content jar and Fabric API): `manifest.json` and `overrides/mods/<jar>`. The recipe's world,
 * server and resource packs are not part of a profile.
 *
 * @throws {InstanceError} `instance.loader-not-supported` without Fabric, `recipe.bad-input`
 *   for a recipe without mods or with an unsafe file name.
 */
export async function buildCurseForgeProfile(
  recipe: RunRecipe,
  options: CurseForgeProfileOptions,
): Promise<CurseForgeProfile> {
  if (recipe.place.kind !== 'instance') {
    throw new InstanceError('instance.server-recipe', 'A server is not a CurseForge profile.');
  }
  const manifest = curseForgeManifest(recipe, options.version);
  if (recipe.mods.length === 0) {
    throw new InstanceError('recipe.bad-input', 'The profile has no mods to carry.');
  }
  const entries: Zippable = {};
  const stamp = { level: 6, mtime: fixedMtime(), os: 0, attrs: 0 } as const;
  entries['manifest.json'] = [new TextEncoder().encode(stableJson(manifest)), stamp];
  const mods: string[] = [];
  const seen = new Set<string>();
  for (const mod of [...recipe.mods].sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) {
    if (!isSafeSegment(mod.fileName) || !mod.fileName.endsWith('.jar')) {
      throw new InstanceError(
        'recipe.bad-input',
        `${JSON.stringify(mod.fileName)} is not a jar file name.`,
      );
    }
    const key = mod.fileName.toLowerCase();
    if (seen.has(key)) throw new InstanceError('recipe.bad-input', `${mod.fileName} is twice.`);
    seen.add(key);
    entries[`${CURSEFORGE_OVERRIDES}/mods/${mod.fileName}`] = [await options.bytesOf(mod), stamp];
    mods.push(mod.fileName);
  }
  return {
    fileName: curseForgeProfileFileName(recipe),
    name: manifest.name,
    manifest,
    mods,
    bytes: zipSync(entries),
  };
}

/**
 * The card's words for a profile: what the file holds, that MSM writes nothing into the
 * CurseForge app's folders, and the import steps.
 */
export function describeCurseForgeProfile(recipe: RunRecipe): {
  title: string;
  sentences: string[];
  steps: readonly string[];
} {
  const name = curseForgeProfileName(recipe);
  const loader = curseForgeLoaderId(recipe).slice('fabric-'.length);
  const sentences = [
    `A CurseForge profile file named ${name}, with Minecraft ${recipe.mcVersion}, Fabric Loader ${loader}, your mod and Fabric API.`,
    'MCSuperMods saves the file where you choose and writes nothing into the CurseForge app; you import it there yourself.',
  ];
  if (recipe.channel === 'snapshot') {
    sentences.push(
      `Minecraft ${recipe.mcVersion} is a snapshot: if the CurseForge app does not offer it, it says so when you import the file.`,
    );
  }
  return { title: 'Make a CurseForge profile', sentences, steps: CURSEFORGE_IMPORT_STEPS };
}
