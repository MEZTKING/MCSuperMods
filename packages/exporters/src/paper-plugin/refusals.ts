/**
 * What a Paper plugin can carry (ADR 0134 D4, B786): the check behind the exporter's refusals and
 * warnings, pure, so the app's card "What your server gets" (B788) and its pill "Works on Paper
 * servers" use the same rule as the export.
 *
 * - **Carried:** every data pack file (under `msm_pack/`), the mod's `msm:command`s (as commands
 *   of the Paper runtime, the Rules signal command among them) and the games' Paper settings
 *   (`isPaperOnlyFile`, ADR 0134 D10).
 * - **Refused** (`export.paper.fabric-only`, one error per element, nothing written): every other
 *   `msm`-layer file (blocks, items, mobs, fluids, particles, vehicles, keys, the screen, scripts
 *   and every other runtime definition), a command that fires an event or needs a script, and
 *   every data pack file that names a mod-only id, by the vanilla pack safety rule of
 *   `vanilla-packs/mod-only.ts` (reused, with the project's command literals taken out: the
 *   Paper runtime registers them).
 * - **Left out with a warning:** the Rules' generated scripts (`export.paper.rules-not-run`; the
 *   signal command stays), resource pack files (`export.paper.resource-pack-apart`), and commands
 *   with D4's 11 plain argument types (`export.paper.plain-argument`, carried as they are).
 *
 * @packageDocumentation
 */

import { isPaperOnlyFile, utf8 } from '@msm/core';
import type { Json, OutputFile, Problem, ResourceLocation, Target } from '@msm/plugin-api';
import { ExportProblemCodes } from '../problem-codes';
import {
  COMMAND_LITERALS,
  MOD_ONLY_FUNCTION,
  MOD_ONLY_REFERENCE,
  type ModOnlyIds,
  vanillaSafeDataFiles,
} from '../vanilla-packs/mod-only';
import { comparePaths } from '../zip';

/** The metadata file a `msm:mod` element lowers to; read for the plugin's name, never carried. */
export const FABRIC_MOD_JSON_PATH = 'fabric.mod.json';

/** The folder of command definitions, `msm/<ns>/command/`. */
const COMMAND_FOLDER = 'command';

/** The path of the Rules signal command under its namespace (ADR 0115 D5). */
const SIGNAL_COMMAND_PATH = 'msm_signal';

/** The Rules' generated scripts, `msm/<ns>/script/rules/<book>.ts` (ADR 0082 D3). */
const RULES_SCRIPT = /^msm\/([^/]+)\/script\/rules\/./;

/** `msm/<ns>/<folder>/<rest>`. */
const MSM_PATH = /^msm\/([^/]+)\/([^/]+)\/(.+)$/;

/** Resource pack files that are only the pack's own description, not counted as left out. */
const RESOURCE_PACK_METADATA: ReadonlySet<string> = new Set(['pack.mcmeta', 'pack.png']);

/**
 * The language key prefix of a World Type's name (`generator.<ns>.<path>`), shown only in the
 * game's own Create World screen: never on a server, so not counted as left out.
 */
const WORLD_TYPE_NAME_KEY = 'generator.';

/**
 * The command argument types of ADR 0111 that Paper has no native argument for (B780 P8, ADR
 * 0134 D4): the Paper runtime parses them as a word or the rest of the line and the server
 * checks them when the command runs, so a player's client shows a plain argument.
 */
export const PLAIN_ARGUMENT_TYPES: readonly string[] = Object.freeze([
  'objective',
  'score_holder',
  'score_holders',
  'team',
  'slot',
  'nbt',
  'biome_or_tag',
  'structure_or_tag',
  'loot_table',
  'advancement',
  'recipe',
]);

const PLAIN_ARGUMENTS: ReadonlySet<string> = new Set(PLAIN_ARGUMENT_TYPES);

/** Plain words for a definition folder, for the refusal messages; others use the folder name. */
const FOLDER_WORDS: Readonly<Record<string, string>> = {
  block: 'The block',
  item: 'The item',
  entity: 'The mob',
  effect: 'The status effect',
  potion: 'The potion',
  fluid: 'The fluid',
  particle: 'The particle',
  vehicle: 'The vehicle',
  key_bind: 'The key',
  hud: 'The screen element',
  script: 'The script',
  creative_tab: 'The creative tab',
  game_rule: 'The game rule',
  stat: 'The statistic',
  villager_profession: 'The village job',
  villager_type: 'The villager look',
  vanilla_block_rules: 'The rules for vanilla blocks',
  portal: 'The portal',
  dimension: 'The dimension',
};

/** One argument of a carried command, as the index writes it. */
export interface PaperCommandArgument {
  name: string;
  type: string;
  min?: number;
  max?: number;
  optional?: true;
}

/** One carried command (an `msm:command`, or the Rules signal command). */
export interface PaperCommand {
  /** The definition's path, `msm/<ns>/command/<path>.json`. */
  file: string;
  /** The command's literal. */
  label: string;
  aliases: string[];
  /** The namespace of the definition. */
  namespace: string;
  /** The permission level 0 to 4 (0 when the definition gives none). */
  permission: number;
  arguments: PaperCommandArgument[];
  /** A function to run, or the Rules signal the command fires (the definition's id). */
  runs: { function: string } | { signal: string };
}

/** What {@link checkPaperPlugin} reads. */
export interface PaperCheckInput {
  /** The merged, validated output files. */
  files: readonly OutputFile[];
  /** The target: its Paper facts and data folder names. */
  target: Pick<Target, 'id' | 'paper'> & { folders: Pick<Target['folders'], 'data' | 'resource'> };
  /**
   * The project's mod-only ids (`modOnlyIdsOf`), as the host computes them for the vanilla data
   * pack. Their command literals are ignored: the Paper runtime registers the project's commands.
   */
  modOnly?: ModOnlyIds;
  /** The element that made a file, if known, so each refusal names its element. */
  elementOf?: (path: string) => ResourceLocation | undefined;
}

/** What {@link checkPaperPlugin} found. */
export interface PaperCheck {
  /** Whether the project can be a Paper plugin: no error among {@link PaperCheck.problems}. */
  ok: boolean;
  /**
   * `export.no-paper-target` (then nothing else is checked), the refusals, then the warnings,
   * each in plain words.
   */
  problems: Problem[];
  /** The data pack files the plugin carries under its pack folder, in path order. */
  pack: OutputFile[];
  /** The commands the plugin registers, in path order. */
  commands: PaperCommand[];
  /** The games' Paper settings files, carried at their own paths, in path order. */
  games: OutputFile[];
  /** The `msm:mod` element's `fabric.mod.json`, read for the plugin's name and version. */
  modJson: OutputFile | undefined;
  /**
   * The resource pack files left out: not counted are the pack's own `pack.mcmeta` and `pack.png`
   * and a language file holding only World Type names, which a server never shows.
   */
  resourcePackFiles: number;
  /** The Rules' generated scripts left out, in path order. */
  ruleScripts: string[];
}

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function json(file: OutputFile): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

const withoutExtension = (path: string): string => path.replace(/\.[^./]+$/, '');

/** The words naming the element an `msm`-layer file comes from. */
function definitionName(path: string): { key: string; words: string } {
  const match = MSM_PATH.exec(path);
  if (match === null) return { key: path, words: `The file ${path}` };
  const [, namespace, folder, rest] = match as unknown as [string, string, string, string];
  const id = `${namespace}:${withoutExtension(rest)}`;
  const what = FOLDER_WORDS[folder] ?? `The ${folder.replaceAll('_', ' ')}`;
  return { key: `${folder} ${id}`, words: `${what} ${id}` };
}

/** The refusal message for an element only the Fabric mod can carry. */
export function fabricOnlyMessage(words: string, more = 0): string {
  const others = more === 0 ? '' : more === 1 ? ' (and 1 more file)' : ` (and ${more} more files)`;
  return `${words}${others} needs MSM's Fabric mod, so it cannot go into a Paper plugin. Take it out of the project to export for Paper, or export the Fabric mod jar.`;
}

/** The mod-only id a vanilla pack safety message names (`... names <id>, which ...`). */
function namedId(message: string): string | undefined {
  return / names (\S+), which /.exec(message)?.[1];
}

/** Whether a resource pack file is one a server's players would not miss (see the counts). */
function serverNeedsNothing(file: OutputFile, langFolder: string): boolean {
  if (RESOURCE_PACK_METADATA.has(file.path)) return true;
  const parts = file.path.split('/');
  if (parts.length !== 4 || parts[0] !== 'assets' || parts[2] !== langFolder) return false;
  const data = json(file);
  return (
    isObject(data) &&
    Object.keys(data).length > 0 &&
    Object.keys(data).every((key) => key.startsWith(WORLD_TYPE_NAME_KEY))
  );
}

/** A command definition read for the index, or why it cannot be carried. */
function readCommand(
  file: OutputFile,
  namespace: string,
  rest: string,
): PaperCommand | { refusal: string } {
  const id = `${namespace}:${withoutExtension(rest)}`;
  const data = json(file);
  if (!isObject(data) || typeof data.name !== 'string') {
    return { refusal: `The command ${id} could not be read, so it cannot go into a Paper plugin.` };
  }
  if (data.event !== undefined) {
    return {
      refusal: `The command /${data.name} (${id}) fires an event, which only MSM's Fabric mod runs, so it cannot go into a Paper plugin. Make it run a function instead, or export the Fabric mod jar.`,
    };
  }
  let runs: PaperCommand['runs'];
  if (typeof data.function === 'string') runs = { function: data.function };
  else if (withoutExtension(rest) === SIGNAL_COMMAND_PATH) runs = { signal: id };
  else {
    return {
      refusal: `The command /${data.name} (${id}) runs a script, which only MSM's Fabric mod runs, so it cannot go into a Paper plugin. Make it run a function instead, or export the Fabric mod jar.`,
    };
  }
  const args: PaperCommandArgument[] = [];
  for (const entry of Array.isArray(data.arguments) ? data.arguments : []) {
    if (!isObject(entry) || typeof entry.name !== 'string' || typeof entry.type !== 'string') {
      continue;
    }
    args.push({
      name: entry.name,
      type: entry.type,
      ...(typeof entry.min === 'number' ? { min: entry.min } : {}),
      ...(typeof entry.max === 'number' ? { max: entry.max } : {}),
      ...(entry.optional === true ? { optional: true as const } : {}),
    });
  }
  return {
    file: file.path,
    label: data.name,
    aliases: (Array.isArray(data.aliases) ? data.aliases : []).filter(
      (alias): alias is string => typeof alias === 'string',
    ),
    namespace,
    permission: typeof data.permission === 'number' ? data.permission : 0,
    arguments: args,
    runs,
  };
}

interface Refusal {
  elementId: ResourceLocation | undefined;
  words: string;
  files: string[];
  message?: string;
}

/**
 * Checks what a Paper plugin of these files would carry, refuse and leave out (ADR 0134 D4).
 * Pure; the same input gives the same answer.
 *
 * @param input - The files, the target and, from the host, the project's mod-only ids.
 */
export function checkPaperPlugin(input: PaperCheckInput): PaperCheck {
  const empty: PaperCheck = {
    ok: false,
    problems: [],
    pack: [],
    commands: [],
    games: [],
    modJson: undefined,
    resourcePackFiles: 0,
    ruleScripts: [],
  };
  if (input.target.paper === undefined) {
    empty.problems.push({
      severity: 'error',
      code: ExportProblemCodes.noPaperTarget,
      message: `Minecraft ${input.target.id} has no Paper version: PaperMC makes Paper only for released versions of the game, so no Paper plugin can be built for it. Choose a released version as the target.`,
    });
    return empty;
  }
  const elementOf = input.elementOf ?? (() => undefined);
  const files = [...input.files].sort((a, b) => comparePaths(a.path, b.path));
  const refusals = new Map<string, Refusal>();
  const refuse = (path: string, words: string, key: string, message?: string): void => {
    const elementId = elementOf(path);
    const groupKey = elementId ?? key;
    const found = refusals.get(groupKey);
    if (found === undefined) {
      refusals.set(groupKey, {
        elementId,
        words,
        files: [path],
        ...(message === undefined ? {} : { message }),
      });
    } else found.files.push(path);
  };

  const pack: OutputFile[] = [];
  const commands: PaperCommand[] = [];
  const games: OutputFile[] = [];
  const ruleScripts: string[] = [];
  let modJson: OutputFile | undefined;
  let resourcePackFiles = 0;
  for (const file of files) {
    if (file.layer === 'datapack') {
      pack.push(file);
      continue;
    }
    if (file.layer === 'resourcepack') {
      if (!serverNeedsNothing(file, input.target.folders.resource.lang)) resourcePackFiles++;
      continue;
    }
    if (isPaperOnlyFile(file)) {
      games.push(file);
      continue;
    }
    if (file.path === FABRIC_MOD_JSON_PATH) {
      modJson = file;
      continue;
    }
    if (RULES_SCRIPT.test(file.path)) {
      ruleScripts.push(file.path);
      continue;
    }
    const match = MSM_PATH.exec(file.path);
    if (match !== null && match[2] === COMMAND_FOLDER) {
      const command = readCommand(file, match[1] as string, match[3] as string);
      if ('refusal' in command) {
        refuse(file.path, '', `command ${file.path}`, command.refusal);
      } else commands.push(command);
      continue;
    }
    const name = definitionName(file.path);
    refuse(file.path, name.words, name.key);
  }

  // Data pack files naming what only the mod jar adds: the vanilla pack safety rule, reused.
  // The project's command literals are no longer mod-only here: the Paper runtime adds them.
  if (input.modOnly !== undefined && input.modOnly.size > 0) {
    const modOnly = new Map(
      [...input.modOnly].filter(([registry]) => registry !== COMMAND_LITERALS),
    );
    const safe = vanillaSafeDataFiles(pack, modOnly, input.target.folders.data, elementOf);
    for (const problem of safe.problems) {
      if (problem.code !== MOD_ONLY_REFERENCE && problem.code !== MOD_ONLY_FUNCTION) continue;
      const path = problem.file ?? '';
      const id = namedId(problem.message);
      const words =
        id === undefined
          ? `The data pack file ${path}`
          : `The data pack file ${path}, which names ${id},`;
      refuse(path, words, `data ${path}`);
    }
    // Tag entries made optional for a vanilla pack name mod-only ids too.
    const kept = new Set(safe.files);
    for (const file of pack) {
      if (kept.has(file)) continue;
      if (safe.problems.some((problem) => problem.file === file.path)) continue;
      refuse(
        file.path,
        `The tag ${file.path}, which names what only the Fabric mod adds,`,
        `data ${file.path}`,
      );
    }
  }

  const problems: Problem[] = [];
  for (const refusal of refusals.values()) {
    const [first = ''] = refusal.files;
    problems.push({
      severity: 'error',
      code: ExportProblemCodes.paperFabricOnly,
      file: first,
      ...(refusal.elementId === undefined ? {} : { elementId: refusal.elementId }),
      message: refusal.message ?? fabricOnlyMessage(refusal.words, refusal.files.length - 1),
    });
  }

  const signal = commands.find((command) => 'signal' in command.runs);
  if (ruleScripts.length > 0 || signal !== undefined) {
    const first = ruleScripts[0] ?? signal?.file;
    problems.push({
      severity: 'warning',
      code: ExportProblemCodes.paperRulesNotRun,
      ...(first === undefined ? {} : { file: first }),
      message:
        'Rules do not run on a Paper server yet. The game itself plays from its data pack, and the plugin passes the Rules’ signals on, but nothing acts on them until a later version of MCSuperMods.',
    });
  }
  if (resourcePackFiles > 0) {
    problems.push({
      severity: 'warning',
      code: ExportProblemCodes.paperResourcePackApart,
      message: `A plugin cannot carry resource pack files, so ${resourcePackFiles} were left out. Export the resource pack too and set it as the server's resource pack.`,
    });
  }
  for (const command of commands) {
    const plain = command.arguments.filter((argument) => PLAIN_ARGUMENTS.has(argument.type));
    if (plain.length === 0) continue;
    const names = plain.map((argument) => `${argument.name} (${argument.type})`).join(', ');
    problems.push({
      severity: 'warning',
      code: ExportProblemCodes.paperPlainArgument,
      file: command.file,
      ...(elementOf(command.file) === undefined
        ? {}
        : { elementId: elementOf(command.file) as ResourceLocation }),
      message: `The command /${command.label} works on Paper, but players see ${plain.length === 1 ? 'its argument' : 'its arguments'} ${names} as plain text: the server checks ${plain.length === 1 ? 'it' : 'them'} only when the command runs.`,
    });
  }

  return {
    ok: !problems.some((problem) => problem.severity === 'error'),
    problems,
    pack,
    commands: commands.sort((a, b) => comparePaths(a.file, b.file)),
    games,
    modJson,
    resourcePackFiles,
    ruleScripts,
  };
}
