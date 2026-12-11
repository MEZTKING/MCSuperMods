/**
 * The words of **Export as a Paper plugin…** (ADR 0134; B788): the card **What your server
 * gets**, shown before anything is written, and the hub's pill "Works on Paper servers". Both
 * read one {@link PaperPluginPreview}, the exporter's own check (`checkPaperPlugin`), so the card,
 * the pill and the export never disagree (no second rule here).
 *
 * **Your rules** (ADR 0144 D10, A5; B1104): every enabled rule by its sentence with how it runs
 * on the server (the check's `rules`, read from the rule books' sidecars), the counts, and a line
 * for each limit of a Paper server a rule that runs there meets (ADR 0144 A12: RP9, RP10, RP12).
 * A rule that cannot run is left out with its reason; the export still goes ahead.
 *
 * Pure and plain (ADR 0130 D2): every sentence names things by their display names and commands
 * by what players type; no id, path or namespace. Types only from the Paper exporter, which stays
 * its own chunk (ADR 0134 D10).
 *
 * @packageDocumentation
 */

import type { Json, Problem, Project } from '@msm/core';
import { utf8 } from '@msm/core';
import type { PaperCheck, PaperCommand, PaperRule } from '@msm/exporters/paper-plugin';
import { licenceShareLines } from '../bring-in/licences';
import { durationWords } from '../gamehub/hub-model';
import { PLAIN_PROBLEMS, problemThingName } from '../session/plain-problems';
import type { PaperPluginPreview } from '../session/project-session';

/** The kind of a rule book (`@msm/plugin-rules`; a string here, so no value import). */
const RULES_KIND = 'msm:rules';

/** The problem codes of the Paper check (`ExportProblemCodes`, kept as strings: no value import). */
export const PAPER_CODES = Object.freeze({
  noPaperTarget: 'export.no-paper-target',
  runtimeMissing: 'export.paper.runtime-missing',
  fabricOnly: 'export.paper.fabric-only',
  ruleNeedsMod: 'export.paper.rule-needs-mod',
  rulesRun: 'export.paper.rules-run',
  resourcePackApart: 'export.paper.resource-pack-apart',
  plainArgument: 'export.paper.plain-argument',
});

/** The fixed words of the dialog and its card. */
export const PAPER_WORDS = Object.freeze({
  title: 'Export as a Paper plugin',
  intro:
    'Turns your game into one plugin file for a Paper server, so players join and play it with no mods.',
  card: 'What your server gets',
  checking: 'Checking what your server would get…',
  failed: 'Your mod could not be checked for Paper servers.',
  works: 'Works on Paper servers.',
  commandsHeading: 'Commands',
  noCommands: 'No commands of its own.',
  extrasHeading: 'What the plugin does beyond the data pack',
  noExtras:
    'Nothing more: turn on a Paper setting under More options of your game’s sections to add one.',
  rulesHeading: 'Your rules',
  ruleOnServer: 'Runs on your server',
  ruleFromDataPack: 'Plays from the data pack, even without the plugin',
  ruleLeftOut: 'Left out on your server',
  ruleNeedsMod: 'This rule needs MSM’s Fabric mod.',
  craftingLimit: 'On a Paper server, only crafting in the grid or at a crafting table counts.',
  explosionLimit:
    'On a Paper server, a rule can stop an explosion or keep blocks safe only when the explosion would break a block: a gust of wind that breaks nothing is not seen.',
  placedLimit:
    'On a Paper server, a rule about a block being placed happens once the new block is already in place.',
  dataPackHeading: 'What stays as the data pack does it',
  warningsHeading: 'Good to know',
  refusedHeading: 'Why this mod cannot be a Paper plugin yet',
  refusedEnd:
    'Take these out of your mod to make a Paper plugin, or share it as a Fabric mod instead.',
  whereItGoes: 'Put this file in your server’s plugins folder, then start the server again.',
  worldTypes:
    'If your game makes its own kind of world, never start that world without this plugin: its land turns to plains for good, even after the plugin is put back.',
  minecraftLooks: 'Changes to Minecraft’s looks and sounds need the resource pack.',
  export: 'Export…',
});

/**
 * The resource pack's kinds (`@msm/plugin-resourcepack`, kept as strings: no value import; a test
 * holds the list to the plugin's): an element of one of them in the `minecraft` namespace changes
 * Minecraft's looks, sounds or words, which a plugin cannot carry (ADR 0150 D9).
 */
export const RESOURCE_PACK_KINDS: readonly string[] = [
  'minecraft:atlas',
  'minecraft:block_definition',
  'minecraft:equipment',
  'minecraft:font',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:model',
  'minecraft:pack_mcmeta',
  'minecraft:particle',
  'minecraft:post_effect',
  'minecraft:shader',
  'minecraft:sounds',
  'minecraft:waypoint_style',
];

/**
 * Whether the mod changes Minecraft's own looks, sounds or words: a picture or other file of its
 * own in the `minecraft` namespace, or a resource pack thing there (pack settings aside).
 */
export function changesMinecraftLooks(project: Project | null): boolean {
  const own = project?.namespaces.find((namespace) => namespace.name === 'minecraft');
  if (own === undefined) return false;
  return (
    own.assets.length > 0 ||
    own.elements.some(
      (element) =>
        element.kind !== 'minecraft:pack_mcmeta' && RESOURCE_PACK_KINDS.includes(element.kind),
    )
  );
}

/** One rule on the card: its sentence and what the server does with it. */
export interface PaperCardRule {
  /** The rule in plain words, as the Rule book Studio reads it. */
  readonly sentence: string;
  /** Whether the server runs it; `false` for a rule left out. */
  readonly runs: boolean;
  /** "Runs on your server.", "Plays from the data pack, …" or "Left out on your server: …". */
  readonly state: string;
}

/** The card **What your server gets**, in words. */
export interface PaperCard {
  /** Whether the plugin can be made: the export button shows only then. */
  readonly ok: boolean;
  /**
   * Why this Minecraft has no Paper at all (a test version), or `null`; then nothing else is
   * listed and there is no button.
   */
  readonly noPaper: string | null;
  /** What only MSM's Fabric mod can carry, one line per thing. */
  readonly refusals: readonly string[];
  /** The commands players can type, one line each. */
  readonly commands: readonly string[];
  /** The Paper settings that will act, one line each. */
  readonly extras: readonly string[];
  /** Every enabled rule, in book and rule order (**Your rules**); empty without rules. */
  readonly rules: readonly PaperCardRule[];
  /** How many rules run and how, in one sentence; `null` without rules. */
  readonly rulesCount: string | null;
  /** The limits of a Paper server the rules that run there meet, one line each. */
  readonly ruleLimits: readonly string[];
  /** One sentence on what plays as the data pack does it. */
  readonly dataPack: string;
  /** The warnings of the check, in plain words. */
  readonly warnings: readonly string[];
  /** The jar's file name. */
  readonly fileName: string;
}

const capitalise = (text: string): string =>
  text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);

/** "a", "a and b", "a, b and c". */
function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * Why the open Minecraft has no Paper: the problem's message, which the session says for the open
 * version (`withVersionWords`, ADR 0149 D5), else the table's words.
 */
export function noPaperWords(problem?: Problem): string {
  return problem?.message ?? PLAIN_PROBLEMS[PAPER_CODES.noPaperTarget]?.words('your mod') ?? '';
}

/** The words of one refusal (`export.paper.fabric-only`). */
export function refusalWords(problem: Problem, project: Project | null): string {
  const command = /^The command (\/\S+) /.exec(problem.message)?.[1];
  if (command !== undefined && problem.message.includes('fires an event')) {
    return `The command ${command} starts an event, which only MSM’s Fabric mod can run. Make it run commands instead.`;
  }
  if (command !== undefined && problem.message.includes('runs a script')) {
    return `The command ${command} runs a script, which only MSM’s Fabric mod can run. Make it run commands instead.`;
  }
  if (problem.message.includes('could not be read')) {
    return 'One of your commands could not be read. Open it and check it.';
  }
  const thing = capitalise(problemThingName(project, problem));
  // A script of the mod's own that names something a Paper server lacks (ADR 0144 A8): the
  // exporter's sentence carries the name, a member or "the script <id>" it asks for.
  const uses = /^The script \S+ uses (.+?), which needs MSM's Fabric mod\./.exec(
    problem.message,
  )?.[1];
  if (uses !== undefined) {
    const what = uses.startsWith('the script ') ? 'another script' : uses;
    return `The script ${thing} uses ${what}, which needs MSM’s Fabric mod. Take that out of the script to make a Paper plugin.`;
  }
  if (/^The (data pack file|tag) /.test(problem.message)) {
    return `${thing} uses something only MSM’s Fabric mod adds, such as a block or item of your own.`;
  }
  return `${thing} needs MSM’s Fabric mod, so it cannot go into a Paper plugin.`;
}

/** One command as players type it: "/heal (also /h), for operators". */
export function commandWords(command: PaperCommand): string {
  const aliases =
    command.aliases.length === 0
      ? ''
      : ` (also ${listWords(command.aliases.map((alias) => `/${alias}`))})`;
  const who = command.permission >= 2 ? ', for operators' : ', for everyone';
  return `/${command.label}${aliases}${who}`;
}

/** A carried file's JSON. */
function jsonOf(file: { contents: Json | Uint8Array }): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

/** The extras one game's Paper settings file turns on, in words. */
export function extrasOf(settings: Json | undefined): string[] {
  if (!isObject(settings)) return [];
  const name =
    typeof settings.name === 'string' && settings.name !== '' ? settings.name : 'Your game';
  const out: string[] = [];
  if (settings.protect_blocks !== undefined) {
    out.push(`${name}: blocks are broken and placed only where the game allows it.`);
  }
  if (settings.no_death_screen === true) {
    out.push(`${name}: a player who dies goes straight on, with no death screen.`);
  }
  if (settings.fresh_world === true) {
    out.push(`${name}: the world is put back in place at the end of each round.`);
  }
  if (isObject(settings.real_time_ban)) {
    const seconds = settings.real_time_ban.seconds;
    const time = typeof seconds === 'number' && seconds > 0 ? durationWords(seconds) : 'a while';
    out.push(
      `${name}: a player with no hearts left is banned from the server for ${time}, even while the server is off.`,
    );
  }
  for (const menu of Array.isArray(settings.chest_menus) ? settings.chest_menus : []) {
    if (!isObject(menu)) continue;
    if (menu.what === 'kit_choice') {
      out.push(`${name}: players choose their kit from a chest menu they click.`);
    } else {
      const shop = typeof menu.name === 'string' && menu.name !== '' ? menu.name : 'A shop';
      out.push(`${name}: ${shop} opens as a chest menu players click.`);
    }
  }
  return out;
}

/** The warnings of the check, in plain words. */
export function warningWords(check: PaperCheck): string[] {
  const out: string[] = [];
  for (const problem of check.problems) {
    if (problem.severity === 'error') continue;
    // A rule left out (`export.paper.rule-needs-mod`) is named under **Your rules**, not here.
    if (problem.code === PAPER_CODES.resourcePackApart) {
      const n = check.resourcePackFiles;
      out.push(
        `A plugin cannot carry pictures, sounds or words, so ${n === 1 ? '1 of them was' : `${n} of them were`} left out. Export the resource pack too and set it as your server’s resource pack.`,
      );
    } else if (problem.code === PAPER_CODES.plainArgument) {
      const command = check.commands.find((one) => one.file === problem.file);
      const label = command === undefined ? 'one of your commands' : `/${command.label}`;
      out.push(
        `Players typing ${label} see some of its parts as plain text: the server checks them only when the command runs.`,
      );
    }
  }
  return [...new Set(out)];
}

/** A sentence with typographic apostrophes, as the rest of the card is written. */
const curly = (text: string): string => text.replaceAll("'", '’');

const count = (n: number, one: string, many: string): string =>
  n === 1 ? `1 ${one}` : `${n} ${many}`;

/** One rule of the check as the card says it. */
export function ruleWords(rule: PaperRule): PaperCardRule {
  const sentence = curly(rule.sentence);
  if (rule.route === 'left_out') {
    const needs = rule.needs === undefined ? PAPER_WORDS.ruleNeedsMod : curly(rule.needs);
    return { sentence, runs: false, state: `${PAPER_WORDS.ruleLeftOut}: ${needs}` };
  }
  return {
    sentence,
    runs: true,
    state: `${rule.route === 'function' ? PAPER_WORDS.ruleFromDataPack : PAPER_WORDS.ruleOnServer}.`,
  };
}

/**
 * The counts of the info `export.paper.rules-run`, with the rules left out: "3 rules run on your
 * server: 2 from the data pack and 1 by the plugin. 1 rule is left out, named below."; `null`
 * without rules.
 */
export function rulesCountWords(rules: readonly PaperRule[]): string | null {
  if (rules.length === 0) return null;
  const fromPack = rules.filter((rule) => rule.route === 'function').length;
  const leftOut = rules.filter((rule) => rule.route === 'left_out').length;
  const running = rules.length - leftOut;
  const byPlugin = running - fromPack;
  const left =
    leftOut === 0 ? '' : ` ${count(leftOut, 'rule is', 'rules are')} left out, named below.`;
  if (running === 0) {
    return `None of your rules runs on your server.${left}`;
  }
  const how =
    byPlugin === 0
      ? ', from the data pack'
      : fromPack === 0
        ? ', by the plugin'
        : `: ${fromPack} from the data pack and ${byPlugin} by the plugin`;
  return `${count(running, 'rule runs', 'rules run')} on your server${how}.${left}`;
}

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a rule's steps (at any depth, `do` and `else`) hold one of `ids`. */
function hasStep(steps: Json | undefined, ids: readonly string[]): boolean {
  if (!Array.isArray(steps)) return false;
  return steps.some(
    (step) =>
      isObject(step) &&
      ((typeof step.step === 'string' && ids.includes(step.step)) ||
        hasStep(step.do, ids) ||
        hasStep(step.else, ids)),
  );
}

/**
 * The limits of a Paper server the rules that run there meet (ADR 0144 A12), one line each:
 * crafting away from the grid and the table (RP9), an explosion that breaks no block (RP10), a
 * placed block already in place (RP12). Read from the saved rule books; a rule counts when one
 * with its key runs on the server by the check.
 */
export function ruleLimitWords(rules: readonly PaperRule[], project: Project | null): string[] {
  const running = new Set(rules.filter((rule) => rule.route !== 'left_out').map((r) => r.key));
  if (running.size === 0) return [];
  let crafting = false;
  let explosion = false;
  let placed = false;
  // Read here, not through the session's Rules view: this chunk stays free of its imports.
  for (const element of project?.namespaces.flatMap((namespace) => namespace.elements) ?? []) {
    const saved = element.kind === RULES_KIND && isObject(element.data) ? element.data.rules : [];
    for (const rule of Array.isArray(saved) ? saved : []) {
      if (!isObject(rule) || rule.enabled === false) continue;
      if (typeof rule.key !== 'string' || !running.has(rule.key)) continue;
      const trigger = isObject(rule.when) ? rule.when.trigger : undefined;
      crafting ||= trigger === 'player_crafted';
      placed ||= trigger === 'block_placed' || trigger === 'any_block_placed';
      explosion ||= hasStep(rule.do, ['stop_explosion', 'keep_blocks_safe']);
    }
  }
  return [
    ...(crafting ? [PAPER_WORDS.craftingLimit] : []),
    ...(explosion ? [PAPER_WORDS.explosionLimit] : []),
    ...(placed ? [PAPER_WORDS.placedLimit] : []),
  ];
}

/** The card **What your server gets** for a preview. */
export function paperCard(preview: PaperPluginPreview, project: Project | null): PaperCard {
  const { check } = preview;
  const noPaperProblem = check.problems.find(
    (problem) => problem.code === PAPER_CODES.noPaperTarget,
  );
  const noPaper = noPaperProblem === undefined ? null : noPaperWords(noPaperProblem);
  const refusals = [
    ...new Set(
      check.problems
        .filter((problem) => problem.code === PAPER_CODES.fabricOnly)
        .map((problem) => refusalWords(problem, project)),
    ),
  ];
  const commands = check.commands.filter((command) => 'function' in command.runs).map(commandWords);
  const extras = check.games.flatMap((file) => extrasOf(jsonOf(file)));
  const files = check.pack.length;
  const dataPack = `Everything else plays from your game’s data pack, as it does without the plugin: rounds, scores, teams and timers. The plugin carries the data pack inside it: ${files === 1 ? '1 file' : `${files} files`}.`;
  return {
    ok: check.ok && noPaper === null,
    noPaper,
    refusals,
    commands,
    extras,
    rules: check.rules.map(ruleWords),
    rulesCount: rulesCountWords(check.rules),
    ruleLimits: ruleLimitWords(check.rules, project),
    dataPack,
    warnings: [
      ...warningWords(check),
      ...(changesMinecraftLooks(project) ? [PAPER_WORDS.minecraftLooks] : []),
      ...licenceShareLines(project),
    ],
    fileName: preview.fileName,
  };
}

/**
 * The hub's pill: "Works on Paper servers.", the first reason it does not, or, when the plugin
 * can be made but leaves rules out, the first rule left out (ADR 0144 D10, A5).
 */
export function paperPill(preview: PaperPluginPreview, project: Project | null): string {
  const card = paperCard(preview, project);
  if (card.noPaper !== null) return card.noPaper;
  if (!card.ok) return card.refusals[0] ?? 'Something in your mod cannot go into a Paper plugin.';
  const leftOut = card.rules.filter((rule) => !rule.runs);
  const first = leftOut[0];
  if (first === undefined) return PAPER_WORDS.works;
  return leftOut.length === 1
    ? `Works on Paper servers, but one rule is left out: ${first.sentence}`
    : `Works on Paper servers, but ${leftOut.length} rules are left out. The first: ${first.sentence}`;
}
