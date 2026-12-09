/**
 * Test helpers for the working screens (B1165): an area with a world, the hotbar and a
 * {@link ScreenInventories} over them, the target's measured facts, the project's lowered files
 * and, where the Loom cache holds a client jar, vanilla's recipes and item tags read from it at
 * test time (never kept). The B1156 spike's results (`docs/reference/spikes/b1156/results/`) are
 * read as data.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Json, Target } from '@msm/plugin-api';
import type { DataLookup, ScreenHost, SimFiles, SimLog } from '../../src/index.js';
import {
  fromPreviewFacts,
  normaliseId,
  ScreenInventories,
  SimInventory,
  SimWorld,
} from '../../src/index.js';
import { loomJars, readJarData } from '../loot/vanilla-jar.js';
import { REPO_ROOT } from '../lower-fixture.js';

/** The spike's results folder for a target (`mc-<major.minor>`). */
export function spikeResult<T>(target: Target, file: string): T {
  const folder = `mc-${target.mcVersion.split('-')[0]}`;
  return JSON.parse(
    readFileSync(join(REPO_ROOT, 'docs/reference/spikes/b1156/results', folder, file), 'utf8'),
  ) as T;
}

/** Vanilla's recipes and item tags from the Loom cache's jar of the target's version, if any. */
export function vanillaFromJar(
  target: Target,
): { recipes: Record<string, Json>; data: DataLookup } | undefined {
  const jar = loomJars().find((one) => one.version === target.mcVersion);
  if (jar === undefined) return undefined;
  const files = readJarData(jar.path, ['recipe', 'tags/item']);
  const recipes: Record<string, Json> = {};
  for (const [id, json] of Object.entries(files.recipe ?? {})) {
    if (id.startsWith('minecraft:')) recipes[id] = json;
  }
  const data: DataLookup = (folder, id) => files[folder]?.[normaliseId(id)];
  return { recipes, data };
}

/** A small area with working screens. */
export async function screenArea(
  target: Target,
  files: SimFiles = new Map(),
  options: { vanilla?: boolean; powered?: boolean } = {},
) {
  const facts = fromPreviewFacts(
    await (target as Target & { loadPreviewFacts(): Promise<never> }).loadPreviewFacts(),
  );
  const world = new SimWorld(12, 8, 12);
  const inventory = new SimInventory();
  const lines: string[] = [];
  const said: string[] = [];
  const changed: string[] = [];
  const events: { name: string; payload: unknown }[] = [];
  const machineEvents: string[] = [];
  const log: SimLog = {
    info: (text) => lines.push(text),
    onlyInMinecraft: (what) => said.push(what),
  };
  let ticks = 0;
  const jar = options.vanilla === false ? undefined : vanillaFromJar(target);
  const host: ScreenHost = {
    log,
    now: () => ticks,
    world,
    inventory: () => inventory,
    files: () => files,
    target: () => target,
    vanillaData: () => jar?.data,
    stateFacts: () => facts,
    dataChanged: (pos) => changed.push(`${pos.x},${pos.y},${pos.z}`),
    powered: () => options.powered === true,
    scriptEvent: (name, payload) => events.push({ name, payload }),
    machineEvent: (_pos, block, event) => machineEvents.push(`${block} ${event}`),
  };
  const screens = new ScreenInventories(host);
  if (jar !== undefined) screens.setVanillaRecipes(jar.recipes);
  const tick = (n = 1): void => {
    for (let i = 0; i < n; i += 1) {
      ticks += 1;
      screens.tick();
    }
  };
  return {
    world,
    inventory,
    screens,
    lines,
    said,
    changed,
    events,
    machineEvents,
    tick,
    jar,
    host,
  };
}

/** `64 stone` or `1 leather_chestplate {...}` as the spike shows a stack, without components. */
export function shown(stack: { id: string; count: number } | null | undefined): string {
  if (stack === null || stack === undefined) return '';
  return `${stack.count} ${stack.id.replace(/^minecraft:/, '')}`;
}
