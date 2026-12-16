/**
 * Main's NeoForge half (ADR 0159 D6, B1414), loaded with `import()` on first use so main's start
 * path carries none of it: the targets' NeoForge facts, Test in Minecraft's NeoForge status,
 * test instance and run (with the official launcher's install), a local NeoForge server's recipe
 * and install, and NeoForge's installer (`neoforge-installer.ts`, re-exported). Built as the
 * minified lazy chunk `neoforge-host-*.js` (`electron.vite.config.ts`, pinned by
 * `test/main/copy-building-imports.test.ts`); Play, Test in Minecraft, the local server, the
 * instances service and the platform reach it only through `import('./neoforge-host')`. It
 * imports no module of main's start path (what it needs of them is handed in): a lazy chunk that
 * did would split the start path into shared chunks.
 *
 * @packageDocumentation
 */

import { join, normalize } from 'node:path';
import {
  contentJarModsFileName,
  type Downloader,
  ensureInstance,
  type fabricReadiness,
  type GameLocation,
  type InstallFileSystem,
  installContentJar,
  installExtraMod,
  instanceBaseName,
  isManagedInstance,
  joinInstallPath,
  locationPathKey,
  neoforgeInstallerFile,
  noNeoForgeSentence,
  placeInstance,
  type RecipeProjectFacts,
  type RecipeTargetFacts,
  type RunRecipe,
  readInstalledRecord,
  readMmcConfig,
  recipeFor,
  removeUnlistedInstalls,
  type Sha512,
} from '@msm/interop';
import { targetById } from '@msm/targets';
import type {
  TestInMinecraftChangedCopy,
  TestInMinecraftResult,
  TestInMinecraftStatus,
} from '../../shared/platform';
import type { toLocationView } from './locations';
import { installNeoForgeClient } from './neoforge-installer';
import type { FolderQueue, TestInMinecraftDeps } from './test-in-minecraft';

export { isNeoForgeStartFailure } from '@msm/interop';
export * from './neoforge-installer';

/** `facts` with the built-in target's NeoForge facts, unless they carry some already. */
export async function withNeoForgeFacts(
  targetId: string,
  facts: RecipeTargetFacts,
): Promise<RecipeTargetFacts> {
  if (facts.neoforge !== undefined) return facts;
  const neoforge = await targetById(targetId)?.target.loadNeoForgeFacts?.();
  return neoforge === undefined ? facts : { ...facts, neoforge };
}

/**
 * A built-in target's recipe facts with its NeoForge facts loaded (`Target.loadNeoForgeFacts`),
 * for a recipe on NeoForge; without them when NeoForge has no build for the version.
 */
export async function builtInNeoForgeRecipeFacts(targetId: string): Promise<RecipeTargetFacts> {
  const target = targetById(targetId)?.target;
  if (target === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
  return withNeoForgeFacts(targetId, {
    mcVersion: target.mcVersion,
    channel: target.channel,
    java: target.java,
    ...(target.fabric === undefined ? {} : { fabric: target.fabric }),
  });
}

/**
 * Play's NeoForge test instance's recipe (ADR 0159 D6): `MCSuperMods Test NeoForge (<mc>)` with
 * the content jar alone. Without a mod at hand (a status), `msm` stands in: the place is the same.
 */
export function neoforgePlayRecipe(
  facts: RecipeTargetFacts,
  kind: 'test' | 'game' = 'test',
  namespace = 'msm',
  modId = 'msm',
): RunRecipe {
  return recipeFor(
    { kind, loader: 'neoforge' },
    { namespace, modId, playsWithoutMods: false },
    facts,
  );
}

/**
 * Play's NeoForge test instance in the Prism folder `root` when it exists with its marker, with
 * its game folder (`.minecraft/` when it has one, else `minecraft/`); `null` when it is missing or
 * NeoForge has no build for the version. Never writes.
 */
export async function findNeoForgePlayInstance(
  fs: InstallFileSystem,
  root: string,
  facts: () => Promise<RecipeTargetFacts>,
): Promise<{
  instanceDir: string;
  folder: string;
  version: string | null;
  gameDir: string;
} | null> {
  const [instancesDir] = (await readMmcConfig(fs, root)).instanceDirs;
  if (instancesDir === undefined || !(await fs.exists(instancesDir))) return null;
  try {
    const placement = await placeInstance(fs, instancesDir, neoforgePlayRecipe(await facts()));
    if (placement.kind !== 'existing') return null;
    const { instanceDir, folder, marker } = placement;
    const dotGame = join(instanceDir, '.minecraft');
    const gameDir = (await fs.exists(dotGame)) ? dotGame : join(instanceDir, 'minecraft');
    return { instanceDir, folder, version: marker.loader, gameDir };
  } catch {
    // No NeoForge for the version: there is no NeoForge test instance to find.
    return null;
  }
}

/** A local NeoForge server's recipe: the NeoForge mod jar alone, on the pinned build. */
export async function neoforgeServerRecipe(
  targetId: string,
  project: RecipeProjectFacts,
  facts: RecipeTargetFacts,
): Promise<RunRecipe> {
  return recipeFor(
    { kind: 'server', loader: 'neoforge' },
    project,
    await withNeoForgeFacts(targetId, facts),
  );
}

/** The target's pinned NeoForge installer (its file name, address and SHA-256). */
export async function neoforgeServerInstaller(targetId: string, facts: RecipeTargetFacts) {
  return neoforgeInstallerFile(await withNeoForgeFacts(targetId, facts));
}

type Readiness = ReturnType<typeof fabricReadiness>;

/**
 * How Test in Minecraft can use `location` for a NeoForge mod, as `fabricReadiness` for Fabric:
 * a Prism or MultiMC instance running NeoForge on the target's version launches; a CurseForge one
 * and the official launcher (after NeoForge's installer) are install-only.
 */
export function neoforgeReadiness(location: GameLocation | null, mcVersion: string): Readiness {
  if (location === null) {
    return {
      mode: 'blocked',
      reason:
        'No game location was found. Choose a NeoForge instance in Settings, or create the test instance.',
    };
  }
  const name = location.displayName;
  const problem = location.problems.find(
    (p) =>
      p.code === 'location.unsupported-instance-type' || p.code === 'location.unreadable-metadata',
  );
  if (problem !== undefined) return { mode: 'blocked', reason: problem.message };
  if (location.problems.some((p) => p.code === 'location.game-dir-missing')) {
    return {
      mode: 'blocked',
      reason: `The game folder of "${name}" does not exist yet. Start it once from its launcher.`,
    };
  }
  const modsDir = location.modsDir ?? joinInstallPath(location.gameDir, 'mods');
  if (location.ref.launcher === 'official') {
    return {
      mode: 'install-only',
      modsDir,
      note: 'Start the "NeoForge" profile from the Minecraft Launcher.',
    };
  }
  if (location.loader?.kind !== 'neoforge') {
    return {
      mode: 'blocked',
      reason: `"${name}" does not run NeoForge. Choose a NeoForge instance for Minecraft ${mcVersion} in Settings, or create the test instance.`,
    };
  }
  if (location.mcVersion !== mcVersion) {
    return {
      mode: 'blocked',
      reason: `"${name}" runs Minecraft ${location.mcVersion ?? '(unknown)'}; the project targets ${mcVersion}.`,
    };
  }
  if (location.ref.launcher === 'curseforge') {
    return { mode: 'install-only', modsDir, note: `Start "${name}" from the CurseForge app.` };
  }
  return { mode: 'launch', modsDir };
}

/** What Test in Minecraft's service lends its NeoForge half. */
export interface NeoForgeTestContext {
  deps: Pick<TestInMinecraftDeps, 'locations' | 'settings' | 'cacheDir' | 'findJava' | 'runJava'>;
  fs: InstallFileSystem;
  download: Downloader;
  sha512: Sha512;
  queue: FolderQueue;
  /** The target's recipe facts with its NeoForge facts. */
  facts(targetId: string): Promise<RecipeTargetFacts>;
  prismRoot(): Promise<string | null>;
  launcherProgram(location: GameLocation): Promise<string | null>;
  checkedModsDir(location: GameLocation, modsDir: string): Promise<string>;
  toLocationView: typeof toLocationView;
  /** The words when a changed copy would sit beside the user's own original. */
  changedCopyBesideOriginal(fileName: string): string;
  /** The installed record's id of a changed copy. */
  addOnChangedId: string;
  launch(
    readiness: Readiness,
    status: TestInMinecraftStatus,
    selected: GameLocation,
  ): Promise<{ launched: boolean; note: string | null }>;
}

/** Test in Minecraft on NeoForge: its status, its test instance and its run. */
export interface NeoForgeTest {
  status(targetId: string): Promise<TestInMinecraftStatus>;
  createInstance(targetId: string): Promise<TestInMinecraftStatus>;
  run(
    targetId: string,
    modId: string,
    data: Uint8Array,
    changed: TestInMinecraftChangedCopy | undefined,
  ): Promise<TestInMinecraftResult>;
}

/**
 * Test in Minecraft on NeoForge (ADR 0159 D6): the location must run NeoForge on the target's
 * version (the test instance `MCSuperMods Test NeoForge (<mc>)`, made from its recipe), the
 * NeoForge mod jar goes in alone (no Fabric API), and the official launcher first gets NeoForge
 * from the target's pinned installer, whose profile the user then starts.
 */
export function neoforgeTestInMinecraft(ctx: NeoForgeTestContext): NeoForgeTest {
  const { fs, deps } = ctx;

  const computeStatus = async (targetId: string) => {
    const facts = await ctx.facts(targetId);
    const { selected } = await deps.locations.selected();
    const readiness: Readiness =
      facts.neoforge === undefined
        ? { mode: 'blocked', reason: noNeoForgeSentence(facts.mcVersion) }
        : neoforgeReadiness(selected, facts.mcVersion);
    const status: TestInMinecraftStatus = {
      mcVersion: facts.mcVersion,
      loader: facts.neoforge?.version ?? facts.mcVersion,
      api: '',
      modLoader: 'neoforge',
      location: selected === null ? null : ctx.toLocationView(selected, facts.mcVersion),
      mode: readiness.mode,
      reason:
        readiness.mode === 'blocked'
          ? readiness.reason
          : readiness.mode === 'install-only'
            ? readiness.note
            : null,
      launcherProgram:
        readiness.mode === 'launch' && selected !== null
          ? await ctx.launcherProgram(selected)
          : null,
      managedInstanceName: instanceBaseName('test', facts.mcVersion, null, 'neoforge'),
      managedInstanceSelected:
        selected !== null &&
        selected.loader?.kind === 'neoforge' &&
        (await isManagedInstance(fs, selected)),
      canCreateInstance: facts.neoforge !== undefined && (await ctx.prismRoot()) !== null,
    };
    return { status, selected, readiness, facts };
  };

  return {
    status: async (targetId) => (await computeStatus(targetId)).status,

    async createInstance(targetId) {
      const root = await ctx.prismRoot();
      if (root === null) {
        throw new Error(
          'No Prism Launcher data folder was found. Install Prism Launcher and start it once, or add its folder in Settings.',
        );
      }
      // `msm` stands in for the mod: only the recipe's place and loader are read.
      const recipe = recipeFor(
        { kind: 'test', loader: 'neoforge' },
        { namespace: 'msm', modId: 'msm', playsWithoutMods: false },
        await ctx.facts(targetId),
      );
      const made = await ctx.queue(locationPathKey(root), async () => {
        const [instancesDir] = (await readMmcConfig(fs, root)).instanceDirs;
        const placed =
          instancesDir === undefined || !(await fs.exists(instancesDir))
            ? null
            : await placeInstance(fs, instancesDir, recipe);
        // An existing one keeps its mods; a new one starts with none (Run puts the jar in).
        if (placed?.kind === 'existing') return placed;
        return ensureInstance(
          { fs, sha512: ctx.sha512, bytesOf: async () => new Uint8Array() },
          root,
          { ...recipe, mods: [] },
        );
      });
      await deps.settings.set({
        installTarget: { launcher: 'prism', root: normalize(root), instance: made.folder },
      });
      return (await computeStatus(targetId)).status;
    },

    async run(targetId, modId, data, changed) {
      const { status, selected, readiness, facts } = await computeStatus(targetId);
      if (readiness.mode === 'blocked' || selected === null) {
        throw new Error(status.reason ?? 'No game location is selected.');
      }
      // The official launcher has no instances: NeoForge comes from its pinned installer first.
      if (selected.ref.launcher === 'official') {
        if (deps.findJava === undefined) throw new Error('Java cannot be looked for here.');
        await installNeoForgeClient(
          {
            fs,
            cacheDir: deps.cacheDir,
            download: ctx.download,
            findJava: deps.findJava,
            ...(deps.runJava === undefined ? {} : { runJava: deps.runJava }),
          },
          facts,
          selected.gameDir,
        );
      }
      const modsDir = await ctx.checkedModsDir(selected, readiness.modsDir);
      const installDeps = { fs, sha512: ctx.sha512 };
      if (
        changed !== undefined &&
        (await fs.exists(joinInstallPath(modsDir, changed.replaces))) &&
        (await readInstalledRecord(fs, modsDir)).files[changed.replaces] === undefined
      ) {
        throw new Error(ctx.changedCopyBesideOriginal(changed.replaces));
      }
      const jar = await installContentJar(installDeps, modsDir, modId, data);
      const keep = new Set([contentJarModsFileName(modId)]);
      if (changed !== undefined) {
        await installExtraMod(
          installDeps,
          modsDir,
          changed.fileName,
          ctx.addOnChangedId,
          changed.data,
        );
        keep.add(changed.fileName);
      }
      const removed = await removeUnlistedInstalls(installDeps, modsDir, keep);
      return {
        jarPath: normalize(jar.path),
        replaced: jar.replaced,
        removed,
        fabricApi: 'present',
        fabricApiFile: '',
        ...(await ctx.launch(readiness, status, selected)),
      };
    },
  };
}
