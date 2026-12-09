/**
 * What a Paper plugin can carry (ADR 0134 D4, B786; ADR 0144, B1102): the check behind the
 * exporter's refusals and warnings, pure, so the app's card "What your server gets" (B788) and
 * its pill "Works on Paper servers" use the same rule as the export.
 *
 * - **Carried:** every data pack file (under `msm_pack/`) with the Rules' no-mod overlay applied
 *   (`applyNoModRules`, ADR 0144 A2: rules made only of commands play from the pack's own
 *   functions), the Rules' Paper scripts (transpiled by the exporter, run by the Paper runtime's
 *   script host), the mod's `msm:command`s (as commands of the Paper runtime: one that runs a
 *   function, one whose event holds only the actions of ADR 0144 D5, and the Rules signal
 *   command while a carried function still sends a signal) and the games' Paper settings
 *   (`isPaperOnlyFile`, ADR 0134 D10).
 * - **Refused** (`export.paper.fabric-only`, one error per element, nothing written): every other
 *   `msm`-layer file (blocks, items, mobs, fluids, particles, vehicles, keys, the screen,
 *   hand-written scripts and every other runtime definition), a command whose event holds
 *   another action or that needs a script of its own, and every data pack file that names a
 *   mod-only id, by the vanilla pack safety rule of `vanilla-packs/mod-only.ts` (reused, with
 *   the project's command literals taken out: the Paper runtime registers them).
 * - **Left out with a warning:** a rule that cannot run on a Paper server
 *   (`export.paper.rule-needs-mod`, one a rule, ADR 0144 A5), resource pack files
 *   (`export.paper.resource-pack-apart`), and commands with D4's 11 plain argument types
 *   (`export.paper.plain-argument`, carried as they are). The rules that run are counted by the
 *   info `export.paper.rules-run`. Fabric's own rule scripts are never carried: the Paper
 *   scripts stand in for them.
 *
 * @packageDocumentation
 */

import { isPaperOnlyFile, utf8 } from '@msm/core';
import type {
  Json,
  JsonObject,
  OutputFile,
  Problem,
  ResourceLocation,
  Target,
} from '@msm/plugin-api';
import { ExportProblemCodes } from '../problem-codes';
import { applyNoModRules, paperScriptTarget } from '../rules-overlay';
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

/** Fabric's generated rule scripts, `msm/<ns>/script/rules/<book path>.ts` (ADR 0082 D3). */
const RULES_SCRIPT = /^msm\/([^/]+)\/script\/rules\/(.+)$/;

/**
 * The format actions a project command's event may hold on a Paper server (ADR 0144 D5): the
 * twelve the Paper runtime runs. The Rules plugin derives the same list from its catalogue
 * (`PAPER_COMMAND_EVENT_ACTIONS` of `@msm/plugin-rules`); a test holds the two equal, since an
 * exporter cannot import a plugin.
 */
export const PAPER_COMMAND_EVENT_ACTIONS: readonly string[] = Object.freeze([
  'apply_effect',
  'damage',
  'explode',
  'give_item',
  'heal',
  'launch',
  'open_dialog',
  'play_sound',
  'run_function',
  'run_script',
  'set_block_state',
  'spawn_particle',
]);

const EVENT_ACTIONS: ReadonlySet<string> = new Set(PAPER_COMMAND_EVENT_ACTIONS);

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

/** What a carried command runs, as the index writes it (format 2, ADR 0144 D5). */
export type PaperCommandRuns =
  /** A data pack function. */
  | { function: string }
  /** The Rules signal the command fires (the definition's id). */
  | { signal: string }
  /** The command's own event: its id and its actions, copied from the definition unchanged. */
  | { event: { id: string; actions: JsonObject[] } };

/** One rule of a rule book on a Paper server, for the card's **Your rules** (ADR 0144 D10). */
export interface PaperRule {
  /** The rule's key in its book. */
  key: string;
  /** The rule in plain words. */
  sentence: string;
  /**
   * How it runs on the server: from the data pack (`function`), by the plugin (`script`, or
   * `event` on a project command), or not at all (`left_out`).
   */
  route: 'function' | 'script' | 'event' | 'left_out';
  /** With `left_out`: why, in plain words. */
  needs?: string;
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
  /** A function to run, the Rules signal the command fires, or the command's own event. */
  runs: PaperCommandRuns;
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
  /**
   * The data pack files the plugin carries under its pack folder, in path order, with the Rules'
   * no-mod overlay applied (ADR 0144 A2).
   */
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
  /** Fabric's generated rule scripts, never carried (the Paper scripts stand in), in path order. */
  ruleScripts: string[];
  /**
   * Every enabled rule of every rule book, in book and then rule order, with how it runs on the
   * server (the books' sidecars, ADR 0144 A3).
   */
  rules: PaperRule[];
  /**
   * The scripts the plugin carries, by their paths in the jar
   * (`msm/<ns>/script/rules/<book path>.js`), in path order: the index's `scripts`.
   */
  scripts: string[];
  /** The TypeScript source of each of {@link PaperCheck.scripts}, in the same order. */
  scriptSources: OutputFile[];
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
  let runs: PaperCommand['runs'];
  if (data.event !== undefined) {
    // ADR 0144 D5: a command's event runs on Paper when the Paper runtime has all its actions.
    const fabricOnly = (what: string, fix: string): { refusal: string } => ({
      refusal: `The command /${data.name} (${id}) fires an event${what}, which only MSM's Fabric mod runs, so it cannot go into a Paper plugin. ${fix}, or export the Fabric mod jar.`,
    });
    const event =
      typeof data.event === 'string' && isObject(data.events) ? data.events[data.event] : undefined;
    if (
      typeof data.event !== 'string' ||
      !isObject(event) ||
      !Array.isArray(event.actions) ||
      !event.actions.every(isObject)
    ) {
      return fabricOnly('', 'Make it run a function instead');
    }
    if (typeof data.function === 'string') {
      return fabricOnly(' as well as running a function', 'Keep only one of the two');
    }
    const actions = event.actions as JsonObject[];
    const outside = actions.find(
      (action) => typeof action.type !== 'string' || !EVENT_ACTIONS.has(action.type),
    );
    if (outside !== undefined) {
      const type = typeof outside.type === 'string' ? outside.type.replaceAll('_', ' ') : 'unknown';
      return fabricOnly(` with the action "${type}"`, 'Take that action out');
    }
    runs = {
      event: {
        // The Fabric runtime reads an event id as an id: one without a namespace is minecraft's.
        id: data.event.includes(':') ? data.event : `minecraft:${data.event}`,
        actions: structuredClone(actions),
      },
    };
  } else if (typeof data.function === 'string') runs = { function: data.function };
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
    rules: [],
    scripts: [],
    scriptSources: [],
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
  // ADR 0144 A2: the rules made only of commands play from the pack's own functions.
  const overlay = applyNoModRules(input.files);
  const files = [...overlay.files].sort((a, b) => comparePaths(a.path, b.path));
  const books = new Set(overlay.books.map((book) => book.book));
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
  /** Rule scripts of a book without a sidecar: nothing says what its rules do on a server. */
  let unknownRuleScripts = 0;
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
    const ruleScript = RULES_SCRIPT.exec(file.path);
    if (ruleScript !== null) {
      // Fabric's rule script is never carried: the book's Paper script stands in for it.
      ruleScripts.push(file.path);
      if (!books.has(`${ruleScript[1]}:${withoutExtension(ruleScript[2] as string)}`)) {
        unknownRuleScripts++;
      }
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

  // The signal command is carried only while a carried function still sends a signal: a hook
  // whose rules became run functions has lost its signal function (ADR 0144 A2).
  const signalAt = commands.findIndex((command) => 'signal' in command.runs);
  if (signalAt !== -1) {
    const literal = (commands[signalAt] as PaperCommand).label;
    const sends = new RegExp(
      `(?:^|[^a-z0-9_])${literal.replace(/[^a-z0-9_]/g, '')}(?:[^a-z0-9_]|$)`,
    );
    const sent = pack.some(
      (file) =>
        file.path.endsWith('.mcfunction') &&
        file.contents instanceof Uint8Array &&
        sends.test(utf8.decode(file.contents)),
    );
    if (!sent) commands.splice(signalAt, 1);
  }

  // The Paper scripts, at the jar paths the runtime reads them from.
  const scriptSources: OutputFile[] = [];
  const scripts: string[] = [];
  for (const file of overlay.scripts) {
    const target = paperScriptTarget(file.path);
    if (target === undefined) continue;
    scriptSources.push(file);
    scripts.push(target.replace(/\.ts$/, '.js'));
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

  const problems: Problem[] = [...overlay.problems];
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

  // The rules, in book and rule order (ADR 0144 A3, A5): one warning a rule left out, and the
  // count of the rest.
  const rules: PaperRule[] = [];
  let asFunctions = 0;
  let byPlugin = 0;
  for (const book of overlay.books) {
    const bookElement = elementOf(book.file);
    for (const rule of book.rules) {
      if (rule.paper === 'left_out') {
        const needs = rule.needs ?? "This rule needs MSM's Fabric mod.";
        rules.push({ key: rule.key, sentence: rule.sentence, route: 'left_out', needs });
        problems.push({
          severity: 'warning',
          code: ExportProblemCodes.paperRuleNeedsMod,
          file: book.file,
          ...(bookElement === undefined ? {} : { elementId: bookElement }),
          message: `${rule.sentence} ${needs} It is left out on your server.`,
        });
        continue;
      }
      rules.push({ key: rule.key, sentence: rule.sentence, route: rule.paper });
      if (rule.paper === 'function') asFunctions++;
      else byPlugin++;
    }
  }
  const running = asFunctions + byPlugin;
  if (running > 0) {
    problems.push({
      severity: 'info',
      code: ExportProblemCodes.paperRulesRun,
      message: `${running === 1 ? '1 rule runs' : `${running} rules run`} on your server: ${asFunctions} as ${asFunctions === 1 ? 'a data pack function' : 'data pack functions'}, ${byPlugin} by the plugin.`,
    });
  }
  if (unknownRuleScripts > 0) {
    // Retired by ADR 0144 D6: the Rules plugin writes a sidecar for every book with a rule, so
    // only output made without one (an older lowering, a hand-made file set) still meets this.
    problems.push({
      severity: 'warning',
      code: ExportProblemCodes.paperRulesNotRun,
      file: ruleScripts[0] as string,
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
    rules,
    scripts,
    scriptSources,
  };
}
