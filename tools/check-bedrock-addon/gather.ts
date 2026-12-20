/**
 * What the tool exports: a project's elements and assets gathered into the Bedrock exporter's
 * input on one built-in target, the way the app's gatherer will (B1312): each element through its
 * kind's `lowerBedrock` with its Bedrock identifier and the project's picture names, the target's
 * add-on facts and measured tables, and a `.mcstructure` writer over `@msm/interop`'s (B1311's
 * adapter in main does the same).
 *
 * The pack's own metadata (`msm:mod` and `pack.mcmeta`, kinds with neither `lowerBedrock` nor
 * `bedrockLeftOut` by B1302's choice) is not given to the exporter: the manifests are the
 * add-on's metadata. Those elements are listed in {@link GatheredProject.skipped}. Every other
 * kind without either hook is given as left out, and the exporter says its default sentence.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import {
  type BedrockAddonElement,
  type BedrockAddonInput,
  type BedrockAddonOutput,
  type BedrockAddonRecord,
  bedrockIdentifier,
  bedrockPictureName,
  picturePath,
} from '@msm/exporters/bedrock-addon';
import { javaToMcstructure, writeMcstructure } from '@msm/interop';
import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockStructureJob,
  Element,
  Target,
  TargetFacts,
} from '@msm/plugin-api';
import { type TargetBundle, targetById, targetFacts } from '@msm/targets';
import { builtInPlugins } from '../../app/src/renderer/src/plugins/built-in.ts';

/** One project as the tool sees it: its elements and its assets by project path. */
export interface ProjectContent {
  name: string;
  description: string;
  elements: readonly Element[];
  /** Pictures, sounds and other files by their project path (`assets/<ns>/...`). */
  assets: readonly { path: string; bytes: Uint8Array }[];
}

/** A target's add-on facts and tables, loaded once. */
export interface TargetAddon {
  bundle: TargetBundle;
  target: Target;
  facts: BedrockAddonFacts;
  targetFacts: TargetFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  paletteVersion: number;
  /** Each Minecraft block's default state, `name[key=value,...]`, for the structure writer. */
  defaults: Map<string, string>;
}

const loaded = new Map<string, Promise<TargetAddon>>();

/** The add-on facts, tables and block defaults of a built-in target. */
export function targetAddon(targetId: string): Promise<TargetAddon> {
  let pending = loaded.get(targetId);
  if (pending === undefined) {
    pending = loadTargetAddon(targetId);
    loaded.set(targetId, pending);
  }
  return pending;
}

async function loadTargetAddon(targetId: string): Promise<TargetAddon> {
  const bundle = targetById(targetId);
  if (bundle === undefined) throw new Error(`Unknown target ${targetId}.`);
  const { target } = bundle;
  if (target.loadBedrockAddonFacts === undefined || target.loadConversionFacts === undefined) {
    throw new Error(`The target ${targetId} has no Bedrock facts.`);
  }
  const conversion = await target.loadConversionFacts();
  const itemTables = await conversion.bedrock.loadItemTables?.();
  if (itemTables === undefined) throw new Error(`The target ${targetId} has no item tables.`);
  const states = JSON.parse(await readFile(bundle.vendored.mcmetaBlocks, 'utf8')) as Record<
    string,
    [unknown, Record<string, string>]
  >;
  const defaults = new Map<string, string>();
  for (const [name, [, values]] of Object.entries(states)) {
    const id = name.includes(':') ? name : `minecraft:${name}`;
    const keys = Object.keys(values).sort();
    defaults.set(
      id,
      keys.length === 0 ? id : `${id}[${keys.map((key) => `${key}=${values[key]}`).join(',')}]`,
    );
  }
  return {
    bundle,
    target,
    facts: await target.loadBedrockAddonFacts(),
    targetFacts: targetFacts(targetId) as TargetFacts,
    blockTables: await conversion.bedrock.loadBlockTables(),
    itemTables,
    paletteVersion: conversion.bedrock.paletteVersion,
    defaults,
  };
}

/** The kinds that are the pack's own metadata, never given to the exporter. */
export const PACK_METADATA_KINDS: readonly string[] = ['minecraft:pack_mcmeta', 'msm:mod'];

let registry: ElementKindRegistry | undefined;

/** The built-in plugins' kinds, as the app registers them. */
export function kindRegistry(): ElementKindRegistry {
  if (registry === undefined) {
    registry = new ElementKindRegistry();
    for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
  }
  return registry;
}

/**
 * A structure job as a `.mcstructure`'s bytes: the job's Java states through the target's
 * measured tables (`javaToMcstructure`) and `@msm/interop`'s writer with the paired palette
 * version, as main's adapter writes it.
 */
export function mcstructureWriter(addon: TargetAddon): (job: BedrockStructureJob) => Uint8Array {
  return (job) => {
    const [sx, sy, sz] = job.size;
    const blocks: number[] = [];
    for (let x = 0; x < sx; x++) {
      for (let y = 0; y < sy; y++) {
        for (let z = 0; z < sz; z++) {
          const index = job.blocks[(x * sy + y) * sz + z] ?? -1;
          if (index >= 0) blocks.push(x, y, z, index);
        }
      }
    }
    const written = javaToMcstructure(
      {
        size: [sx, sy, sz],
        palette: [...job.palette],
        blocks: Int32Array.from(blocks),
        blockEntities: [],
        entities: [],
      },
      { tables: addon.blockTables, defaults: addon.defaults, paletteVersion: addon.paletteVersion },
    );
    return writeMcstructure(written.structure, { paletteVersion: addon.paletteVersion });
  };
}

/** What {@link gather} gives: the exporter's input and the elements not given to it. */
export interface GatheredProject {
  input: BedrockAddonInput;
  /** Elements whose kind has no Bedrock hook at all (the pack's metadata), by id. */
  skipped: readonly { id: string; kind: string }[];
}

/**
 * Fixed UUIDs for checks, so the bytes do not change between runs (the app keeps a record);
 * the same as the exporter's tests use, so the sample's goldens match.
 */
export const CHECK_UUIDS: BedrockAddonRecord['uuids'] = {
  behaviour: '11111111-1111-4111-8111-111111111111',
  behaviourData: '22222222-2222-4222-8222-222222222222',
  resources: '33333333-3333-4333-8333-333333333333',
  resourcesModule: '44444444-4444-4444-8444-444444444444',
};

/** Options of {@link gather}. */
export interface GatherOptions {
  output?: BedrockAddonOutput;
  msmVersion?: string;
  record?: BedrockAddonRecord;
  /**
   * The UUIDs the add-on takes instead of {@link CHECK_UUIDS}: the server check (`--server`)
   * puts several add-ons in one world, so each needs its own.
   */
  uuids?: BedrockAddonRecord['uuids'];
}

/** A project's elements through their kinds' Bedrock lowerings, as the exporter's input. */
export async function gather(
  project: ProjectContent,
  addon: TargetAddon,
  options: GatherOptions = {},
): Promise<GatheredProject> {
  const kinds = kindRegistry();
  const { facts } = addon;
  const assetPaths = new Set(project.assets.map((asset) => asset.path));
  const pictureOf = (java: string): string | undefined => {
    const path = picturePath(java);
    if (path.startsWith('assets/minecraft/') || !assetPaths.has(path)) return undefined;
    return bedrockPictureName(path, facts.identifiers);
  };
  const elements: BedrockAddonElement[] = [];
  const skipped: { id: string; kind: string }[] = [];
  for (const element of project.elements) {
    if (PACK_METADATA_KINDS.includes(element.kind)) {
      skipped.push({ id: element.id, kind: element.kind });
      continue;
    }
    const kind = kinds.get(element.kind);
    const ref = { id: element.id, kind: element.kind };
    if (kind?.lowerBedrock === undefined) {
      elements.push({
        element: ref,
        ...(kind?.bedrockLeftOut !== undefined ? { leftOut: kind.bedrockLeftOut } : {}),
      });
      continue;
    }
    const lowering = await kind.lowerBedrock(element, {
      facts,
      target: addon.targetFacts,
      bedrockId: bedrockIdentifier(element.id, facts.identifiers).id,
      pictureOf,
      projectElement: (otherKind, id) =>
        project.elements.find((other) => other.kind === otherKind && other.id === id),
    });
    elements.push({ element: ref, lowering });
  }
  const packPicture = project.assets.find((asset) => /^assets\/[^/]+\/pack\.png$/.test(asset.path));
  return {
    input: {
      facts,
      target: addon.targetFacts,
      blockTables: addon.blockTables,
      itemTables: addon.itemTables,
      projectName: project.name,
      description: project.description,
      msmVersion: options.msmVersion ?? '0.0.0',
      elements,
      assets: project.assets,
      output: options.output ?? 'mcaddon',
      uuids: options.uuids ?? CHECK_UUIDS,
      writeMcstructure: mcstructureWriter(addon),
      ...(packPicture !== undefined ? { packPicture: packPicture.bytes } : {}),
      ...(options.record !== undefined ? { record: options.record } : {}),
    },
    skipped,
  };
}
