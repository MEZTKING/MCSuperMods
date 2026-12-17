/**
 * Bedrock's field notes and Things to fix (ADR 0160 D3; B1436), worked out from the project's
 * Bedrock plan (`plan-store.ts`, B1432). Pure: no React, no window.
 *
 * - {@link elementNotes}: what one element's Studio says. A line with `at` is a note at that
 *   field; when every field of a group (an object's keys, a list's items) has one, the group says
 *   it once at its head instead. A line with `section: 'name'` (and every identifier line) is said
 *   at the Name section; a line with another `section` once at that section; a whole element, or
 *   a part with neither, at the Studio's head.
 * - {@link bedrockProblems}: Things to fix's lines: `bedrock.left-out` (a warning, one a part,
 *   **Show me** to its field) and `bedrock.identifier` (an error in a mod made for Bedrock, a
 *   warning in one made for both), with **Fix it** through the rename with references where a
 *   name Bedrock takes exists ({@link bedrockSafeId}), and a namespace Bedrock refuses or keeps
 *   for itself on the mod's Pack settings.
 * - {@link keepToBedrockName}: the Name field's rule as the user types (lower case, the facts'
 *   replaced characters to their replacement, nothing else Bedrock does not take).
 *
 * In the lazy chunk of the field notes (ADR 0126 D4): nothing here is in the first paint.
 *
 * @packageDocumentation
 */

import type { Element, Json, Problem, Project, ResourceLocation } from '@msm/core';
import type { BedrockIdentifierFacts, BedrockLeftOutReason } from '@msm/plugin-api';
import type {
  BedrockProjectLine,
  BedrockProjectPlan,
  BedrockProjectPlanElement,
} from '../../../shared/bedrock-export';
import type { FormNotes, FormNotesHere, FormProblem } from '../forms/context';
import { bedrockLeftOutWords } from '../session/plain-problems-bedrock';
import type { BedrockPlanSession } from './plan-store';

/** The problem code of a part Bedrock leaves out or changes (`@msm/core`'s `ProblemCodes`). */
export const BEDROCK_LEFT_OUT = 'bedrock.left-out';
/** The problem code of a name or namespace Bedrock does not take (`ProblemCodes`). */
export const BEDROCK_IDENTIFIER = 'bedrock.identifier';
/** The well-known section of a part that is the element's name (plugin API 1.56.0). */
export const NAME_SECTION = 'name';

/** The reasons whose lines are about the element's name on Bedrock. */
const IDENTIFIER_REASONS: ReadonlySet<BedrockLeftOutReason> = new Set([
  'identifier-changed',
  'identifier-clash',
]);

/** The reasons that change a part on the way rather than leave it out. */
const CHANGE_REASONS: ReadonlySet<BedrockLeftOutReason> = new Set([
  'identifier-changed',
  'out-of-range',
  'formatting',
]);

/** What the field notes and their **Fix it** need of the window's project session. */
export interface BedrockNotesSession extends BedrockPlanSession {
  /** The rename with references, as one undo step (`ProjectSession.renameElement`). */
  renameElement(
    oldId: ResourceLocation,
    newId: ResourceLocation,
    options?: { kind?: string },
  ): { renamed: boolean };
}

/** One thing Bedrock leaves out or changes, in words. */
export interface BedrockNote {
  /** At its field: "Bedrock leaves this out: …" or "Bedrock changes this: …". */
  readonly text: string;
  /** At the Studio's head, naming the part: "Bedrock leaves out its ageing: …". */
  readonly headText: string;
  readonly reason: BedrockLeftOutReason;
  readonly at?: string;
}

/** What one element's Studio says about Bedrock (see the module comment). */
export interface ElementNotes extends FormNotes {
  /** The element, by `kind|id`. */
  readonly key: string;
  /** Notes said at a section, by its section id, once. */
  readonly sections: ReadonlyMap<string, readonly string[]>;
  /** Notes said at the Name section. */
  readonly name: readonly BedrockNote[];
  /** Notes said at the Studio's head: whole elements and parts with no place. */
  readonly head: readonly BedrockNote[];
  /** Every note said at a field (or a group's head), by pointer, for the Studio's head fallback. */
  readonly places: ReadonlyMap<string, readonly BedrockNote[]>;
  /** The element's identifier on Bedrock. */
  readonly bedrockId: string;
}

const isChange = (reason: BedrockLeftOutReason): boolean => CHANGE_REASONS.has(reason);

/** One line's note. */
export function lineNote(line: BedrockProjectLine): BedrockNote {
  const words = bedrockLeftOutWords(line);
  const change = isChange(line.reason);
  const text = `${change ? 'Bedrock changes this' : 'Bedrock leaves this out'}: ${words}`;
  const headText =
    line.part === undefined
      ? text
      : `${change ? 'Bedrock changes' : 'Bedrock leaves out'} ${line.part}: ${words}`;
  return line.at === undefined
    ? { text, headText, reason: line.reason }
    : { text, headText, reason: line.reason, at: line.at };
}

/** Whether a line is about the element's name on Bedrock. */
export function isNameLine(line: BedrockProjectLine): boolean {
  return line.section === NAME_SECTION || IDENTIFIER_REASONS.has(line.reason);
}

function escapeToken(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapeToken(token: string): string {
  return token.replace(/~1/g, '/').replace(/~0/g, '~');
}

/** The value at an RFC 6901 pointer, or `undefined`. */
export function valueAtPointer(value: Json | undefined, pointer: string): Json | undefined {
  if (pointer === '') return value;
  let current: Json | undefined = value;
  for (const raw of pointer.slice(1).split('/')) {
    const token = unescapeToken(raw);
    if (Array.isArray(current)) current = current[Number(token)];
    else if (typeof current === 'object' && current !== null) {
      current = Object.hasOwn(current, token) ? current[token] : undefined;
    } else return undefined;
  }
  return current;
}

function parentOf(pointer: string): string {
  return pointer.slice(0, pointer.lastIndexOf('/'));
}

/** The pointers of the children of the value at `pointer`: an object's keys, a list's items. */
function childrenOf(data: Json | undefined, pointer: string): string[] {
  const value = valueAtPointer(data, pointer);
  if (Array.isArray(value)) return value.map((_, index) => `${pointer}/${index}`);
  if (typeof value === 'object' && value !== null) {
    return Object.keys(value).map((key) => `${pointer}/${escapeToken(key)}`);
  }
  return [];
}

/** The words of a group every field of which Bedrock leaves out or changes. */
function groupNote(notes: readonly BedrockNote[], at: string): BedrockNote {
  const changes = notes.filter((note) => isChange(note.reason)).length;
  const lead =
    changes === notes.length
      ? 'Bedrock changes all of this'
      : changes === 0
        ? 'Bedrock leaves all of this out'
        : 'Bedrock leaves out or changes all of this';
  const words = [...new Set(notes.map((note) => note.text.slice(note.text.indexOf(': ') + 2)))];
  const text = words.length === 1 ? `${lead}: ${words[0]}` : `${lead}.`;
  return { text, headText: text, reason: notes[0]?.reason ?? 'not-yet', at };
}

/**
 * Notes by pointer with each group said once: while some object or list (not the element's
 * whole data) has two or more children and a note at every one of them, their notes become one
 * note at the group's head.
 */
export function groupedNotes(
  data: Json | undefined,
  notes: ReadonlyMap<string, readonly BedrockNote[]>,
): Map<string, BedrockNote[]> {
  const out = new Map<string, BedrockNote[]>([...notes].map(([at, list]) => [at, [...list]]));
  for (let changed = true; changed; ) {
    changed = false;
    const parents = [...new Set([...out.keys()].filter((at) => at !== '').map(parentOf))]
      .filter((parent) => parent !== '')
      .sort((a, b) => b.split('/').length - a.split('/').length);
    for (const parent of parents) {
      const children = childrenOf(data, parent);
      if (children.length < 2 || !children.every((child) => out.has(child))) continue;
      const merged = children.flatMap((child) => out.get(child) ?? []);
      for (const child of children) out.delete(child);
      out.set(parent, [...(out.get(parent) ?? []), groupNote(merged, parent)]);
      changed = true;
      break;
    }
  }
  return out;
}

/**
 * Where `value` sits in `data`, by identity (a Studio's part form gets a part of the element's
 * data): `''` for the data itself, a pointer for an object or list inside it, else `null`.
 */
export function notesBase(data: Json | undefined, value: Json | undefined): string | null {
  if (value === data) return '';
  if (typeof value !== 'object' || value === null) return null;
  const walk = (node: Json | undefined, at: string, depth: number): string | null => {
    if (node === value) return at;
    if (typeof node !== 'object' || node === null || depth > 32) return null;
    for (const [key, child] of Object.entries(node)) {
      const found = walk(child, `${at}/${escapeToken(key)}`, depth + 1);
      if (found !== null) return found;
    }
    return null;
  };
  return walk(data, '', 0);
}

/** The notes of a form whose value is `value`: those under its place, by pointer from it. */
function notesHere(
  data: Json | undefined,
  value: Json,
  fields: ReadonlyMap<string, readonly FormProblem[]>,
): FormNotesHere | undefined {
  const base = notesBase(data, value);
  if (base === null) return undefined;
  const here = new Map<string, readonly FormProblem[]>();
  for (const [at, list] of fields) {
    if (at === base || at.startsWith(`${base}/`)) here.set(at.slice(base.length), list);
  }
  return { base, fields: here };
}

/** The key of an element in the plan and in {@link ElementNotes}. */
export function elementKey(element: { readonly id: string; readonly kind: string }): string {
  return `${element.kind}|${element.id}`;
}

/** What one element's Studio says (see the module comment); `null` when the plan lacks it. */
export function elementNotes(
  element: Pick<Element, 'id' | 'kind' | 'data'>,
  planned: BedrockProjectPlanElement | undefined,
): ElementNotes | null {
  if (planned === undefined) return null;
  const at = new Map<string, BedrockNote[]>();
  const sections = new Map<string, string[]>();
  const name: BedrockNote[] = [];
  const head: BedrockNote[] = [];
  for (const line of planned.lines) {
    const note = lineNote(line);
    if (isNameLine(line)) name.push(note);
    else if (line.part === undefined) head.push(note);
    else if (line.at !== undefined) at.set(line.at, [...(at.get(line.at) ?? []), note]);
    else if (line.section !== undefined) {
      sections.set(line.section, [...(sections.get(line.section) ?? []), note.text]);
    } else head.push(note);
  }
  const places = groupedNotes(element.data, at);
  const fields = new Map<string, FormProblem[]>();
  for (const [pointer, notes] of places) {
    fields.set(
      pointer,
      notes.map((note) => ({ path: pointer, message: note.text, severity: 'warning' })),
    );
  }
  const found = new WeakMap<object, FormNotesHere | undefined>();
  const under = (value: Json | undefined): FormNotesHere | undefined => {
    if (typeof value !== 'object' || value === null) return undefined;
    if (!found.has(value)) found.set(value, notesHere(element.data, value, fields));
    return found.get(value);
  };
  return {
    key: elementKey(element),
    under,
    fields,
    places,
    sections,
    name,
    head,
    bedrockId: planned.bedrockId,
  };
}

// Names ------------------------------------------------------------------------------------

function splitId(id: string): [string, string] {
  const colon = id.indexOf(':');
  return colon < 0 ? ['minecraft', id] : [id.slice(0, colon), id.slice(colon + 1)];
}

/** Whether a namespace or a name keeps the facts' rule. */
function keepsRule(text: string, rules: BedrockIdentifierFacts | undefined): boolean {
  if (rules === undefined) return /^[a-z0-9_]+$/.test(text);
  return text !== '' && new RegExp(rules.pattern).test(text);
}

/**
 * The Name field's rule as the user types (ADR 0160 D3): lower case; spaces and the facts'
 * replaced characters (`/`, `-`, `.`) become the replacement (`_`); anything else Bedrock does
 * not take is dropped. One `:` between a namespace and a name is kept.
 */
export function keepToBedrockName(text: string, rules: BedrockIdentifierFacts): string {
  const one = (part: string): string => {
    let out = '';
    for (const char of part.toLowerCase()) {
      const next = rules.replaced.includes(char) || /\s/.test(char) ? rules.replacement : char;
      if (new RegExp(rules.pattern).test(next)) out += next;
    }
    return out;
  };
  const colon = text.indexOf(':');
  return colon < 0 ? one(text) : `${one(text.slice(0, colon))}:${one(text.slice(colon + 1))}`;
}

/**
 * A name Bedrock takes for an element whose name it changes or refuses, in the element's own
 * namespace and free in the mod and on Bedrock: the plan's Bedrock name, else it with `_2` to
 * `_9`. `undefined` when the namespace itself is the trouble or no such name is free.
 */
export function bedrockSafeId(
  element: { readonly id: string; readonly kind: string },
  planned: BedrockProjectPlanElement,
  plan: BedrockProjectPlan,
  project: Project,
  rules?: BedrockIdentifierFacts,
): ResourceLocation | undefined {
  const [namespace] = splitId(element.id);
  const [bedrockNamespace, bedrockName] = splitId(planned.bedrockId);
  if (bedrockNamespace !== namespace || !keepsRule(namespace, rules)) return undefined;
  if (rules?.reserved.includes(namespace) === true) return undefined;
  const taken = new Set<string>();
  for (const space of project.namespaces) for (const other of space.elements) taken.add(other.id);
  for (const other of plan.elements) {
    if (elementKey(other) !== elementKey(element)) taken.add(other.bedrockId);
  }
  for (let number = 1; number <= 9; number += 1) {
    const name = number === 1 ? bedrockName : `${bedrockName}_${number}`;
    const id = `${namespace}:${name}`;
    if (!keepsRule(name, rules) || taken.has(id) || id === element.id) continue;
    if (rules?.maxLength !== undefined && rules.maxLength !== null && id.length > rules.maxLength) {
      continue;
    }
    return id as ResourceLocation;
  }
  return undefined;
}

// Things to fix ----------------------------------------------------------------------------

/** **Fix it** on a name: the rename with references to a name Bedrock takes. */
export interface BedrockRenameFix {
  readonly element: { readonly id: ResourceLocation; readonly kind: string };
  readonly newId: ResourceLocation;
}

/** One line of Things to fix, with its **Fix it** when there is one. */
export interface BedrockFinding {
  readonly problem: Problem;
  readonly fix?: BedrockRenameFix;
}

/** What {@link bedrockProblems} reads. */
export interface BedrockProblemsInput {
  readonly project: Project;
  readonly plan: BedrockProjectPlan;
  /** A mod made for Bedrock alone, or for both. */
  readonly edition: 'bedrock' | 'both';
  /** The paired version's identifier rules, once main has given them. */
  readonly rules?: BedrockIdentifierFacts | undefined;
  /** An element's display name. */
  thingName(element: { readonly id: string; readonly kind: string }): string;
}

/** The kinds whose element holds the mod's Pack settings, where a namespace's finding opens. */
const PACK_SETTINGS_KINDS: readonly string[] = ['msm:mod', 'minecraft:pack_mcmeta'];

/** Whether an identifier line is only its namespace's trouble (said once for the namespace). */
function onlyNamespace(element: { id: string }, planned: BedrockProjectPlanElement): boolean {
  const [namespace, name] = splitId(element.id);
  const [bedrockNamespace, bedrockName] = splitId(planned.bedrockId);
  return namespace !== bedrockNamespace && name === bedrockName;
}

function identifierMessage(thing: string, line: BedrockProjectLine): string {
  const words = bedrockLeftOutWords(line);
  return line.reason === 'identifier-clash'
    ? `The name of ${thing} is not its own on Bedrock: ${words}`
    : `The name of ${thing} does not keep to Bedrock's rules: ${words}`;
}

function leftOutMessage(thing: string, line: BedrockProjectLine): string {
  const words = bedrockLeftOutWords(line);
  if (line.part === undefined) return `Bedrock leaves out ${thing}: ${words}`;
  return `${thing}: ${isChange(line.reason) ? 'Bedrock changes' : 'Bedrock leaves out'} ${line.part}. ${words}`;
}

/** The namespaces Bedrock refuses or keeps for itself, each with its sentence. */
function namespaceFindings(
  project: Project,
  rules: BedrockIdentifierFacts,
): { namespace: string; message: string }[] {
  const out: { namespace: string; message: string }[] = [];
  for (const space of project.namespaces) {
    if (space.elements.length === 0) continue;
    if (rules.reserved.includes(space.name)) {
      // Changes to Minecraft's own things live there by right; a new thing of the mod does not.
      if (space.elements.some((element) => element.kind.startsWith('msm:'))) {
        out.push({
          namespace: space.name,
          message: `The namespace ${space.name} belongs to Minecraft, so Bedrock refuses the new things in it. Give your mod a namespace of its own in Pack settings.`,
        });
      }
    } else if (!keepsRule(space.name, rules)) {
      out.push({
        namespace: space.name,
        message: `The namespace ${space.name} does not keep to Bedrock's rules: Bedrock names take only lower-case letters, digits and ${rules.replacement}. Change it in Pack settings.`,
      });
    }
  }
  return out;
}

/** Things to fix's Bedrock lines (see the module comment), in the plan's order. */
export function bedrockProblems(input: BedrockProblemsInput): BedrockFinding[] {
  const { project, plan, edition, rules } = input;
  const nameSeverity = edition === 'bedrock' ? 'error' : 'warning';
  const findings: BedrockFinding[] = [];
  for (const planned of plan.elements) {
    const ref = { id: planned.id as ResourceLocation, kind: planned.kind };
    const thing = input.thingName(ref);
    let fixed = false;
    for (const line of planned.lines) {
      if (isNameLine(line)) {
        if (line.reason === 'identifier-changed' && onlyNamespace(ref, planned)) continue;
        const problem: Problem = {
          severity: nameSeverity,
          code: BEDROCK_IDENTIFIER,
          message: identifierMessage(thing, line),
          elementId: ref.id,
          elementKind: ref.kind,
        };
        const newId: ResourceLocation | undefined = fixed
          ? undefined
          : bedrockSafeId(ref, planned, plan, project, rules);
        fixed ||= newId !== undefined;
        findings.push(
          newId === undefined ? { problem } : { problem, fix: { element: ref, newId } },
        );
        continue;
      }
      const problem: Problem = {
        severity: 'warning',
        code: BEDROCK_LEFT_OUT,
        message: leftOutMessage(thing, line),
        elementId: ref.id,
        elementKind: ref.kind,
      };
      if (line.part !== undefined && line.at !== undefined) problem.path = line.at;
      findings.push({ problem });
    }
  }
  if (rules !== undefined) {
    const settings = project.namespaces
      .flatMap((space) => space.elements)
      .find((element) => PACK_SETTINGS_KINDS.includes(element.kind));
    for (const { message } of namespaceFindings(project, rules)) {
      const problem: Problem = { severity: nameSeverity, code: BEDROCK_IDENTIFIER, message };
      if (settings !== undefined) {
        problem.elementId = settings.id;
        problem.elementKind = settings.kind;
      }
      findings.push({ problem });
    }
  }
  return findings;
}

/** The words of **Fix it** on a name. */
export const BEDROCK_RENAME_FIX_LABEL = 'Give it a name Bedrock takes';

/**
 * Runs a name's **Fix it** or the Name field's commit: the rename with references, as one undo
 * step. Returns `null` when done, else the sentence to show.
 */
export function renameForBedrock(
  session: Pick<BedrockNotesSession, 'renameElement'>,
  element: { readonly id: ResourceLocation; readonly kind: string },
  newId: string,
): string | null {
  try {
    const result = session.renameElement(element.id, newId as ResourceLocation, {
      kind: element.kind,
    });
    return result.renamed ? null : 'Another thing in your mod already has that name.';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
