/**
 * Which routes a mod can be published by (ADR 0152 D3): the Fabric mod, the NeoForge mod (ADR 0159
 * D6), the data pack, the resource pack and the Paper plugin, each one Modrinth version, with its loaders, game version,
 * file names and, when a route is not offered, the reason in words. Pure: what the mod holds is
 * read through an injected lowering, the facts from the target.
 *
 * @packageDocumentation
 */

import { isPaperOnlyFile, type Project } from '@msm/core';
import { type ProjectLoader, projectLoaders } from '@msm/core/loaders';
import { MODRINTH_ROUTE_FACTS, type PublishRoute } from '@msm/interop';
import type { Element, OutputLayer, Target } from '@msm/plugin-api';

/** Lowers one element through its kind (as `studios/export-state.ts` `LowerElement`). */
export type LowerElement = (
  element: Element,
) => readonly { readonly layer: OutputLayer; readonly path?: string }[];

/** The routes in the order the dialog lists them. */
export const PUBLISH_ROUTES: readonly PublishRoute[] = [
  'fabric-mod',
  'neoforge-mod',
  'data-pack',
  'resource-pack',
  'paper-plugin',
];

/** Each route's name in words. */
export const ROUTE_NAMES: Readonly<Record<PublishRoute, string>> = {
  'fabric-mod': 'Fabric mod',
  'neoforge-mod': 'NeoForge mod',
  'data-pack': 'Data pack',
  'resource-pack': 'Resource pack',
  'paper-plugin': 'Paper plugin',
};

/** Kinds that say nothing about what a route carries: every pack and jar gets them. */
const FRAME_KINDS: ReadonlySet<string> = new Set(['minecraft:pack_mcmeta', 'msm:mod']);

/** What the mod holds, as the routes see it. */
export interface RouteContent {
  /** Something a vanilla data pack holds. */
  readonly dataPack: boolean;
  /** Pictures, sounds, models or words (a resource pack's files). */
  readonly resourcePack: boolean;
  /** Blocks, items, mobs or other things only the Fabric mod carries. */
  readonly modOnly: boolean;
  /** The mod loaders the mod is made for (`msm.loaders`); Fabric's when absent. */
  readonly loaders?: readonly ProjectLoader[];
}

/**
 * What `project` holds by the layers its elements lower to. Pack settings and the mod's own
 * settings (`msm:mod`, which a publish may add) count for nothing; a game's Paper settings are not
 * mod-only. An element that fails to lower counts for every pack, so its errors still show when
 * the route is built.
 *
 * @param lower - Lowers one element on the target the mod is built for.
 */
export function routeContentOf(project: Project, lower: LowerElement): RouteContent {
  let dataPack = false;
  let resourcePack = project.namespaces.some((namespace) => namespace.assets.length > 0);
  let modOnly = false;
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (FRAME_KINDS.has(element.kind)) continue;
      let files: ReturnType<LowerElement>;
      try {
        files = lower(element);
      } catch {
        dataPack = true;
        resourcePack = true;
        continue;
      }
      for (const file of files) {
        if (file.layer === 'datapack') dataPack = true;
        else if (file.layer === 'resourcepack') resourcePack = true;
        else if (!isPaperOnlyFile({ layer: 'msm', path: file.path ?? '' })) modOnly = true;
      }
    }
  }
  return { dataPack, resourcePack, modOnly, loaders: projectLoaders(project.settings ?? {}) };
}

/** One route as the dialog offers it. */
export interface RouteOption {
  readonly route: PublishRoute;
  readonly name: string;
  /** Whether the route can be ticked. */
  readonly offered: boolean;
  /** Whether it starts ticked (ADR 0152 vetoable default 1: by what the mod holds). */
  readonly ticked: boolean;
  /** Why it is not offered, or a word about it when it is; `null` when there is nothing to say. */
  readonly note: string | null;
  /** Modrinth's loader names (MCSuperMods' own route table). */
  readonly loaders: readonly string[];
  /** Modrinth's game version names: the target's `mcVersion`. */
  readonly gameVersions: readonly string[];
}

/** Says a data pack leaves out what only the Fabric mod carries. */
export const DATA_PACK_LEAVES_OUT =
  'Your mod has blocks, items or other things only the Fabric mod carries; the data pack leaves them out.';

/**
 * The routes for a mod holding `content`, built for `target` (D3). The Fabric mod is always
 * offered, ticked when the mod is made for Fabric; the NeoForge mod when the target has a NeoForge
 * build, ticked when the mod is made for NeoForge (ADR 0159 D6); the data pack when the mod has data a data pack holds; the resource pack when the mod
 * has only pictures, sounds, models and words; the Paper plugin when the target has Paper facts
 * (the Paper exporter's own check then says what a server cannot run).
 */
export function publishRoutes(content: RouteContent, target: Target): RouteOption[] {
  const resourceOnly = content.resourcePack && !content.dataPack && !content.modOnly;
  const loaders = content.loaders ?? ['fabric'];
  const option = (
    route: PublishRoute,
    offered: boolean,
    ticked: boolean,
    note: string | null,
  ): RouteOption => ({
    route,
    name: ROUTE_NAMES[route],
    offered,
    ticked: offered && ticked,
    note,
    loaders: [...MODRINTH_ROUTE_FACTS[route].loaders],
    gameVersions: [target.mcVersion],
  });
  return [
    option('fabric-mod', true, !resourceOnly && loaders.includes('fabric'), null),
    option(
      'neoforge-mod',
      target.neoforge !== undefined,
      !resourceOnly && loaders.includes('neoforge'),
      target.neoforge === undefined
        ? `NeoForge has no build for Minecraft ${target.mcVersion} yet.`
        : target.neoforge === 'beta'
          ? "Made with NeoForge's test build."
          : null,
    ),
    option(
      'data-pack',
      content.dataPack,
      !content.modOnly,
      !content.dataPack
        ? 'Your mod has no recipes, loot tables, tags, functions or other data for a data pack.'
        : content.modOnly
          ? DATA_PACK_LEAVES_OUT
          : null,
    ),
    option(
      'resource-pack',
      resourceOnly,
      true,
      resourceOnly
        ? null
        : content.resourcePack
          ? 'Your mod holds more than pictures, sounds, models and words, so the Fabric mod or the data pack carries its looks.'
          : 'Your mod has no pictures, sounds, models or words of its own.',
    ),
    option(
      'paper-plugin',
      target.paper !== undefined,
      false,
      target.paper === undefined
        ? `Paper has no server for Minecraft ${target.mcVersion} yet.`
        : null,
    ),
  ];
}

/** A file name's version part: characters a file name on Modrinth may hold. */
function nameSafe(text: string): string {
  return text.replace(/[^A-Za-z0-9._+-]+/g, '_');
}

/**
 * The name of a route's file (D3): `<mod id>-<version>.jar`, `+neoforge.jar` (ADR 0159 D6, as the
 * jars of a mod for both loaders are named), `-data-pack.zip`,
 * `-resource-pack.zip` (also the data pack's second file) and `-paper.jar`.
 */
export function publishFileName(
  route: PublishRoute | 'data-pack-resources',
  modId: string,
  version: string,
): string {
  const base = `${nameSafe(modId)}-${nameSafe(version)}`;
  if (route === 'fabric-mod') return `${base}.jar`;
  if (route === 'neoforge-mod') return `${base}+neoforge.jar`;
  if (route === 'data-pack') return `${base}-data-pack.zip`;
  if (route === 'paper-plugin') return `${base}-paper.jar`;
  return `${base}-resource-pack.zip`;
}
