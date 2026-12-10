/**
 * Where each rule runs (ADR 0144 D1, D2, D6, D8): `ruleRoutes(books, elements, target, host)`
 * says, for every enabled rule of every book, its route on the given host, whether it runs on a
 * Paper server and, when not, why in plain words. Pure: no I/O, the same input gives the same
 * output. The lowering, the Paper sidecar, the export card and the Rule book Studio read it, so
 * they never disagree.
 *
 * Routes (ADR 0144 D1, with the user's word of 2026-12-08, "for now use paper for whatever
 * fabric cant do"):
 *
 * - **Fabric** (`msm_runtime` present): every rule keeps today's route, `event` (a plain part on
 *   a project thing's definition) or `script`; the function route is never chosen, so a Fabric
 *   lowering does not change.
 * - **Paper** and **vanilla** (a data pack or a Map with no mod): a rule on a games trigger whose
 *   whole hook is made of the function table's steps, conditions and values (D2's four
 *   conditions) takes the `function` route; every other rule keeps today's route (on Paper the
 *   script is run by the plugin's script host, D3; in a vanilla export it does not play).
 *   D2's condition 4 counts only the hook's rules that run on a Paper server (A1): a rule left
 *   out there is in no script and no function, so it does not hold the others on the script.
 *   The function hooks are the same on Paper and in a vanilla export (one sidecar, A3).
 *   Four player triggers are hooks too (A9, B1110): a player joining, dying, respawning and
 *   "every few seconds for each player", each one hook across every book, fired by the
 *   overlay's tick function from scores (`compile/players.ts`) on a target that has the
 *   criteria.
 *
 * `runs` says whether the rule plays on the host asked for: always with the Fabric mod; on a
 * Paper server unless a part of it needs the mod (`needs`); in a vanilla export only on the
 * function route.
 *
 * A rule whose trigger is unknown is left out (the compiler reports it). Other errors are left
 * to the compiler: a rule that it refuses still gets a route here, and its error stops the
 * export anyway.
 */
import type { Element, Json, JsonObject, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import {
  asArray,
  asObject,
  bookRules,
  conditionList,
  num,
  ruleEnabled,
  stepList,
  str,
} from './book';
import {
  BLOCK_KIND,
  COMMAND_KIND,
  CONDITIONS,
  conditionById,
  EFFECT_KIND,
  ENTITY_KIND,
  ITEM_KIND,
  KEY_BIND_KIND,
  type PaperSupport,
  placeById,
  type SlotSpec,
  STEPS,
  stepById,
  type TriggerEntry,
  triggerById,
  VALUES,
  VEHICLE_KIND,
  valueById,
  whoById,
} from './catalogue';
import { hasFunctionForms } from './compile/games';
import { namesFromElements } from './compile/index';
import { plainActions } from './compile/plain';
import { hasPlayerHookFacts, playerHook } from './compile/players';
import { elementIndex } from './element-index';
import { ruleSentence } from './sentence';

/** The three routes of ADR 0144 D1. */
export type RuleRouteName = 'event' | 'function' | 'script';

/** Where a project is played: with MSM's Fabric mod, on a Paper server, or with no mod. */
export type RuleHost = 'fabric' | 'paper' | 'vanilla';

/** One enabled rule's route (the sidecar's row, ADR 0144 D8). */
export interface RuleRoute {
  /** The rule book's element id. */
  readonly book: ResourceLocation;
  /** The rule's index in the book's `rules`. */
  readonly index: number;
  /** The rule's key. */
  readonly key: string;
  /** The rule in plain words, as the Rule book Studio reads it. */
  readonly sentence: string;
  /** Its route on the host asked for. */
  readonly route: RuleRouteName;
  /** Whether it runs on a Paper server (ADR 0144 D6). */
  readonly paper: boolean;
  /** Present only when `paper` is false: the first part that cannot run, in plain words. */
  readonly needs?: string;
  /**
   * Whether it plays on the host asked for (ADR 0144 A1): with the Fabric mod always; on a Paper
   * server when `paper`; in a vanilla export only when its route is `function`.
   */
  readonly runs: boolean;
}

/** Why a rule that runs on a Paper server does not play in a vanilla export, in plain words. */
export const DATAPACK_NEEDS = "This rule needs MSM's Fabric mod or a Paper server.";

/** Every enabled rule's route, in book order and then rule order. */
export interface RuleRoutes {
  readonly host: RuleHost;
  readonly rules: readonly RuleRoute[];
  /** The same rows by book id, in book order. */
  readonly byBook: ReadonlyMap<ResourceLocation, readonly RuleRoute[]>;
}

/**
 * The format actions a project command's event may hold on a Paper server (ADR 0144 D5): every
 * action a step that runs on Paper compiles to when plain, and `run_script`, read from the
 * catalogue.
 */
export const PAPER_COMMAND_EVENT_ACTIONS: readonly string[] = Object.freeze(
  [
    ...new Set([
      ...STEPS.filter((step) => step.paper === true && step.action !== undefined).map(
        (step) => step.action as string,
      ),
      'run_script',
    ]),
  ].sort(),
);

/** What a rule about a project thing only MSM's Fabric mod carries needs, by the thing's kind. */
const KIND_NEEDS: Readonly<Record<string, string>> = {
  [BLOCK_KIND]: "A rule about your own blocks needs MSM's Fabric mod.",
  [ITEM_KIND]: "A rule about your own items needs MSM's Fabric mod.",
  [ENTITY_KIND]: "A rule about your own mobs needs MSM's Fabric mod.",
  [EFFECT_KIND]: "A rule about your own effects needs MSM's Fabric mod.",
  [KEY_BIND_KIND]: "A rule about your own keys needs MSM's Fabric mod.",
  [VEHICLE_KIND]: "A rule about your own vehicles needs MSM's Fabric mod.",
};

/**
 * The kinds a trigger's subject may be among the project's elements: its own subject kinds, or
 * for a trigger on any block, item or mob (no subject kinds) the kinds only the mod carries.
 */
const subjectKindsOf = (trigger: TriggerEntry): readonly string[] =>
  trigger.subjectKinds.length > 0 ? trigger.subjectKinds : Object.keys(KIND_NEEDS);

/** The kinds of project things only MSM's Fabric mod carries that a rule may name in a slot. */
const STAT_KIND = 'msm:stat';
const GAME_RULE_KIND = 'msm:game_rule';
/** What a rule that changes or reads a project statistic needs (ADR 0144 A4, PR7). */
const STAT_NEEDS = "A rule about your own statistics needs MSM's Fabric mod.";

const STEP_ORDER = new Map(STEPS.map((entry, index) => [entry.id, index]));
const CONDITION_ORDER = new Map(CONDITIONS.map((entry, index) => [entry.id, index]));
const VALUE_ORDER = new Map(VALUES.map((entry, index) => [entry.id, index]));

/** The parts a rule uses, and whether they all fit a data pack function (ADR 0144 D2). */
class RuleParts {
  readonly steps = new Set<string>();
  readonly conditions = new Set<string>();
  readonly values = new Set<string>();
  /** Cleared by the first part, shape or reading that needs the script. */
  functionRoute = true;
  /** What a step or condition needs by its shape, not its catalogue entry, by entry id. */
  readonly shapeNeeds = new Map<string, string>();
  private readonly isKind: (id: string, kind: string) => boolean;

  constructor(rule: JsonObject, isKind: (id: string, kind: string) => boolean) {
    this.isKind = isKind;
    this.conditionsOf(asObject(rule.only_if));
    this.stepsOf(rule, 'do');
  }

  private stepsOf(owner: JsonObject, field: string): void {
    for (const { step } of stepList(owner, field)) this.step(step);
  }

  private step(step: JsonObject): void {
    const id = str(step, 'step') ?? '';
    this.steps.add(id);
    const entry = stepById(id);
    if (entry === undefined) {
      this.functionRoute = false;
      return;
    }
    if (!entry.functionRoute) this.functionRoute = false;
    // A command's own words are written as they are: a reading in them needs the script.
    if (id === 'run_command' && asArray(step.command).some((piece) => typeof piece !== 'string')) {
      this.functionRoute = false;
    }
    this.slots(id, entry.slots, step, entry.defaultWho);
    if (id === 'if') {
      this.conditionsOf(step);
      this.stepsOf(step, 'else');
    }
    if (entry.logic) this.stepsOf(step, 'do');
  }

  private conditionsOf(owner: JsonObject | undefined): void {
    for (const { condition } of conditionList(owner).conditions) {
      const id = str(condition, 'condition') ?? '';
      this.conditions.add(id);
      const entry = conditionById(id);
      if (entry === undefined) {
        this.functionRoute = false;
        continue;
      }
      if (!entry.functionRoute) this.functionRoute = false;
      this.slots(id, entry.slots, condition, undefined);
    }
  }

  private slots(
    id: string,
    slots: readonly SlotSpec[],
    object: JsonObject,
    defaultWho: string | undefined,
  ): void {
    for (const slot of slots) {
      const value = object[slot.name];
      switch (slot.type) {
        case 'number':
        case 'seconds':
        case 'percent':
        case 'game_rule_value':
          // Literal numbers (and true or false) only; a reading in a number needs the script.
          if (value !== undefined && typeof value !== 'number' && typeof value !== 'boolean') {
            this.reading(value, false);
          }
          break;
        case 'text':
          for (const piece of asArray(value)) {
            if (typeof piece !== 'string') this.reading(piece, true);
          }
          break;
        case 'counter':
          this.functionRoute = false;
          break;
        case 'stat':
          // A project statistic has no statistic on a Paper server (ADR 0144 A4, PR7).
          if (typeof value === 'string' && this.isKind(value, STAT_KIND)) {
            this.shapeNeeds.set(id, STAT_NEEDS);
          }
          break;
        case 'game_rule':
          // A project game rule is the mod's: no data pack command knows it.
          if (typeof value === 'string' && this.isKind(value, GAME_RULE_KIND)) {
            this.functionRoute = false;
          }
          break;
        case 'place':
          if (value !== undefined || slot.name !== 'center') this.place(value ?? 'here');
          break;
        case 'who':
          if (value === undefined && slot.name !== 'who' && slot.optional === true) break;
          this.who(value ?? defaultWho ?? 'player');
          break;
        default:
          break;
      }
    }
  }

  /** A reading: only a score or timer piece of a text fits a function (ADR 0144 D2). */
  private reading(value: Json, inText: boolean): void {
    const object = asObject(value);
    const id = str(object, 'value') ?? '';
    this.values.add(id);
    const entry = valueById(id);
    if (entry === undefined || object === undefined || !inText || !entry.functionRoute) {
      this.functionRoute = false;
    }
    if (entry === undefined || object === undefined) return;
    for (const slot of entry.slots) {
      if (slot.type === 'who' && object[slot.name] !== undefined) this.who(object[slot.name]);
    }
    for (const side of ['a', 'b']) {
      const part = object[side];
      if (part !== undefined && typeof part !== 'number') this.reading(part, false);
    }
  }

  private place(value: Json | undefined): void {
    const object = asObject(value);
    const id = typeof value === 'string' ? value : (str(object, 'place') ?? '');
    if (placeById(id)?.functionRoute !== true) this.functionRoute = false;
    if (id === 'offset') this.place(object?.from ?? 'here');
  }

  private who(value: Json | undefined): void {
    const id = typeof value === 'string' ? value : (str(asObject(value), 'who') ?? '');
    if (whoById(id)?.functionRoute !== true) this.functionRoute = false;
  }
}

const needsOf = (support: PaperSupport | undefined): string | undefined =>
  support === undefined || support === true ? undefined : support.needs;

/** The first part of a rule, in catalogue order, that cannot run on a Paper server. */
function paperNeeds(
  trigger: TriggerEntry,
  subject: Element | undefined,
  parts: RuleParts,
): string | undefined {
  const fromTrigger = needsOf(trigger.paper);
  if (fromTrigger !== undefined) return fromTrigger;
  if (subject !== undefined && KIND_NEEDS[subject.kind] !== undefined) {
    return KIND_NEEDS[subject.kind];
  }
  const first = (
    ids: ReadonlySet<string>,
    order: ReadonlyMap<string, number>,
    byId: (id: string) => { readonly paper: PaperSupport } | undefined,
  ): string | undefined =>
    [...ids]
      .filter((id) => order.has(id))
      .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
      .map((id) => needsOf(byId(id)?.paper) ?? parts.shapeNeeds.get(id))
      .find((needs) => needs !== undefined);
  return (
    first(parts.steps, STEP_ORDER, stepById) ??
    first(parts.conditions, CONDITION_ORDER, conditionById) ??
    first(parts.values, VALUE_ORDER, valueById)
  );
}

/** A rule read once: its trigger, subject, parts and where it sits. */
interface ReadRule {
  readonly book: Element;
  readonly index: number;
  readonly rule: JsonObject;
  readonly trigger: TriggerEntry;
  readonly subject: Element | undefined;
  readonly subjectId: string | undefined;
  readonly parts: RuleParts;
  /** What it needs to run on a Paper server, before its route is known. */
  readonly needs: string | undefined;
}

/**
 * The route, Paper support and reason of every enabled rule of `books` on `host`. Books are taken
 * in the order given, as `compileRuleBooks` takes them. `target` is the target compiled for: a
 * target without the function route's command forms (`TargetFacts.commands.forms`) keeps every
 * rule on today's routes.
 */
export function ruleRoutes(
  books: readonly Element[],
  elements: readonly Element[],
  target: TargetFacts,
  host: RuleHost,
): RuleRoutes {
  const names = namesFromElements(elements);
  const project = elementIndex(elements);
  const isKind = (id: string, kind: string): boolean => project.has(id, kind);
  const read: ReadRule[] = [];
  for (const book of books) {
    for (const { rule, index } of bookRules(asObject(book.data) ?? {})) {
      if (!ruleEnabled(rule)) continue;
      const when = asObject(rule.when);
      const trigger = triggerById(str(when, 'trigger') ?? '');
      if (trigger === undefined) continue;
      const subjectId = str(when, 'subject');
      const subject =
        subjectId === undefined ? undefined : project.get(subjectId, subjectKindsOf(trigger));
      const parts = new RuleParts(rule, isKind);
      read.push({
        book,
        index,
        rule,
        trigger,
        subject,
        subjectId,
        parts,
        needs: paperNeeds(trigger, subject, parts),
      });
    }
  }

  // A games hook (subject, trigger and one block phase) takes the function route only when every
  // enabled rule on it that runs on a Paper server, in every book, fits (ADR 0144 D2, condition
  // 4, as A1 counts it); never on Fabric, and never on a target without the forms. So does each
  // of the four player triggers the overlay's tick function fires (A9), which has no subject.
  const forms = hasFunctionForms(target);
  const playerHooks = forms && hasPlayerHookFacts(target);
  const onHook = (trigger: TriggerEntry): boolean =>
    trigger.signal !== undefined || (playerHooks && playerHook(trigger.id) !== undefined);
  const hookKey = (entry: ReadRule): string =>
    `${entry.trigger.id}|${entry.subjectId ?? ''}|${num(asObject(asObject(entry.rule.when)?.options), 'phase') ?? ''}`;
  const hookFits = new Map<string, boolean>();
  for (const entry of read) {
    if (!onHook(entry.trigger) || entry.needs !== undefined) continue;
    const key = hookKey(entry);
    hookFits.set(key, (hookFits.get(key) ?? true) && entry.parts.functionRoute);
  }

  // Today's plain-or-script choice on a definition trigger, by book part (one book's rules on one
  // subject and trigger), as `compileRuleBooks` makes it.
  const partPlain = new Map<string, boolean>();
  const partKey = (entry: ReadRule): string =>
    `${entry.book.id}|${entry.subjectId ?? ''}|${entry.trigger.id}`;
  for (const entry of read) {
    if (entry.trigger.definition === undefined || entry.trigger.signal !== undefined) continue;
    const key = partKey(entry);
    const plain = plainActions(entry.rule, entry.trigger) !== undefined;
    partPlain.set(key, (partPlain.get(key) ?? true) && plain);
  }

  const routeOf = (entry: ReadRule): RuleRouteName => {
    const { trigger } = entry;
    if (onHook(trigger)) {
      return host !== 'fabric' &&
        forms &&
        entry.needs === undefined &&
        hookFits.get(hookKey(entry)) === true
        ? 'function'
        : 'script';
    }
    if (trigger.definition === undefined) return 'script';
    const isPlain = partPlain.get(partKey(entry)) === true;
    const unusable =
      trigger.definition.unusableWith !== undefined &&
      asObject(entry.subject?.data)?.[trigger.definition.unusableWith] !== undefined;
    const toListener =
      trigger.scriptEvent !== undefined &&
      (unusable || (!isPlain && trigger.definition.bridge !== true));
    return isPlain && !toListener ? 'event' : 'script';
  };

  const rules: RuleRoute[] = [];
  const byBook = new Map<ResourceLocation, RuleRoute[]>();
  for (const entry of read) {
    const route = routeOf(entry);
    let needs = entry.needs;
    // A project command's event runs on Paper with the actions of ADR 0144 D5 only.
    if (needs === undefined && route === 'event') {
      const actions = plainActions(entry.rule, entry.trigger) ?? [];
      const outside = actions.some(
        (action) => !PAPER_COMMAND_EVENT_ACTIONS.includes(str(action, 'type') ?? ''),
      );
      if (entry.subject?.kind !== COMMAND_KIND || outside) {
        needs = "This rule needs MSM's Fabric mod.";
      }
    }
    const row: RuleRoute = {
      book: entry.book.id,
      index: entry.index,
      key: str(entry.rule, 'key') ?? '',
      sentence: ruleSentence(entry.rule, names),
      route,
      paper: needs === undefined,
      ...(needs === undefined ? {} : { needs }),
      runs:
        host === 'fabric' || (needs === undefined && (host === 'paper' || route === 'function')),
    };
    rules.push(row);
    let list = byBook.get(entry.book.id);
    if (list === undefined) {
      list = [];
      byBook.set(entry.book.id, list);
    }
    list.push(row);
  }
  return { host, rules, byBook };
}
