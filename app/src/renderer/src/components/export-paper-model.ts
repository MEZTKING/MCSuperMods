/**
 * The words of **Export as a Paper plugin…** (ADR 0134; B788): the card **What your server
 * gets**, shown before anything is written, and the hub's pill "Works on Paper servers". Both
 * read one {@link PaperPluginPreview}, the exporter's own check (`checkPaperPlugin`), so the card,
 * the pill and the export never disagree (no second rule here).
 *
 * Pure and plain (ADR 0130 D2): every sentence names things by their display names and commands
 * by what players type; no id, path or namespace. Types only from the Paper exporter, which stays
 * its own chunk (ADR 0134 D10).
 *
 * @packageDocumentation
 */

import type { Json, Problem, Project } from '@msm/core';
import { utf8 } from '@msm/core';
import type { PaperCheck, PaperCommand } from '@msm/exporters/paper-plugin';
import { durationWords } from '../gamehub/hub-model';
import { PLAIN_PROBLEMS, problemThingName } from '../session/plain-problems';
import type { PaperPluginPreview } from '../session/project-session';

/** The problem codes of the Paper check (`ExportProblemCodes`, kept as strings: no value import). */
export const PAPER_CODES = Object.freeze({
  noPaperTarget: 'export.no-paper-target',
  runtimeMissing: 'export.paper.runtime-missing',
  fabricOnly: 'export.paper.fabric-only',
  rulesNotRun: 'export.paper.rules-not-run',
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
  dataPackHeading: 'What stays as the data pack does it',
  warningsHeading: 'Good to know',
  refusedHeading: 'Why this mod cannot be a Paper plugin yet',
  refusedEnd:
    'Take these out of your mod to make a Paper plugin, or share it as a Fabric mod instead.',
  whereItGoes: 'Put this file in your server’s plugins folder, then start the server again.',
  worldTypes:
    'If your game makes its own kind of world, never start that world without this plugin: its land turns to plains for good, even after the plugin is put back.',
  export: 'Export…',
});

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

/** Why the open Minecraft has no Paper. */
export function noPaperWords(): string {
  return PLAIN_PROBLEMS[PAPER_CODES.noPaperTarget]?.words('your mod') ?? '';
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

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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
    if (problem.code === PAPER_CODES.rulesNotRun) {
      out.push(
        'Rules do not run on a Paper server yet. Your game plays from its data pack, but nothing acts on its Rules until a later version of MCSuperMods.',
      );
    } else if (problem.code === PAPER_CODES.resourcePackApart) {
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

/** The card **What your server gets** for a preview. */
export function paperCard(preview: PaperPluginPreview, project: Project | null): PaperCard {
  const { check } = preview;
  const noPaper = check.problems.some((problem) => problem.code === PAPER_CODES.noPaperTarget)
    ? noPaperWords()
    : null;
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
    dataPack,
    warnings: warningWords(check),
    fileName: preview.fileName,
  };
}

/** The hub's pill: "Works on Paper servers." or the first reason it does not. */
export function paperPill(preview: PaperPluginPreview, project: Project | null): string {
  const card = paperCard(preview, project);
  if (card.noPaper !== null) return card.noPaper;
  if (!card.ok) return card.refusals[0] ?? 'Something in your mod cannot go into a Paper plugin.';
  return PAPER_WORDS.works;
}
