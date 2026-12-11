/**
 * What Export for Bedrock loads in main (ADR 0155 D8; B1311): a target's add-on facts, its
 * measured block and item tables and its blocks' default states, read once a target through the
 * target's hooks and kept; and the adapter that turns the exporter's structure jobs into
 * `.mcstructure` bytes over `@msm/interop`'s writer (the exporters never depend on
 * `@msm/interop`, so main passes the writer in).
 *
 * @packageDocumentation
 */

import { type BedrockDefaultStates, javaToMcstructure, writeMcstructure } from '@msm/interop';
import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockStructureJob,
  Target,
} from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { createTargetsService } from '../platform/targets';

/** A target's Bedrock ground: everything the assembler is given beside the project. */
export interface BedrockGround {
  target: Target;
  facts: BedrockAddonFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  /** The paired Bedrock version's palette `version` (`BedrockFacts.paletteVersion`). */
  paletteVersion: number;
  /** Each block's default state with every property, for the structure writer. */
  defaults: BedrockDefaultStates;
}

/** The vendored `blocks.json`: each block's properties and default values, by short name. */
type VendoredBlockStates = Record<string, [unknown, Record<string, string>]>;

/** Each block's default state as a state string with every property (`DefaultStates`' form). */
export function defaultStatesOf(states: VendoredBlockStates): BedrockDefaultStates {
  const map = new Map<string, string>();
  for (const [name, entry] of Object.entries(states)) {
    const defaults = Array.isArray(entry) ? (entry[1] ?? {}) : {};
    const id = name.includes(':') ? name : `minecraft:${name}`;
    const keys = Object.keys(defaults).sort();
    map.set(
      id,
      keys.length === 0 ? id : `${id}[${keys.map((key) => `${key}=${defaults[key]}`).join(',')}]`,
    );
  }
  return map;
}

/** Reads a target's vendored blocks' default states (gzipped in the built app). */
async function readDefaults(targetId: string): Promise<BedrockDefaultStates> {
  const bytes = await createTargetsService().readVendored(targetId, 'mcmetaBlocks');
  return defaultStatesOf(JSON.parse(new TextDecoder().decode(bytes)) as VendoredBlockStates);
}

/** Loads a target's ground, or `null` when the target has no Bedrock facts. */
export async function loadGround(targetId: string): Promise<BedrockGround | null> {
  const target = targetById(targetId)?.target;
  const loadFacts = target?.loadBedrockAddonFacts;
  const loadConversion = target?.loadConversionFacts;
  if (target === undefined || loadFacts === undefined || loadConversion === undefined) return null;
  const [facts, conversion] = await Promise.all([loadFacts(), loadConversion()]);
  const loadItems = conversion.bedrock.loadItemTables;
  if (loadItems === undefined) return null;
  const [blockTables, itemTables, defaults] = await Promise.all([
    conversion.bedrock.loadBlockTables(),
    loadItems(),
    readDefaults(targetId),
  ]);
  return {
    target,
    facts,
    blockTables,
    itemTables,
    paletteVersion: conversion.bedrock.paletteVersion,
    defaults,
  };
}

/**
 * {@link loadGround}, once a target (a failed load is tried again next time).
 *
 * @param load - The loader; tests pass their own.
 */
export function groundCache(
  load: (targetId: string) => Promise<BedrockGround | null> = loadGround,
): (targetId: string) => Promise<BedrockGround | null> {
  const known = new Map<string, Promise<BedrockGround | null>>();
  return (targetId) => {
    let ground = known.get(targetId);
    if (ground === undefined) {
      ground = load(targetId);
      known.set(targetId, ground);
      ground.then(
        (value) => {
          if (value === null) known.delete(targetId);
        },
        () => known.delete(targetId),
      );
    }
    return ground;
  };
}

/** The Java air a structure job may hold; it is the writer's fill, so it is not listed. */
const AIR = new Set(['minecraft:air', 'air']);

/** The block of a Java state. */
function blockOf(state: string): string {
  const open = state.indexOf('[');
  return (open < 0 ? state : state.slice(0, open)).trim();
}

/**
 * The structure writer the assembler is given (`BedrockAddonInput.writeMcstructure`): a job's
 * Java blocks through the measured tables (`javaToMcstructure`) into a `.mcstructure` of the
 * paired Bedrock version (`writeMcstructure`). A position the job holds nothing at (a structure
 * void, -1) stays nothing in both layers. The changes the conversion names are the structures
 * part's to say (it names each block that becomes air or another block before the job reaches
 * here), and block-entity contents are named by the plugin, so they are not said again.
 */
export function mcstructureWriter(
  ground: Pick<BedrockGround, 'blockTables' | 'paletteVersion' | 'defaults'>,
): (job: BedrockStructureJob) => Uint8Array {
  return (job) => {
    const [sx, sy, sz] = job.size;
    const count = sx * sy * sz;
    if (job.blocks.length !== count) {
      throw new Error('A structure job holds a different number of positions than its size.');
    }
    const listed: number[] = [];
    const voids: number[] = [];
    for (let x = 0; x < sx; x++) {
      for (let y = 0; y < sy; y++) {
        for (let z = 0; z < sz; z++) {
          const at = (x * sy + y) * sz + z;
          const index = job.blocks[at] as number;
          if (index < 0) {
            voids.push(at);
            continue;
          }
          const state = job.palette[index];
          if (state === undefined) {
            throw new Error('A structure job names a palette entry it does not have.');
          }
          if (!AIR.has(blockOf(state))) listed.push(x, y, z, index);
        }
      }
    }
    const { structure } = javaToMcstructure(
      {
        size: [sx, sy, sz],
        palette: [...job.palette],
        blocks: Int32Array.from(listed),
        blockEntities: [],
        entities: [],
      },
      {
        tables: ground.blockTables,
        defaults: ground.defaults,
        paletteVersion: ground.paletteVersion,
      },
    );
    for (const at of voids) {
      structure.layers[0][at] = -1;
      structure.layers[1][at] = -1;
      structure.blockEntities.delete(at);
    }
    return writeMcstructure(structure, { paletteVersion: ground.paletteVersion });
  };
}
