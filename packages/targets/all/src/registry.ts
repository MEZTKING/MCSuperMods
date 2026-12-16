/**
 * The part of `@msm/targets` both builds share (ADR 0158 A2): the bundle and identity types and
 * the registry that lists, finds and loads targets. The complete build (`index.ts`) gives it every
 * target loaded; the renderer build (`renderer.ts`) gives it the current targets loaded and the
 * older ones by their identity, loaded on first use.
 *
 * No `node:` imports and no target package here: the builds import their targets themselves.
 */

import type { Target, TargetChangeSetFile, TargetFacts } from '@msm/plugin-api';

/** A target together with the locations of its vendored data files. */
export interface TargetBundle {
  target: Target;
  vendored: {
    vanillaMcdocSymbols: URL;
    mcmetaVersion: URL;
    mcmetaRegistries: URL;
    mcmetaCommands: URL;
    mcmetaBlocks: URL;
    /**
     * The generated half of a change set kept as vendored data, which the target's
     * `loadChanges` reads as `generated` (ADR 0158 A6). Only on a target whose set is vendored.
     */
    changesGenerated?: URL;
    /** The curated half of a vendored change set, read as `curated`, when it is vendored too. */
    changesCurated?: URL;
    /** The vanilla files of a vendored change set, read as `vanillaFiles`. */
    changesVanillaFiles?: URL;
  };
}

/** The keys of `TargetBundle.vendored`. */
export type VendoredKey = keyof TargetBundle['vendored'];

/** The vendored keys that hold a change set's files (ADR 0158 A6). */
export type ChangeSetVendoredKey = 'changesGenerated' | 'changesCurated' | 'changesVanillaFiles';

/**
 * The vendored key of each file `Target.loadChanges` reads by name: a host's `readJson` for the
 * hook reads `bundle.vendored[CHANGE_SET_VENDORED_KEYS[file]]`.
 */
export const CHANGE_SET_VENDORED_KEYS: Readonly<Record<TargetChangeSetFile, ChangeSetVendoredKey>> =
  {
    generated: 'changesGenerated',
    curated: 'changesCurated',
    vanillaFiles: 'changesVanillaFiles',
  };

/**
 * What a version picker and first paint know of a target before it is loaded (ADR 0158 A2): its
 * id, version, channel, support line, data version, Java, pack formats and folders. An older
 * target's package exports exactly this as `./identity`, and its full module spreads it.
 */
export type TargetIdentity = Pick<
  TargetFacts,
  'id' | 'mcVersion' | 'channel' | 'support' | 'dataVersion' | 'java' | 'packFormats' | 'folders'
>;

/** What an older target's package exports as its full module: its target and vendored files. */
export interface TargetModule {
  target: Target;
  vendored: TargetBundle['vendored'];
}

/** An older target as the renderer build lists it: its identity, and its full module's loader. */
export interface OlderTargetSource {
  readonly identity: TargetIdentity;
  /** Imports the full module with `import()`, so it stays out of first paint. */
  readonly load: () => Promise<TargetModule>;
}

/** A built-in target as a build lists it: loaded, or (an older one) by identity with its loader. */
export type TargetEntry = { readonly bundle: TargetBundle } | OlderTargetSource;

/** The registry one build of `@msm/targets` answers from. */
export interface TargetRegistry {
  /** Every target's identity, current newest first, then the older ones newest first. */
  readonly choices: readonly TargetIdentity[];
  /** The newest current release target, never an older one and never a snapshot. */
  readonly defaultId: string;
  /** The loaded targets in the order of {@link choices}; a new list on every call. */
  list(): readonly TargetBundle[];
  /** The loaded bundle whose `target.id` is `id`, or `undefined`. */
  byId(id: string): TargetBundle | undefined;
  /**
   * Loads the target `id` on first use (one load however many ask); resolves at once for a
   * loaded one and to `undefined` for an id no entry has. After a failed load a later call tries
   * again.
   */
  load(id: string): Promise<TargetBundle | undefined>;
}

/** The identity fields of `target`, as a new object (folders kept by reference). */
export function identityOf(target: TargetFacts): TargetIdentity {
  const { id, mcVersion, channel, support, dataVersion, java, packFormats, folders } = target;
  return {
    id,
    mcVersion,
    channel,
    dataVersion,
    java,
    packFormats,
    folders,
    ...(support && { support }),
  };
}

/**
 * Makes the registry of one build from its entries: the current targets newest first, then the
 * older ones (`support: 'older'`) newest first, as each build lists them. The first current
 * release is the default; a build without one is a mistake, and this throws.
 *
 * @param entries - Every built-in target of the build, with unique ids.
 * @returns The registry.
 */
export function createTargetRegistry(entries: readonly TargetEntry[]): TargetRegistry {
  const choices = entries.map((entry) =>
    'bundle' in entry ? identityOf(entry.bundle.target) : entry.identity,
  );
  const loaded = new Map<string, TargetBundle>();
  const loading = new Map<string, Promise<TargetBundle>>();
  for (const entry of entries)
    if ('bundle' in entry) loaded.set(entry.bundle.target.id, entry.bundle);
  return {
    choices,
    defaultId: (
      choices.find((one) => one.channel === 'release' && one.support !== 'older') as TargetIdentity
    ).id,
    list: () => choices.flatMap((one) => loaded.get(one.id) ?? []),
    byId: (id) => loaded.get(id),
    load: async (id) => {
      const source = entries.find((entry) => 'load' in entry && entry.identity.id === id);
      if (loaded.has(id) || source === undefined || !('load' in source)) return loaded.get(id);
      const pending =
        loading.get(id) ??
        source.load().then(
          ({ target, vendored }) => {
            const bundle = { target, vendored };
            loaded.set(id, bundle);
            return bundle;
          },
          (error: unknown) => {
            loading.delete(id);
            throw error;
          },
        );
      loading.set(id, pending);
      return pending;
    },
  };
}

/**
 * The facts of `bundle`'s target without its hooks (`javaProject`, `loadJavaProject`,
 * `migrateFrom`, `migrateTo`, `convertLowered`, `loadChanges`), or `undefined`. The result is plain
 * data, so it survives `structuredClone` (and `postMessage` to a worker); a fresh object on every
 * call. The `load*` facts hooks the target packages set are not enumerable, so the spread leaves
 * them out.
 */
export function factsOf(bundle: TargetBundle | undefined): TargetFacts | undefined {
  const target = bundle?.target;
  if (target === undefined) return undefined;
  const {
    javaProject: _javaProject,
    loadJavaProject: _loadJavaProject,
    migrateFrom: _migrateFrom,
    migrateTo: _migrateTo,
    convertLowered: _convertLowered,
    loadChanges: _loadChanges,
    ...facts
  } = target;
  return structuredClone(facts);
}

/**
 * Reads and parses one vendored JSON file of `bundle` through the injected `readFile`.
 * Throws if the bundle has no such file or the bytes are not valid UTF-8 JSON.
 */
export async function readVendoredJson(
  bundle: TargetBundle,
  key: VendoredKey,
  readFile: (url: URL) => Promise<Uint8Array>,
): Promise<unknown> {
  const url = bundle.vendored[key];
  if (url === undefined) {
    throw new Error(`The target ${bundle.target.id} has no vendored file ${key}.`);
  }
  const bytes = await readFile(url);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return JSON.parse(text) as unknown;
}
