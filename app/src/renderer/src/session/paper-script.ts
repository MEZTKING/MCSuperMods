/**
 * A script of the project's own on a Paper server (ADR 0144 A8, B1109): what it names beyond the
 * Paper typings, the part of the Script API the Paper runtime's script host has.
 *
 * The script is checked twice by the TypeScript service (main; `platform.scripting`): against
 * the Paper typings, which the service holds itself and is asked for by name
 * (`PAPER_TYPINGS_REQUEST`), and against `msm-runtime.d.ts`. What only the first check reports
 * is what a Paper server lacks: a member (`Entity.kill`, `msm.log.info`), an event
 * (`the event key.pressed`) or a type (`Vehicle`), in source order. A mistake both checks
 * report (a misspelt member, a wrong type) is the script's own and says nothing about Paper.
 * The check is static: a name reached through `any` is not seen, and the Paper host then
 * stops that script with a line in the server's log.
 *
 * This module is loaded by `import()` only (the session's Paper export and preview, the Script
 * Studio's line under More options), so it stays out of first paint.
 *
 * @packageDocumentation
 */

import type { Project, ResourceLocation } from '@msm/core';
import {
  paperScriptNeedsModSentence,
  paperScriptRequires,
  paperScriptVerdicts,
} from '@msm/exporters/paper-plugin';
import type { OutputFile } from '@msm/plugin-api';
import { SCRIPT_API, SCRIPT_KIND, scriptPath } from '@msm/plugin-scripting';
import { PAPER_TYPINGS_REQUEST } from '../../../shared/paper-typings';
import type { ScriptDiagnostic } from '../../../shared/platform';
import type { ScriptingChecker } from './scripting-problems';

const capitalise = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

let owners: Map<string, string> | undefined;

/**
 * How a script names the owner of a member the typings declare on a global or one of its
 * namespaces: the interface `MsmLog` is `msm.log` (`generateTypings` names them so).
 */
function globalOwners(): Map<string, string> {
  if (owners !== undefined) return owners;
  const out = new Map<string, string>();
  const walk = (
    type: string,
    path: string,
    members: Record<string, { kind: string; members?: unknown }>,
  ): void => {
    out.set(type, path);
    for (const [name, member] of Object.entries(members)) {
      if (member.kind !== 'namespace') continue;
      walk(`${type}${capitalise(name)}`, `${path}.${name}`, member.members as typeof members);
    }
  };
  for (const [name, global] of Object.entries(SCRIPT_API.globals)) {
    walk(capitalise(name), name, global.members);
  }
  owners = out;
  return out;
}

const MISSING_PROPERTY = /Property '([^']+)' does not exist on type '([^']+)'/;
const MISSING_EVENT = /Argument of type '"([^"]+)"' is not assignable/;
const MISSING_NAME =
  /Cannot find name '([^']+)'|has no exported member (?:named )?'([^']+)'|Cannot find namespace '([^']+)'/;

/**
 * What a diagnostic of the Paper check names, as the Script API names it, or `null` for one
 * that only follows from another (a handler's parameter left untyped by an unknown event).
 */
export function paperOutsideName(diagnostic: Pick<ScriptDiagnostic, 'message'>): string | null {
  const property = MISSING_PROPERTY.exec(diagnostic.message);
  if (property !== null) {
    const [, name, type] = property as unknown as [string, string, string];
    if (!/^[A-Za-z_$][\w$]*$/.test(type)) return name;
    return `${globalOwners().get(type) ?? type}.${name}`;
  }
  const event = MISSING_EVENT.exec(diagnostic.message);
  if (event !== null) return `the event ${event[1]}`;
  const name = MISSING_NAME.exec(diagnostic.message);
  if (name !== null) return name[1] ?? name[2] ?? name[3] ?? null;
  return null;
}

const keyOf = (diagnostic: ScriptDiagnostic): string =>
  `${diagnostic.tsCode}:${diagnostic.offset.start}:${diagnostic.offset.end}:${diagnostic.message}`;

/**
 * The Script API globals, members and events `source` names that a Paper server does not have,
 * in source order, each once; empty for a script that may go into a Paper plugin.
 *
 * @param checker - The TypeScript service; `undefined` throws (nothing can be said).
 * @param source - The script's TypeScript text.
 * @param name - The script's lowered path (`msm/<ns>/script/<path>.ts`), as the live check
 *   names it, so both share the service's memo.
 * @param fullTypings - `msm-runtime.d.ts` (the session's `scriptTypings`).
 * @throws Error Without a checker, or when the service fails.
 */
export async function paperScriptOutside(
  checker: ScriptingChecker | undefined,
  source: string,
  name: string,
  fullTypings: string,
): Promise<string[]> {
  if (checker === undefined) throw new Error('No TypeScript service: the script was not checked.');
  // The lowered file ends with a line break the live check does not send.
  const text = source.replace(/\n$/, '');
  const [onPaper, everywhere] = await Promise.all([
    checker.check(text, name, PAPER_TYPINGS_REQUEST),
    checker.check(text, name, fullTypings),
  ]);
  const known = new Set(everywhere.map(keyOf));
  const fresh = onPaper
    .filter((diagnostic) => !known.has(keyOf(diagnostic)))
    .sort((a, b) => a.offset.start - b.offset.start);
  const names = new Set<string>();
  for (const diagnostic of fresh) {
    const named = paperOutsideName(diagnostic);
    if (named !== null) names.add(named);
  }
  if (names.size === 0 && fresh.length > 0) {
    // Nothing recognised: name the place itself, so the script is still refused by a name.
    const [first] = fresh as [ScriptDiagnostic];
    const place = text.slice(first.offset.start, first.offset.end).split('\n')[0]?.trim() ?? '';
    names.add(place === '' ? 'something a Paper server does not have' : place.slice(0, 60));
  }
  return [...names];
}

/** The lowered path of a script, `msm/<ns>/script/<path>.ts`. */
function pathOf(id: string): string {
  const colon = id.indexOf(':');
  return scriptPath(id.slice(0, colon), id.slice(colon + 1));
}

/** A script element's lines; empty when its data is not `{ lines: string[] }`. */
function linesOf(data: unknown): string[] {
  const lines = (data as { lines?: unknown } | null)?.lines;
  return Array.isArray(lines) ? lines.filter((line) => typeof line === 'string') : [];
}

/** What {@link paperScriptLine} says for a script that may go into a Paper plugin. */
export const PAPER_SCRIPT_RUNS = 'runs.';

/** What {@link paperScriptLine} reads. */
export interface PaperScriptLineInput {
  /** The TypeScript service (`window.msm.scripting`). */
  checker: ScriptingChecker;
  /** `msm-runtime.d.ts`. */
  typings: string;
  /** The open project: the scripts the one shown may `require`. */
  project: Project;
  /** The script shown. */
  id: ResourceLocation;
  /** Its text as the editor has it now. */
  source: string;
}

/**
 * The Script Studio's words after "On a Paper server:" (under More options): "runs." or the
 * sentence the Paper export refuses the script with, "The script <id> uses <member>, which needs
 * MSM’s Fabric mod.". The same rule as the export: the script's own names first, then the
 * scripts it `require`s (only those are checked, as they are saved).
 *
 * @throws Error When the TypeScript service fails.
 */
export async function paperScriptLine(input: PaperScriptLineInput): Promise<string> {
  const sources = new Map<string, string>();
  for (const namespace of input.project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== SCRIPT_KIND) continue;
      sources.set(pathOf(element.id), linesOf(element.data).join('\n'));
    }
  }
  const own = pathOf(input.id);
  sources.set(own, input.source);
  // Only the script and what it reaches through relative requires.
  const files: OutputFile[] = [];
  const checks = new Map<string, readonly string[]>();
  const pending = [own];
  for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
    const source = sources.get(path);
    if (source === undefined || checks.has(path)) continue;
    checks.set(path, await paperScriptOutside(input.checker, source, path, input.typings));
    files.push({
      path,
      contents: new TextEncoder().encode(source),
      layer: 'msm',
      language: 'typescript',
    });
    pending.push(...paperScriptRequires(path, source));
  }
  const uses = paperScriptVerdicts(files, checks).get(own);
  return uses === null || uses === undefined
    ? PAPER_SCRIPT_RUNS
    : paperScriptNeedsModSentence(input.id, uses).replaceAll("'", '’');
}
