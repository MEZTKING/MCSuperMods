/**
 * What a rule book gives the hosts without MSM's Fabric mod (ADR 0144 A2, A3), beside Fabric's
 * unchanged files: the sidecar, the run functions of the function-routed hooks and the Paper
 * script. `ruleRoutes` chooses each rule's route on each host; this module writes what follows
 * from it, and the expander hands the result to the kind's lowering on the book's copy
 * (`RULES_OVERLAY_FIELD`). Pure.
 *
 * - **The sidecar** (format 1): every enabled rule's route with the mod (`fabric`), on a Paper
 *   server (`paper`) and in a data pack or a Map (`datapack`), each `event`, `function`,
 *   `script` or `left_out`, with `needs` when it is left out somewhere; and `hooks`, the hook
 *   tags whose signal function the run functions stand in for, in rule order.
 * - **The run functions**: one a function-routed rule,
 *   `<book ns>:msm_rules/run/<book path>/<kind>/<subject path>/<hook>[/<phase>]/<rule key>`
 *   (the hook as the signal function names it), written by `FunctionWriter`; and the book's
 *   load function `<book ns>:msm_rules/load/<book path>`, only when a rule keeps a score of its
 *   own, which makes the objective `<book ns>.msm_rules`.
 * - **The four player triggers** (A9; `players.ts`): a rule on a player joining, dying,
 *   respawning or "every few seconds for each player" has the run function
 *   `<book ns>:msm_rules/run/<book path>/player/<hook>/<rule key>`, and the first book with one
 *   (the host) also carries the tick function that fires them all from scores, listed in
 *   `#minecraft:tick`, and the load function's lines that make those scores.
 * - **The Paper script**: the book's script with only the rules that run on a Paper server and
 *   are not functions there, from the same compiler (`compileRuleBooks` with `keep`). A rule
 *   whose script would read what the Paper host does not have (`paper-reads.ts`, B1106b) is left
 *   out there with its reason, and the rest of the book is kept.
 *
 * A rule the compiler refuses has a sidecar row (its error stops an export anyway) but no
 * function and no place in a script.
 */
import type { Element, Json, JsonObject, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import { asObject, bookRules, num, str } from '../book';
import { triggerById } from '../catalogue';
import { DATAPACK_NEEDS, type RuleRoute, ruleRoutes } from '../hosts';
import { FunctionWriter, type PhaseCheck, rulesObjective } from './function';
import {
  commandForm,
  fillForm,
  oneBlockObjective,
  oneBlockPhaseHolder,
  piecesText,
  type Signal,
  signalFunctionId,
  signalTagId,
} from './games';
import { compileRuleBooks, gamesContext } from './index';
import {
  paperProfileNeeds,
  paperScriptOutsideProfile,
  RULES_SCRIPT_PROFILE,
  type RulesScriptProfile,
} from './paper-reads';
import {
  everyTicks,
  type PlayerHookRules,
  playerHook,
  playerRunFunctionId,
  writePlayerHooks,
} from './players';

/** The sidecar's format (ADR 0144 A3). */
export const RULES_SIDECAR_FORMAT = 1;

/** What one book's copy carries for the hosts without the mod; every member plain JSON. */
export interface BookOverlay {
  /** The data pack functions, by id, each as its lines. */
  readonly functions: Record<string, string[]>;
  /** The id of the load function among them, when a rule keeps a score of its own. */
  readonly load?: string;
  /** The id of the tick function among them, on the book that hosts the player triggers. */
  readonly tick?: string;
  /** The objectives and boss bars the functions name, for the function checker. */
  readonly names: { readonly objective: string[]; readonly bossbar: string[] };
  /** The Paper script's lines, when a rule runs from the script on a Paper server. */
  readonly script?: string[];
  /** The sidecar file's contents. */
  readonly sidecar: JsonObject;
}

const namespaceOf = (id: string): string => id.slice(0, id.indexOf(':'));
const pathOf = (id: string): string => id.slice(id.indexOf(':') + 1);

const SIGNAL_PREFIX = ':msm_rules/signal/';

/** The run function of a rule on a hook: the hook as its signal function names it. */
export function runFunctionId(bookId: string, signal: Signal, key: string): string {
  const signalId = signalFunctionId(signal);
  const hook = signalId.slice(signalId.indexOf(SIGNAL_PREFIX) + SIGNAL_PREFIX.length);
  return `${namespaceOf(bookId)}:msm_rules/run/${pathOf(bookId)}/${hook}/${key}`;
}

/** A book's load function, which makes the objective its rules keep scores on. */
export const loadFunctionId = (bookId: string): string =>
  `${namespaceOf(bookId)}:msm_rules/load/${pathOf(bookId)}`;

/**
 * The overlay of every book with an enabled rule, by book id. Books are taken in the order
 * given, as `compileRuleBooks` takes them. `profile` is what the Paper host has (the committed
 * Rules profile; a test passes a smaller one to see the safety net work).
 */
export function compileOverlays(
  books: readonly Element[],
  elements: readonly Element[],
  target: TargetFacts,
  profile: RulesScriptProfile = RULES_SCRIPT_PROFILE,
): Map<ResourceLocation, BookOverlay> {
  const rowKey = (book: string, index: number): string => `${book}|${index}`;
  const rows = (host: 'fabric' | 'paper' | 'vanilla'): Map<string, RuleRoute> =>
    new Map(
      ruleRoutes(books, elements, target, host).rules.map((row) => [
        rowKey(row.book, row.index),
        row,
      ]),
    );
  const fabric = rows('fabric');
  const paper = rows('paper');
  const vanilla = rows('vanilla');

  // The Paper scripts; `keep` also sees every rule the compiler accepts into a script group.
  const accepted = new Set<string>();
  /** Rules a Paper script would read something of the profile lacks, with the first read. */
  const outside = new Map<string, string>();
  const compilePaper = () =>
    compileRuleBooks(books, elements, target, (book, index) => {
      const key = rowKey(book, index);
      accepted.add(key);
      const row = paper.get(key);
      return row?.runs === true && row.route !== 'function' && !outside.has(key);
    });
  let compiled = compilePaper();
  // The safety net (B1106b): a rule whose script reads what a Paper server's script host does not
  // have is left out by name, and the rest of its book is compiled again without it, so the host
  // never refuses the whole book at its first event.
  const indexByKey = new Map<string, number>();
  for (const row of paper.values()) indexByKey.set(`${row.book}|${row.key}`, row.index);
  for (const [bookId, lines] of compiled.scripts) {
    for (const [ruleKey, what] of paperScriptOutsideProfile(lines, profile)) {
      const index = indexByKey.get(`${bookId}|${ruleKey}`);
      if (index !== undefined) outside.set(rowKey(bookId, index), what);
    }
  }
  if (outside.size > 0) compiled = compilePaper();

  const byId = new Map(elements.map((element) => [element.id as string, element]));
  const games = gamesContext(byId, target);
  const overlays = new Map<ResourceLocation, BookOverlay>();
  // The four player triggers (A9): every book's run functions, fired by the host's tick function.
  const players = {
    joined: [] as string[],
    died: [] as string[],
    respawned: [] as string[],
    every: [] as { book: string; ticks: number; functions: string[] }[],
  } satisfies PlayerHookRules;
  let playersHost: ResourceLocation | undefined;
  for (const book of books) {
    const writer = new FunctionWriter(target, games, namespaceOf(book.id));
    const hooks = new Map<string, { functions: string[]; signal: string; tag: string }>();
    const rules: JsonObject[] = [];
    // The interval the book's "every few seconds" rules share: its first rule's (R16).
    let everyInterval: number | undefined;
    for (const { rule, index } of bookRules(asObject(book.data) ?? {})) {
      const key = rowKey(book.id, index);
      const onPaper = paper.get(key);
      const onFabric = fabric.get(key);
      const inPack = vanilla.get(key);
      if (onPaper === undefined || onFabric === undefined || inPack === undefined) continue;
      const playerOn = playerHook(str(asObject(rule.when), 'trigger') ?? '');
      if (playerOn === 'every' && accepted.has(key)) {
        everyInterval ??= everyTicks(
          num(asObject(asObject(rule.when)?.options), 'interval_seconds'),
        );
      }
      const read = outside.get(key);
      const paperRuns = onPaper.runs && read === undefined;
      const needs =
        read !== undefined
          ? paperProfileNeeds(read)
          : paperRuns
            ? inPack.runs
              ? undefined
              : DATAPACK_NEEDS
            : onPaper.needs;
      rules.push({
        datapack: inPack.runs ? inPack.route : 'left_out',
        fabric: onFabric.route,
        key: onPaper.key,
        ...(needs === undefined ? {} : { needs }),
        paper: paperRuns ? onPaper.route : 'left_out',
        sentence: onPaper.sentence,
      });
      if (onPaper.route !== 'function' || !accepted.has(key)) continue;
      if (playerOn !== undefined) {
        // Run as the player at their place by the tick function, so "here" needs no line.
        const id = playerRunFunctionId(book.id, playerOn, onPaper.key);
        writer.rule(id, rule, onPaper.sentence, false);
        playersHost ??= book.id;
        if (playerOn !== 'every') {
          players[playerOn].push(id);
          continue;
        }
        const last = players.every[players.every.length - 1];
        if (last?.book === book.id) {
          last.functions.push(id);
        } else {
          players.every.push({
            book: book.id,
            ticks: everyInterval ?? everyTicks(undefined),
            functions: [id],
          });
        }
        continue;
      }
      const when = asObject(rule.when);
      const trigger = triggerById(str(when, 'trigger') ?? '');
      const subject = str(when, 'subject');
      if (trigger?.signal === undefined || subject === undefined) continue;
      const phase = num(asObject(when?.options), 'phase');
      const signal: Signal = {
        subject,
        on: trigger.signal,
        ...(phase === undefined ? {} : { phase }),
      };
      const id = runFunctionId(book.id, signal, onPaper.key);
      let check: PhaseCheck | undefined;
      if (phase !== undefined) {
        // One phase of a one block: its phase holder counts from 0 (B552).
        check = {
          holder: oneBlockPhaseHolder(subject),
          objective: oneBlockObjective(subject),
          value: phase - 1,
        };
      }
      writer.rule(id, rule, onPaper.sentence, trigger.actors.includes('player'), check);
      const signalId = signalFunctionId(signal);
      let hook = hooks.get(signalId);
      if (hook === undefined) {
        hook = { functions: [], signal: signalId, tag: signalTagId(signal) };
        hooks.set(signalId, hook);
      }
      hook.functions.push(id);
    }
    if (rules.length === 0) continue;
    const functions: Record<string, string[]> = {};
    for (const [id, lines] of writer.functions) functions[id] = lines;
    let load: string | undefined;
    if (writer.usesObjective) {
      const form = commandForm(target, 'objective_add');
      const pieces =
        form === undefined
          ? undefined
          : fillForm(form, {
              objective: { text: rulesObjective(namespaceOf(book.id)) },
              criterion: { text: 'dummy' },
            });
      const line = pieces === undefined ? undefined : piecesText(pieces);
      if (line !== undefined) {
        load = loadFunctionId(book.id);
        functions[load] = [line];
      }
    }
    const script = compiled.scripts.get(book.id);
    overlays.set(book.id, {
      functions,
      ...(load === undefined ? {} : { load }),
      names: {
        objective: [...writer.ids.objective].sort(),
        bossbar: [...writer.ids.bossbar].sort(),
      },
      ...(script === undefined ? {} : { script: [...script] }),
      sidecar: {
        format: RULES_SIDECAR_FORMAT,
        hooks: [...hooks.values()].map((hook) => ({ ...hook })),
        rules,
      } satisfies Record<string, Json>,
    });
  }

  // The host of the player triggers: its tick function, and its load function's first lines.
  const host = playersHost === undefined ? undefined : overlays.get(playersHost);
  const hosted =
    playersHost === undefined ? undefined : writePlayerHooks(target, playersHost, players);
  if (playersHost !== undefined && host !== undefined && hosted !== undefined) {
    const functions = { ...host.functions };
    for (const [id, lines] of hosted.functions) functions[id] = lines;
    const load = host.load ?? loadFunctionId(playersHost);
    functions[load] = [...new Set([...hosted.load, ...(functions[load] ?? [])])];
    overlays.set(playersHost, {
      ...host,
      functions,
      load,
      tick: hosted.tick,
      names: {
        ...host.names,
        objective: [...new Set([...host.names.objective, ...hosted.objective])].sort(),
      },
    });
  }
  return overlays;
}
