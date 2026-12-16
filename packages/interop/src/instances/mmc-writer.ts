/**
 * The MultiMC-format instance writer (Prism Launcher, MultiMC, PolyMC; ADR 0133 D2, D4):
 * `instance.cfg` (`[General]`, `InstanceType=OneSix`, `name=`), `mmc-pack.json` from the
 * component table, and the taken-name rule over an instances folder.
 *
 * Facts (B760 N2, N5): a pack with only `net.minecraft` is a vanilla instance (Prism adds
 * LWJGL itself as a dependency-only component); Fabric Loader brings `net.fabricmc.intermediary`
 * the same way. MultiMC needs `InstanceType=OneSix` (a missing type is a Legacy instance there),
 * so it is always written. The launcher writes into `instance.cfg` itself (`lastLaunchTime`,
 * `totalTimePlayed`), so MSM writes it only when it is missing and never compares it; the
 * marker is MSM's record. Prism's `ManagedPack*` keys are never used (they mean a modpack
 * platform's instance).
 *
 * The MultiMC differences (B760 N3, N5; B768): the same files and the same staging folder
 * (`.msm-staging`) in all three; what differs is which launcher a data folder is
 * ({@link mmcFlavourOf}), whether it opens a world with `--world` (PolyMC does not) and whether
 * it brings its own Java (MultiMC and PolyMC do not, so the card says so).
 */

import {
  FABRIC_LOADER_COMPONENT_UID,
  MINECRAFT_COMPONENT_UID,
  managedInstanceCfg,
} from '../fabric/instance';
import { SAFE_VERSION, stableJson } from '../fabric/types';
import { MMC_CONFIG_FILES } from '../launchers/mmc';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { type InstanceMarker, readInstanceMarker } from './marker';
import { candidateName, candidateSuffix, isMadeName, MAX_NAME_SUFFIX } from './names';
import {
  InstanceError,
  type RecipeLauncher,
  type RecipeLoader,
  type RecipeLoaderKind,
  type RunRecipe,
} from './recipe';

/** One row of the component table. */
export interface LoaderComponent {
  /**
   * The `mmc-pack.json` uid, or `null` for no loader and for NeoForge, whose uid differs by
   * launcher and comes from the target's facts (the recipe's `loader.launchers`, B1400 NQ10).
   */
  uid: string | null;
  /** The loader's name in plain words. */
  name: string;
  /** Whether MSM makes instances with it now; the others wait for their plans. */
  supported: boolean;
}

/**
 * The loaders' components (Prism's metadata index; the same uids as `MMC_LOADER_UIDS`).
 * NeoForge is made since ADR 0159 (B1406) with its uid from the facts; Quilt and Forge are known
 * and refused until their plans exist.
 */
export const LOADER_COMPONENTS: Readonly<Record<RecipeLoaderKind, LoaderComponent>> = {
  none: { uid: null, name: 'no mod loader', supported: true },
  fabric: { uid: FABRIC_LOADER_COMPONENT_UID, name: 'Fabric Loader', supported: true },
  quilt: { uid: 'org.quiltmc.quilt-loader', name: 'Quilt Loader', supported: false },
  neoforge: { uid: null, name: 'NeoForge', supported: true },
  forge: { uid: 'net.minecraftforge', name: 'Forge', supported: false },
};

/** Throws `instance.loader-not-supported` for a loader MSM does not make instances with yet. */
export function assertLoaderSupported(loader: RecipeLoader): void {
  const row = LOADER_COMPONENTS[loader.kind];
  if (!row.supported) {
    throw new InstanceError(
      'instance.loader-not-supported',
      `MCSuperMods cannot make instances with ${row.name} yet.`,
    );
  }
  if (loader.kind === 'none' ? loader.version !== null : !SAFE_VERSION.test(loader.version ?? '')) {
    throw new InstanceError('recipe.bad-input', `The ${row.name} version is not valid.`);
  }
  if (loader.kind === 'neoforge') {
    const launchers = loader.launchers;
    if (
      launchers === undefined ||
      !(['prism', 'multimc', 'polymc'] as const).every((launcher) =>
        COMPONENT_UID.test(launchers[launcher]?.uid ?? ''),
      )
    ) {
      throw new InstanceError(
        'recipe.bad-input',
        "The target's NeoForge facts do not name the launchers' components.",
      );
    }
  }
}

/** A component uid: dotted lower-case words (`net.neoforged`, `net.neoforged.neoforge`). */
const COMPONENT_UID = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+){1,7}$/;

/**
 * Why `launcher` cannot run the recipe's NeoForge build, in words naming Prism (B1400 NQ10:
 * MultiMC lags behind and PolyMC may have no build), or `null` when its metadata has the
 * pinned build, or the loader is not NeoForge.
 */
export function neoforgeLauncherRefusal(
  mcVersion: string,
  loader: RecipeLoader,
  launcher: RecipeLauncher,
): string | null {
  if (loader.kind !== 'neoforge') return null;
  const facts = loader.launchers?.[launcher];
  if (facts?.offersPinned === true) return null;
  const name = MMC_FLAVOURS[launcher].name;
  if (launcher === 'prism') {
    return `${name} has no NeoForge build for Minecraft ${mcVersion} yet. Try again when it has one.`;
  }
  return `${name} has no NeoForge build for Minecraft ${mcVersion} yet: use Prism Launcher.`;
}

/**
 * The `mmc-pack.json` text for a Minecraft version and loader, in `launcher`'s data folder
 * (Prism by default). NeoForge's uid is the launcher's from the recipe's facts.
 *
 * @throws {InstanceError} `instance.launcher-lacks-loader` when the launcher's metadata lacks
 *   the pinned NeoForge build ({@link neoforgeLauncherRefusal}).
 */
export function recipeMmcPack(
  mcVersion: string,
  loader: RecipeLoader,
  launcher: RecipeLauncher = 'prism',
): string {
  assertLoaderSupported(loader);
  const refusal = neoforgeLauncherRefusal(mcVersion, loader, launcher);
  if (refusal !== null) throw new InstanceError('instance.launcher-lacks-loader', refusal);
  const components: Record<string, unknown>[] = [
    { important: true, uid: MINECRAFT_COMPONENT_UID, version: mcVersion },
  ];
  const uid =
    loader.kind === 'neoforge'
      ? (loader.launchers?.[launcher].uid ?? null)
      : LOADER_COMPONENTS[loader.kind].uid;
  if (uid !== null && loader.version !== null) components.push({ uid, version: loader.version });
  return stableJson({ components, formatVersion: 1 });
}

/** The `instance.cfg` text of a managed instance (Qt INI, `[General]` section). */
export function recipeInstanceCfg(name: string): string {
  return managedInstanceCfg(name);
}

/** Whether an existing marker is the instance `recipe` wants. */
export function markerMatches(marker: InstanceMarker, recipe: RunRecipe): boolean {
  if (recipe.place.kind !== 'instance') return false;
  return (
    marker.role === recipe.place.role &&
    marker.owner === recipe.place.owner &&
    marker.minecraft === recipe.mcVersion &&
    marker.loaderKind === recipe.loader.kind
  );
}

/** Where {@link placeInstance} puts a recipe's instance. */
export type InstancePlacement =
  /** MSM's existing instance for this recipe. */
  | { kind: 'existing'; folder: string; instanceDir: string; marker: InstanceMarker }
  /** A free name to make it under. */
  | { kind: 'new'; folder: string; instanceDir: string };

/**
 * Finds the recipe's instance in `instancesDir`, or the name to make it under: the first of
 * the base name, `-2`, `-3`… that holds MSM's marker for this recipe is used; otherwise the
 * first that is free. A folder without the marker, with an unreadable one, or with MSM's
 * marker for something else is never used. Read-only.
 */
export async function placeInstance(
  fs: InstallFileSystem,
  instancesDir: string,
  recipe: RunRecipe,
): Promise<InstancePlacement> {
  if (recipe.place.kind !== 'instance') {
    throw new InstanceError('instance.server-recipe', 'A server recipe makes no instance.');
  }
  const base = recipe.place.name;
  if (!isMadeName(base)) {
    throw new InstanceError('recipe.bad-input', `${JSON.stringify(base)} is not a folder name.`);
  }
  // The highest suffix present, compared without case, bounds the search for MSM's own folder.
  let highest = 0;
  for (const entry of await fs.readDir(instancesDir)) {
    const n = candidateSuffix(base, entry.name);
    if (n !== null) highest = Math.max(highest, n);
  }
  let free: string | null = null;
  for (let n = 1; n <= MAX_NAME_SUFFIX; n++) {
    if (n > highest && free !== null) break;
    const folder = candidateName(base, n);
    const instanceDir = joinInstallPath(instancesDir, folder);
    if (!(await fs.exists(instanceDir))) {
      free ??= folder;
      continue;
    }
    const marker = await readInstanceMarker(fs, instanceDir);
    if (marker !== 'absent' && marker !== 'unreadable' && markerMatches(marker, recipe)) {
      return { kind: 'existing', folder, instanceDir, marker };
    }
  }
  if (free === null) {
    throw new InstanceError(
      'instance.no-free-name',
      `Every name from "${base}" to "${candidateName(base, MAX_NAME_SUFFIX)}" is taken in the launcher. Rename or remove some of those instances, then try again.`,
    );
  }
  return { kind: 'new', folder: free, instanceDir: joinInstallPath(instancesDir, free) };
}

/** What differs between the three launchers that share the MultiMC format. */
export interface MmcFlavourFacts {
  /** The launcher's name in plain words. */
  name: string;
  /** Which program family starts it (`findLauncherProgram`, `launchArguments`). */
  program: 'prism' | 'multimc';
  /**
   * Whether `--world <folder>` opens a world at launch (B760 N3: Prism 9.0 and later and
   * MultiMC yes, PolyMC no).
   */
  opensWorld: boolean;
  /**
   * Whether the launcher downloads the Java the game needs by itself (B760 N5, D9: Prism yes;
   * MultiMC and PolyMC no, verify at implementation).
   */
  bringsJava: boolean;
}

/** The facts of each MultiMC-format launcher. */
export const MMC_FLAVOURS: Readonly<Record<RecipeLauncher, MmcFlavourFacts>> = {
  prism: { name: 'Prism Launcher', program: 'prism', opensWorld: true, bringsJava: true },
  multimc: { name: 'MultiMC', program: 'multimc', opensWorld: true, bringsJava: false },
  polymc: { name: 'PolyMC', program: 'multimc', opensWorld: false, bringsJava: false },
};

const FLAVOUR_OF_CONFIG: Readonly<Record<(typeof MMC_CONFIG_FILES)[number], RecipeLauncher>> = {
  'prismlauncher.cfg': 'prism',
  'polymc.cfg': 'polymc',
  'multimc.cfg': 'multimc',
};

/**
 * Which launcher a MultiMC-format data folder belongs to, by the first config file found in
 * the order the reader uses (`prismlauncher.cfg`, `polymc.cfg`, `multimc.cfg`), or `null`
 * when it has none (the launcher was never started there). Read-only.
 */
export async function mmcFlavourOf(
  fs: InstallFileSystem,
  root: string,
): Promise<RecipeLauncher | null> {
  for (const file of MMC_CONFIG_FILES) {
    if (await fs.exists(joinInstallPath(root, file))) return FLAVOUR_OF_CONFIG[file];
  }
  return null;
}

/**
 * The offer card's extra sentences for a launcher: MultiMC and PolyMC need a Java the user
 * picks; PolyMC cannot open a copied world by itself. None for Prism.
 */
export function flavourSentences(recipe: RunRecipe, launcher: RecipeLauncher): string[] {
  if (recipe.place.kind !== 'instance') return [];
  const facts = MMC_FLAVOURS[launcher];
  const out: string[] = [];
  if (!facts.bringsJava) {
    out.push(
      `Minecraft ${recipe.mcVersion} needs Java ${recipe.java}. ${facts.name} does not download it, so if the game does not start, choose a Java ${recipe.java} in the instance's settings there.`,
    );
  }
  if (!facts.opensWorld && recipe.world !== null && recipe.world.source !== null) {
    out.push(
      `${facts.name} cannot open the world by itself: choose "${recipe.world.folder}" from Singleplayer when the game starts.`,
    );
  }
  return out;
}
