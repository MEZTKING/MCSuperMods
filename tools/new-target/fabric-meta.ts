/**
 * Drafts of the facts that come from upstream services (B810 V20, kind "U"): Fabric Loader from
 * Fabric's meta service, Fabric API from Modrinth (the newest build whose own Minecraft versions
 * name the pinned version, ADR 0136 F7; Fabric's Maven only when Modrinth cannot be read), Loom
 * from Fabric's Maven, Java from Mojang's version JSON, and the `fabric.mod.json` range by the
 * rule the targets use. Every value is a draft marked "(verify at implementation)" until a
 * person records it in `CHANGES.md`; a value that could not be read is said so, and the run
 * goes on.
 *
 * @packageDocumentation
 */

import { readNeoForgeFact, TARGET_NEOFORGE_KEYS } from '../check-deps/index.ts';
import { releaseLine } from './derive.ts';
import { type FetchText, javaVersionOf, type Manifest } from './upstream.ts';

export const FABRIC_META = 'https://meta.fabricmc.net/v2';
export const FABRIC_MAVEN = 'https://maven.fabricmc.net/net/fabricmc';
export const FABRIC_API_METADATA = `${FABRIC_MAVEN}/fabric-api/fabric-api/maven-metadata.xml`;
export const LOOM_METADATA = `${FABRIC_MAVEN}/fabric-loom/maven-metadata.xml`;
/**
 * The Gradle plugin marker of `net.fabricmc.fabric-loom-remap`, the Loom that remaps an
 * obfuscated game with Mojang's mappings: what an older target's runtime builds with (ADR 0158
 * A7, the spike's OQ10), drafted from here for `--older`.
 */
export const LOOM_REMAP_PLUGIN = 'net.fabricmc.fabric-loom-remap';
export const LOOM_REMAP_METADATA = `${FABRIC_MAVEN}/fabric-loom-remap/${LOOM_REMAP_PLUGIN}.gradle.plugin/maven-metadata.xml`;
/** Modrinth's API (one GET for the Fabric API builds of a version). */
export const MODRINTH_API = 'https://api.modrinth.com/v2';

/** The Modrinth request for the Fabric API builds that name `version` among their game versions. */
export function fabricApiModrinthUrl(version: string): string {
  return `${MODRINTH_API}/project/fabric-api/version?game_versions=${encodeURIComponent(JSON.stringify([version]))}&loaders=${encodeURIComponent(JSON.stringify(['fabric']))}`;
}

/** One drafted value: what it is, where it came from, or why it could not be read. */
export interface DraftValue {
  value?: string;
  source: string;
  problem?: string;
  /** A second-best reading, said beside the value (the Maven fallback of Fabric API). */
  note?: string;
}

/** The drafts for one Minecraft version. */
export interface UpstreamDraft {
  version: string;
  loader: DraftValue;
  api: DraftValue;
  loom: DraftValue;
  java: DraftValue;
  minecraftDependency: DraftValue;
}

/** Compares dotted numbers (`0.165.10` after `0.165.4`); a part that is not a number sorts first. */
export function compareDotted(a: string, b: string): number {
  const x = a.split('.');
  const y = b.split('.');
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = Number(x[i] ?? 0);
    const q = Number(y[i] ?? 0);
    const pn = Number.isFinite(p) ? p : -1;
    const qn = Number.isFinite(q) ? q : -1;
    if (pn !== qn) return pn - qn;
  }
  return 0;
}

/** The `<version>` entries of a Maven `maven-metadata.xml`. */
export function mavenVersions(xml: string): string[] {
  return [...xml.matchAll(/<version>\s*([^<\s]+)\s*<\/version>/g)].map((m) => m[1] as string);
}

/** The newest Fabric API build for a release line (`0.165.4+26.4` for `26.4`). */
export function newestFabricApi(versions: readonly string[], line: string): string | undefined {
  const suffix = `+${line}`;
  return versions
    .filter((v) => v.endsWith(suffix) && /^[0-9.]+$/.test(v.slice(0, -suffix.length)))
    .sort((a, b) => compareDotted(a.slice(0, -suffix.length), b.slice(0, -suffix.length)))
    .at(-1);
}

/** One Modrinth version, as far as the draft reads it. */
interface ModrinthVersion {
  id: string;
  version_number: string;
  game_versions: string[];
  date_published: string;
}

/**
 * The newest Fabric API build Modrinth lists for `version`: among the answer's builds whose own
 * `game_versions` name `version` (the answer is filtered again here, never trusted), the one
 * published last, then the highest number. `undefined` when none names it; throws when the
 * answer is not a list of versions.
 */
export function newestModrinthFabricApi(
  json: unknown,
  version: string,
): { number: string; id: string } | undefined {
  if (!Array.isArray(json)) throw new Error('the Modrinth answer is not a list of versions');
  const builds = json.filter(
    (v): v is ModrinthVersion =>
      typeof v === 'object' &&
      v !== null &&
      typeof (v as ModrinthVersion).id === 'string' &&
      typeof (v as ModrinthVersion).version_number === 'string' &&
      typeof (v as ModrinthVersion).date_published === 'string' &&
      Array.isArray((v as ModrinthVersion).game_versions) &&
      (v as ModrinthVersion).game_versions.includes(version),
  );
  const number = (v: ModrinthVersion) => v.version_number.split('+')[0] as string;
  const best = builds
    .sort(
      (a, b) =>
        (a.date_published < b.date_published ? -1 : a.date_published > b.date_published ? 1 : 0) ||
        compareDotted(number(a), number(b)),
    )
    .at(-1);
  return best === undefined ? undefined : { number: best.version_number, id: best.id };
}

/**
 * The Fabric API draft: Modrinth's newest build for `version` (F7); Fabric's Maven newest
 * `+<line>` build only when Modrinth cannot be read, with a note that it is right only for the
 * newest version of the line.
 */
export async function draftFabricApi(version: string, fetcher: FetchText): Promise<DraftValue> {
  const url = fabricApiModrinthUrl(version);
  let answer: unknown;
  try {
    answer = JSON.parse(await fetcher(url));
  } catch (error) {
    const reason = (error as Error).message;
    const fallback = await attempt(FABRIC_API_METADATA, async () =>
      newestFabricApi(mavenVersions(await fetcher(FABRIC_API_METADATA)), releaseLine(version)),
    );
    const note = `Modrinth could not be read (${reason}); this is the newest +${releaseLine(version)} build on Fabric's Maven, right only for the newest version of the line (verify at implementation)`;
    return { ...fallback, source: `${FABRIC_API_METADATA} (fallback)`, note };
  }
  return attempt(`${url} (\`game_versions\` names ${version})`, async () => {
    const best = newestModrinthFabricApi(answer, version);
    return best?.number;
  });
}

/** The newest Loom release (no `-alpha`, `-beta` or `-SNAPSHOT`). */
export function newestLoom(versions: readonly string[]): string | undefined {
  return versions
    .filter((v) => /^[0-9]+\.[0-9]+\.[0-9]+$/.test(v))
    .sort(compareDotted)
    .at(-1);
}

/** The newest Fabric Loader Fabric's meta lists for a game version, stable ones first. */
export function newestLoader(json: unknown): string | undefined {
  if (!Array.isArray(json)) return undefined;
  const loaders = json
    .map((entry) => (entry as { loader?: { version?: unknown; stable?: unknown } }).loader)
    .filter((l): l is { version: string; stable?: unknown } => typeof l?.version === 'string');
  return (loaders.find((l) => l.stable === true) ?? loaders[0])?.version;
}

/**
 * The `fabric.mod.json` `minecraft` range by the targets' rule: `~<line>` for a release; for a
 * test version, which Fabric Loader reads as an alpha of the line, `>=<line>- <next>-` (ADR 0037
 * Status), which also admits the release.
 */
export function minecraftDependency(version: string): string {
  const line = releaseLine(version);
  if (line === version) return `~${line}`;
  const parts = line.split('.');
  const last = Number(parts.at(-1));
  const next = [...parts.slice(0, -1), String(Number.isFinite(last) ? last + 1 : 0)].join('.');
  return `>=${line}- <${next}-`;
}

async function attempt(
  source: string,
  read: () => Promise<string | undefined>,
): Promise<DraftValue> {
  try {
    const value = await read();
    return value === undefined ? { source, problem: 'not listed' } : { value, source };
  } catch (error) {
    return { source, problem: (error as Error).message };
  }
}

/** Reads every upstream draft for `version`; a failure is recorded on its value, never thrown. */
export async function draftUpstream(
  version: string,
  fetcher: FetchText,
  manifest: Manifest | undefined,
  options: { loom?: 'remap' } = {},
): Promise<UpstreamDraft> {
  const loomUrl = options.loom === 'remap' ? LOOM_REMAP_METADATA : LOOM_METADATA;
  const loaderUrl = `${FABRIC_META}/versions/loader/${encodeURIComponent(version)}`;
  return {
    version,
    loader: await attempt(loaderUrl, async () =>
      newestLoader(JSON.parse(await fetcher(loaderUrl))),
    ),
    api: await draftFabricApi(version, fetcher),
    loom: await attempt(loomUrl, async () => newestLoom(mavenVersions(await fetcher(loomUrl)))),
    java: await attempt("Mojang's version JSON (`javaVersion.majorVersion`)", async () => {
      if (manifest === undefined) throw new Error("Mojang's version manifest could not be read");
      const major = await javaVersionOf(manifest, version, fetcher);
      return major === undefined ? undefined : String(major);
    }),
    minecraftDependency: {
      value: minecraftDependency(version),
      source: "the targets' rule (`~<line>` for a release, `>=<line>- <next>-` for a test version)",
    },
  };
}

/**
 * The line's NeoForge facts as the runtime's properties carry them (ADR 0159 D1, B1408): each key
 * `tools/check-deps` check 6 compares with `src/neoforge-facts.ts` (`TARGET_NEOFORGE_KEYS`), with
 * the value read from the facts' source (blank when a member could not be read).
 */
export type NeoForgeKeys = Readonly<Partial<Record<NeoForgePropertyKey, string>>>;

/** A NeoForge key of `engine-mod/versions/<line>.properties`. */
export type NeoForgePropertyKey = (typeof TARGET_NEOFORGE_KEYS)[number][1];

/** The NeoForge keys from a target's `src/neoforge-facts.ts` source, as check 6 reads them. */
export function neoforgeKeysOf(source: string): NeoForgeKeys {
  const keys: Partial<Record<NeoForgePropertyKey, string>> = {};
  for (const [member, key] of TARGET_NEOFORGE_KEYS) {
    const value = readNeoForgeFact(source, member);
    if (value !== undefined) keys[key] = value;
  }
  return keys;
}

/**
 * The draft of `engine-mod/versions/<line>.properties`; `line` is the target's line (a patch
 * release is on its line's file), the version's own release line when left out. With
 * `options.neoforge`, the line's NeoForge facts (a re-pin keeps its pin, ADR 0159 F11) fill the
 * NeoForge keys; without them the keys are blank, as for a new target, whose copy leaves the
 * NeoForge facts out.
 */
export function propertiesDraft(
  draft: UpstreamDraft,
  date: string,
  line?: string,
  options: { loom?: 'remap'; neoforge?: NeoForgeKeys } = {},
): string {
  const value = (d: DraftValue) => d.value ?? '';
  line ??= releaseLine(draft.version);
  return [
    `# Draft for \`./gradlew build -Pmc=${line}\`, written by tools/new-target on ${date}.`,
    '# Every value is a draft (verify at implementation): check each one, record it with its date',
    `# and source in CHANGES.md, then copy this file to engine-mod/versions/${line}.properties.`,
    ...[draft.loader, draft.api, draft.loom]
      .filter((d) => d.problem !== undefined)
      .map((d) => `# Not read: ${d.source}: ${d.problem}`),
    ...[draft.loader, draft.api, draft.loom]
      .filter((d) => d.note !== undefined)
      .map((d) => `# ${d.note}`),
    `minecraft_version=${draft.version}`,
    `loader_version=${value(draft.loader)}`,
    `fabric_api_version=${value(draft.api)}`,
    `loom_version=${value(draft.loom)}`,
    ...(options.loom === 'remap'
      ? [
          '# An older version: the remapping Loom and the Java release of the game (ADR 0158 A7).',
          `loom_plugin=${LOOM_REMAP_PLUGIN}`,
          `java_release=${value(draft.java)}`,
        ]
      : []),
    '# GeckoLib is not looked up here: Modrinth lists a build some days after a release and none',
    '# for test versions; leave both blank until one exists (verify at implementation).',
    'geckolib_version=',
    'geckolib_modrinth_version_id=',
    '# fabric.mod.json "minecraft" range (verify at implementation)',
    `minecraft_dependency=${value(draft.minecraftDependency)}`,
    ...(options.neoforge === undefined
      ? [
          '# NeoForge (ADR 0159 D1): this line has no NeoForge facts, so the keys stay blank until',
          '# src/neoforge-facts.ts names a build (tools/check-deps check 6 compares the two).',
        ]
      : [
          "# NeoForge (ADR 0159 D1): from this line's src/neoforge-facts.ts, which tools/check-deps",
          '# check 6 compares with these keys; a new pin changes both (verify at implementation).',
        ]),
    ...TARGET_NEOFORGE_KEYS.map(([, key]) => `${key}=${options.neoforge?.[key] ?? ''}`),
    '',
  ].join('\n');
}
