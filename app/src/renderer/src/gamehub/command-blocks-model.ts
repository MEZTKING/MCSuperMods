/**
 * The Command blocks tab's model (B743; ADR 0132): the mod's command chains (the command blocks
 * inside its buildings, the structure templates), each chain as a row of blocks with each
 * command's sentence, **Make a chain** (a new building of command blocks from a list of commands,
 * as the Command chain template makes one), **Turn into a function** (a chain's commands as a
 * function's lines) and **Give me this block** (the exact `/give` of one block, K29).
 *
 * Pure: no React, no bridge. It reads the command blocks through the structures plugin's subpath
 * `@msm/plugin-structures/command-blocks`, so it stays in the hub's own chunk.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import {
  COMMAND_BLOCK_KIND_WORDS,
  type CommandBlock,
  type CommandBlockKind,
  chainFunctionLines,
  chainTemplateData,
  commandBlockGiveLine,
  commandBlocksOf,
  commandChainsOf,
} from '@msm/plugin-structures/command-blocks';
import { commandSentence } from '../components/command-builder/sentence';
import { displayNameOf } from '../session/plain-problems';

/** The kind of a building (a structure template), where command blocks live. */
export const STRUCTURE_TEMPLATE_KIND = 'minecraft:structure_template';

/** The kind of a function. */
export const FUNCTION_KIND = 'minecraft:function';

/** The title of the list of the mod's command chains. */
export const CHAINS_GROUP_TITLE = 'Command chains';

/** The tab's sentence recommending functions. */
export const FUNCTIONS_FIRST =
  'A function does everything a chain of command blocks does: try one first. Functions are easier to change and run the same way.';

/** Why **Turn into a function**, in one sentence. */
export const TURN_INTO_FUNCTION_WHY = 'Functions are easier to change and run the same way.';

/** Every thing of the mod, in its namespaces' order. */
function elementsOf(project: Project | null): readonly Element[] {
  return project === null ? [] : project.namespaces.flatMap((namespace) => namespace.elements);
}

/** The command blocks of a building, or none when it is not one or cannot be read. */
export function commandBlocksIn(element: Element): CommandBlock[] {
  if (element.kind !== STRUCTURE_TEMPLATE_KIND) return [];
  try {
    return commandBlocksOf(element.data);
  } catch {
    return [];
  }
}

/** "1 command block" or "N command blocks". */
export function commandBlockCount(count: number): string {
  return count === 1 ? '1 command block' : `${count} command blocks`;
}

/** The list's second line of a building: how many command blocks it has, or none. */
export function chainDetail(element: Element): string | undefined {
  const count = commandBlocksIn(element).length;
  return count === 0 ? undefined : commandBlockCount(count);
}

/** One block of a chain's row, as the tab shows it. */
export interface ChainRowBlock {
  readonly block: CommandBlock;
  /** "Runs once", "Runs after the block before it", "Runs every tick". */
  readonly kindWords: string;
  /** The command's sentence, in plain words. */
  readonly sentence: string;
}

/** One chain of a building, as the tab shows it. */
export interface ModChain {
  /** Unique in the tab: `<building id>#<n>`. */
  readonly key: string;
  /** The building it is in. */
  readonly elementId: ResourceLocation;
  /** The building's name. */
  readonly name: string;
  /** Its place among the building's chains, from 0. */
  readonly index: number;
  /** Whether it starts on its own (an impulse or repeating block leads it). */
  readonly starts: boolean;
  readonly blocks: readonly ChainRowBlock[];
}

/** The sentence of one block's command, with "Does nothing yet" for an empty one. */
export function blockSentence(block: CommandBlock): string {
  if (block.error !== null) return 'Its command cannot be read.';
  if (block.command.trim() === '') return 'Has no command yet.';
  return commandSentence(block.command);
}

/** The mod's command chains, building by building (by name), chain by chain. */
export function modChains(project: Project | null): ModChain[] {
  const buildings = elementsOf(project)
    .filter((element) => element.kind === STRUCTURE_TEMPLATE_KIND)
    .map((element) => ({ element, blocks: commandBlocksIn(element) }))
    .filter((entry) => entry.blocks.length > 0)
    .sort(
      (a, b) =>
        displayNameOf(a.element).localeCompare(displayNameOf(b.element), 'en') ||
        a.element.id.localeCompare(b.element.id, 'en'),
    );
  return buildings.flatMap(({ element, blocks }) =>
    commandChainsOf(blocks).map((chain, index) => ({
      key: `${element.id}#${index}`,
      elementId: element.id,
      name: displayNameOf(element),
      index,
      starts: chain.starts,
      blocks: chain.blocks.map((block) => ({
        block,
        kindWords: COMMAND_BLOCK_KIND_WORDS[block.kind],
        sentence: blockSentence(block),
      })),
    })),
  );
}

/** The pointer of a block inside its building: its block entity's data, else the block. */
export function blockPointer(block: CommandBlock): string {
  return block.entity >= 0 ? `/block_entities/${block.entity}/nbt` : `/blocks/${block.block}`;
}

/** `base`, else `base_2` up to `base_99`: the first id the mod does not have. */
export function freeThingId(project: Project | null, base: string): ResourceLocation {
  const taken = new Set(elementsOf(project).map((element) => element.id as string));
  if (!taken.has(base)) return base as ResourceLocation;
  for (let number = 2; number < 100; number += 1) {
    const id = `${base}_${number}`;
    if (!taken.has(id)) return id as ResourceLocation;
  }
  return `${base}_${Date.now().toString(36)}` as ResourceLocation;
}

/** The namespace new things go in: the first of the mod, else `mod`. */
export function firstNamespace(project: Project | null): string {
  return project?.namespaces[0]?.name ?? 'mod';
}

/** A name as an id's last part: lower case, words joined by `_`. */
export function idPartOf(name: string, fallback: string): string {
  const part = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return part === '' ? fallback : part;
}

/** What adding one thing needs (the Studio hosts' `addElement`). */
export interface NewThing {
  readonly id: ResourceLocation;
  readonly kind: string;
  readonly data: Json;
}

/**
 * **Turn into a function**: a new function next to the building, named after it, with the
 * chain's commands as its lines in running order. A conditional block's line keeps "only if the
 * one before worked" in commands (B890: the result kept in the storage `<ns>:msm_chain`) when the
 * target's facts are given, else a comment saying so.
 */
export function functionFromChain(
  project: Project | null,
  chain: ModChain,
  facts?: TargetFacts | null,
): NewThing {
  const [namespace, path = 'chain'] = chain.elementId.split(':') as [string, string?];
  const last = path.split('/').at(-1) ?? 'chain';
  const base = `${namespace}:${last}${chain.index === 0 ? '' : `_${chain.index + 1}`}`;
  const lines = chainFunctionLines(
    { blocks: chain.blocks.map((entry) => entry.block), starts: chain.starts },
    facts === undefined || facts === null
      ? {}
      : { facts, storage: `${namespace}:${CHAIN_STORAGE_PATH}` },
  );
  return {
    id: freeThingId(project, base),
    kind: FUNCTION_KIND,
    data: { lines: lines.length === 0 ? ['# This chain had no commands.'] : lines },
  };
}

/** The storage path a chain turned into a function keeps its last result in (B890). */
export const CHAIN_STORAGE_PATH = 'msm_chain';

/** Options of **Make a chain**. */
export interface MakeChainOptions {
  readonly name: string;
  readonly commands: readonly string[];
  /** The first block runs every tick instead of once. */
  readonly repeating?: boolean;
  /** The first block is always on instead of needing redstone. */
  readonly alwaysOn?: boolean;
}

/**
 * **Make a chain**: a new building holding the commands as a row of command blocks, as the
 * Command chain template makes it (`chainTemplateData`), with its name as the id. Empty commands
 * are left out; with none, the template's own three.
 *
 * @throws When the target has no command block facts.
 */
export function makeChain(
  project: Project | null,
  facts: TargetFacts,
  options: MakeChainOptions,
): NewThing {
  const commands = options.commands
    .map((command) => command.trim().replace(/^\/+/, ''))
    .filter((command) => command !== '');
  const namespace = firstNamespace(project);
  const id = freeThingId(project, `${namespace}:${idPartOf(options.name, 'command_chain')}`);
  const data = chainTemplateData(commands.length === 0 ? ['say Hello'] : commands, facts, {
    ...(options.repeating === true ? { repeating: true } : {}),
    ...(options.alwaysOn === true ? { alwaysOn: true } : {}),
  });
  return { id, kind: STRUCTURE_TEMPLATE_KIND, data: data as unknown as Json };
}

/** **Give me this block**: the exact `/give` of one block (K29), with its leading `/`. */
export function giveLineOf(
  block: Pick<CommandBlock, 'kind' | 'command' | 'auto' | 'conditional'>,
  facts: TargetFacts,
): string | null {
  try {
    return `/${commandBlockGiveLine(block, facts)}`;
  } catch {
    return null;
  }
}

/** The words of a kind of command block, for a picker. */
export const KIND_CHOICES: readonly { value: CommandBlockKind; words: string }[] = Object.freeze([
  { value: 'impulse', words: 'Runs once (impulse)' },
  { value: 'chain', words: 'Runs after the block before it (chain)' },
  { value: 'repeating', words: 'Runs every tick (repeating)' },
]);
