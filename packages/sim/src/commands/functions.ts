/**
 * Functions in Try it (ADR 0120 D8; B601 stub, B606 fills it): the project's lowered
 * `data/<ns>/function/<path>.mcfunction` files run line by line with the game's own commands
 * the preview honours (`vanilla.ts`); the `#minecraft:load` tag runs when the area starts (and
 * again after an edit to the functions, as `/reload` does), `#minecraft:tick` every tick, and
 * `schedule` waits for its tick.
 *
 * - **Order:** a function runs its lines in order; a `function` line (also under `execute ...
 *   run`) runs the called function whole before the next line (depth first), with an explicit
 *   stack, so deep chains never run out of stack. `return` ends the function with its value;
 *   `execute store ... run function` stores that value once the function ends.
 * - **Macro lines** (`$`) take their `$(name)` from the call's arguments (`function <id> {...}`,
 *   `with storage`, a project command's arguments); a missing one stops the call with the
 *   game's message, and nothing of that function runs.
 * - **The budget:** at most {@link TICK_COMMAND_CAP} commands run in one tick (the tick's
 *   functions, schedules, the chat box and Run in Try it together); a run that reaches it stops
 *   with one line, and the rest of that run does not happen.
 * - **Said:** every command or form the preview does not run is one "Only in Minecraft" line
 *   naming it, never silent; lines the game would not read are named with its error.
 * - **The log:** the tick tag's commands log only what the game shows (chat, titles) and what is
 *   only in Minecraft; other runs log each command's answer too, at most
 *   {@link LOG_LINES_PER_RUN} lines a run, then one line saying how many more there were.
 * - **Approximations:** the tick tag runs before the schedules due that tick, both at the start
 *   of the area's tick; a function that ends without `return` gives `execute store` nothing.
 * - **The meter** (B1290, ADR 0154 D4): off unless {@link FunctionEngine.measureWith} gives one;
 *   then each command, call, macro call and stop is told to it, and with a `sequenceLimit` each
 *   run the tick tag, a schedule, the load tag or a typed line starts gets that many commands (the
 *   game's `max_command_sequence_length`) in place of the preview's cap of a tick. Without a meter
 *   no check below calls anything or makes anything new.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { PLAYER } from '../events/actions.js';
import type { CommandActor } from '../players/actor.js';
import type { DataLookup } from '../tags/api.js';
import { createTagResolver } from '../tags/resolve.js';
import type { SimFiles, SimGameWords, SimOrigin, Vec3 } from '../types.js';
import {
  GAMES_COMMAND_NAMES,
  type GameRuleWords,
  playerDies,
  respawnDue,
  syncHealthScores,
} from './games-commands.js';
import { PREVIEW_PLAYER_NAME } from './parse.js';
import {
  AREA_DIMENSION,
  BATCH2_COMMAND_NAMES,
  BATCH3_COMMAND_NAMES,
  type CommandMeter,
  CommandState,
  type CompiledLine,
  compileLine,
  type FunctionCall,
  lineSupport,
  type Outcome,
  type RunContext,
  runCompiled,
  type SimAdvancement,
  type Source,
  snbtWords,
  VANILLA_COMMANDS,
  type VanillaHost,
} from './vanilla.js';

/** The most commands one tick may run (ADR 0120 D8). */
export const TICK_COMMAND_CAP = 10_000;

/** The most log lines one run writes before it sums the rest up in one line. */
export const LOG_LINES_PER_RUN = 60;

/** The function tags the game runs by itself. */
export const LOAD_TAG = 'minecraft:load';
export const TICK_TAG = 'minecraft:tick';

/** One line of a function file. */
export interface FunctionLine {
  readonly text: string;
  /** The line's number in the file, from 1 (the first line of a continued line). */
  readonly line: number;
  /** A macro line (`$`), filled in from the call's arguments. */
  readonly macro: boolean;
}

/** A function of the project. */
export interface SimFunction {
  readonly id: string;
  /** The lines with a command (blank lines and comments left out). */
  readonly lines: readonly FunctionLine[];
  /** Whether it has macro lines (and so needs arguments). */
  readonly macro: boolean;
}

/** The folder names functions are read from (`TargetFacts.folders.data`). */
export interface FunctionsTarget {
  readonly folders: {
    readonly data: {
      readonly function?: string;
      readonly tags?: string;
      /** Where advancements are read from (`advancement grant|revoke`). */
      readonly advancement?: string;
    };
  };
  /** The test tools' game rule names (B727: the keep-inventory rule the preview obeys). */
  readonly dev?: { readonly gameRules?: { readonly keepInventory?: string } };
  /**
   * The vanilla game rule ids (`gamerule` refuses others, as the game does) and each one's value on
   * a new world (B903: what `gamerule <rule>` answers for one never set).
   */
  readonly gameRules?: {
    readonly vanillaNames?: readonly string[];
    readonly defaults?: Readonly<Record<string, boolean | number>>;
  };
}

/** The game rule words of a target (B727). */
function ruleWords(target: FunctionsTarget): GameRuleWords {
  const keepInventory = target.dev?.gameRules?.keepInventory;
  const known = target.gameRules?.vanillaNames;
  const defaults = target.gameRules?.defaults;
  return {
    ...(keepInventory === undefined ? {} : { keepInventory }),
    ...(known === undefined ? {} : { known }),
    ...(defaults === undefined ? {} : { defaults }),
  };
}

/** Reads one advancement file into what `advancement grant|revoke` needs. */
export function readAdvancement(id: string, json: Json): SimAdvancement | undefined {
  if (json === null || typeof json !== 'object' || Array.isArray(json)) return undefined;
  const file = json as JsonObject;
  const criteria =
    file.criteria !== null && typeof file.criteria === 'object' && !Array.isArray(file.criteria)
      ? Object.keys(file.criteria)
      : [];
  const requirements = Array.isArray(file.requirements)
    ? file.requirements
        .filter((group): group is Json[] => Array.isArray(group))
        .map((group) => group.filter((one): one is string => typeof one === 'string'))
    : criteria.map((one) => [one]);
  const display =
    file.display !== null && typeof file.display === 'object' && !Array.isArray(file.display)
      ? (file.display as JsonObject)
      : undefined;
  const rewards =
    file.rewards !== null && typeof file.rewards === 'object' && !Array.isArray(file.rewards)
      ? (file.rewards as JsonObject)
      : {};
  const title = display === undefined ? id : textWords(display.title) || id;
  const otherRewards: string[] = [];
  if (typeof rewards.experience === 'number' && rewards.experience > 0) {
    otherRewards.push(`${rewards.experience} experience`);
  }
  if (Array.isArray(rewards.loot) && rewards.loot.length > 0) otherRewards.push('loot');
  if (Array.isArray(rewards.recipes) && rewards.recipes.length > 0) otherRewards.push('recipes');
  // B728: each criterion's trigger and conditions, for the ones Try it fires itself.
  const triggers: Record<string, { trigger: string; conditions: JsonObject }> = {};
  if (
    file.criteria !== null &&
    typeof file.criteria === 'object' &&
    !Array.isArray(file.criteria)
  ) {
    for (const [name, raw] of Object.entries(file.criteria as JsonObject)) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const one = raw as JsonObject;
      if (typeof one.trigger !== 'string') continue;
      const conditions =
        one.conditions !== null &&
        typeof one.conditions === 'object' &&
        !Array.isArray(one.conditions)
          ? (one.conditions as JsonObject)
          : {};
      triggers[name] = { trigger: normaliseId(one.trigger), conditions };
    }
  }
  return {
    id,
    triggers,
    parent: typeof file.parent === 'string' ? normaliseId(file.parent) : undefined,
    criteria,
    requirements,
    title,
    frame:
      display === undefined
        ? undefined
        : typeof display.frame === 'string'
          ? display.frame
          : 'task',
    announce: display?.announce_to_chat !== false,
    rewardFunction:
      typeof rewards.function === 'string' ? normaliseId(rewards.function) : undefined,
    otherRewards,
  };
}

const normaliseId = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** A text component's words without a game to ask (titles of advancements). */
function textWords(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textWords).join('');
  if (value === null || typeof value !== 'object') return '';
  const object = value as JsonObject;
  const own =
    typeof object.text === 'string'
      ? object.text
      : typeof object.fallback === 'string'
        ? object.fallback
        : typeof object.translate === 'string'
          ? object.translate
          : '';
  return own + (Array.isArray(object.extra) ? object.extra.map(textWords).join('') : '');
}

/** Reads the project's advancements from the lowered files, by id. */
export function readAdvancements(
  files: SimFiles,
  target: FunctionsTarget,
): Map<string, SimAdvancement> {
  const folder = target.folders.data.advancement;
  const out = new Map<string, SimAdvancement>();
  if (folder === undefined) return out;
  const pattern = new RegExp(`^data/([a-z0-9_.-]+)/${folder}/(.+)\\.json$`);
  const decoder = new TextDecoder();
  for (const [path, raw] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const match = pattern.exec(path);
    if (match === null) continue;
    const id = `${match[1]}:${match[2]}`;
    try {
      const one = readAdvancement(
        id,
        JSON.parse(typeof raw === 'string' ? raw : decoder.decode(raw)) as Json,
      );
      if (one !== undefined) out.set(id, one);
    } catch {
      // A file the game would not read either.
    }
  }
  return out;
}

/** Reads the project's functions from the lowered files, by id. */
export function readFunctions(files: SimFiles, target: FunctionsTarget): Map<string, SimFunction> {
  const folder = target.folders.data.function;
  const out = new Map<string, SimFunction>();
  if (folder === undefined) return out;
  const pattern = new RegExp(`^data/([a-z0-9_.-]+)/${folder}/(.+)\\.mcfunction$`);
  const decoder = new TextDecoder();
  for (const [path, raw] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const match = pattern.exec(path);
    if (match === null) continue;
    const id = `${match[1]}:${match[2]}`;
    const text = typeof raw === 'string' ? raw : decoder.decode(raw);
    out.set(id, parseFunction(id, text));
  }
  return out;
}

/** Splits a function file into its command lines (a `\` at the end continues a line). */
export function parseFunction(id: string, text: string): SimFunction {
  const lines: FunctionLine[] = [];
  const raw = text.split(/\r?\n/);
  for (let i = 0; i < raw.length; i += 1) {
    const first = i + 1;
    let line = (raw[i] as string).trim();
    while (line.endsWith('\\') && i + 1 < raw.length) {
      i += 1;
      line = `${line.slice(0, -1).trimEnd()} ${(raw[i] as string).trim()}`;
    }
    if (line === '' || line.startsWith('#')) continue;
    const macro = line.startsWith('$');
    lines.push({ text: macro ? line.slice(1) : line, line: first, macro });
  }
  return { id, lines, macro: lines.some((one) => one.macro) };
}

/** Fills a macro line's `$(name)`s; the names missing from `args`, if any. */
export function fillMacro(
  text: string,
  args: JsonObject | undefined,
): { readonly line: string; readonly missing: readonly string[] } {
  const missing: string[] = [];
  const line = text.replace(/\$\(([A-Za-z0-9_]+)\)/g, (_whole, name: string) => {
    const value: Json | undefined = args?.[name];
    if (value === undefined) {
      missing.push(name);
      return '';
    }
    return snbtWords(value);
  });
  return { line, missing };
}

/** What the engine works with: the commands' host and where to read function tags. */
export interface FunctionHost extends VanillaHost {
  /** The project's data files (function tags), project over vanilla. */
  readonly data?: () => DataLookup;
  /**
   * Called when a tick, a function run, a line or a death from outside has run to the end
   * (B728: the practice players' deaths are settled then, before anything else runs).
   */
  afterRun?(): void;
  /**
   * Called after each command has run, before the next one (B1095): the host lets the redstone
   * engine settle that command's block changes, as the game updates neighbours at each command.
   */
  commandRan?(): void;
}

/** How {@link FunctionEngine.runFunction} runs a function. */
export interface RunFunctionOptions {
  readonly args?: JsonObject;
  readonly asServer?: boolean;
  readonly as?: CommandActor | null;
  readonly at?: Vec3;
  readonly quiet?: boolean;
  readonly origin?: SimOrigin;
}

/** What one run did (Run in Try it, `/function` in the chat box, a project command). */
export interface FunctionRun {
  readonly id: string;
  /** Commands run. */
  readonly commands: number;
  /** Whether the tick's budget stopped it. */
  readonly stopped: boolean;
  /** The function's `return` value, when it returned one. */
  readonly result?: number;
  /** What the chat box shows: chat lines and the commands' answers. */
  readonly answer: readonly string[];
}

/** What the chat box shows for a line of the game's own commands. */
/** How {@link FunctionEngine.runLine} runs a line. */
export interface RunLineOptions {
  /** Who runs it: the player when absent, the server for `null` (a command block, B744). */
  readonly as?: CommandActor | null;
  /** Leaves the command's own answer out of the log. */
  readonly quiet?: boolean;
  /** Where it runs (area coordinates; a command block's centre, B744). */
  readonly at?: Vec3;
}

export interface VanillaChatAnswer {
  readonly result: 'ran' | 'error' | 'game';
  readonly answer: readonly string[];
}

interface Frame {
  readonly fn: SimFunction;
  readonly call: FunctionCall;
  readonly caller: Frame | null;
  /** Calls deep: 1 for a frame nothing called (a tag's member, a schedule, a typed line's call). */
  readonly depth: number;
  /** The frame the run started from (`null`: this one); a measuring run's limit is per root. */
  readonly root: Frame | null;
  /** Commands its run has spent (a root's, in a measuring run). */
  used: number;
  index: number;
  done: boolean;
  result: number | undefined;
  success: boolean;
}

/** How a run logs: `quiet` runs (the tick tag) log only what the game shows. */
interface RunMode {
  readonly quiet: boolean;
  readonly answer: string[];
  logged: number;
  hidden: number;
  commands: number;
  stopped: boolean;
}

/** The functions of one area; see the module comment. */
export class FunctionEngine {
  /** Scores, tags, storage, effects, schedules and the last dialog. */
  readonly state = new CommandState();
  private readonly host: FunctionHost;
  private functions = new Map<string, SimFunction>();
  private target: FunctionsTarget;
  private files: SimFiles;
  private readonly compiled = new Map<string, CompiledLine>();
  private tagCache = new Map<string, readonly string[] | undefined>();
  private advancementCache: Map<string, SimAdvancement> | undefined;
  private used = 0;
  private usedTick = -1;
  private stoppedTick = -1;
  private loadPending = true;
  /** How deep public runs are nested (B728: the host hears when the outermost ends). */
  private depth = 0;
  /** The meter of a measuring run (B1290); `undefined` otherwise. */
  private meter: CommandMeter | undefined;
  /** A measuring run's commands for each run, the game's `max_command_sequence_length`. */
  private sequenceLimit: number | undefined;

  constructor(host: FunctionHost, files: SimFiles, target: FunctionsTarget) {
    this.host = host;
    this.files = files;
    this.target = target;
    this.functions = readFunctions(files, target);
    this.state.games.rules = ruleWords(target);
  }

  /** The project's functions by id. */
  get all(): ReadonlyMap<string, SimFunction> {
    return this.functions;
  }

  /** Commands run in the current tick so far. */
  get commandsThisTick(): number {
    return this.usedTick === this.host.now() ? this.used : 0;
  }

  /**
   * New lowered files after an edit: when the functions or their tags changed, they are read
   * again and the load tag runs at the next tick, as `/reload` does.
   */
  setFiles(files: SimFiles, target: FunctionsTarget = this.target): void {
    if (files === this.files && target === this.target) return;
    const before = this.signature(this.files, this.target);
    this.files = files;
    this.target = target;
    this.state.games.rules = ruleWords(target);
    this.tagCache = new Map();
    this.advancementCache = undefined;
    if (this.signature(files, target) === before) return;
    this.functions = readFunctions(files, target);
    this.loadPending = true;
    this.host.log.info('Your functions changed; the load functions run again, as /reload does.');
  }

  /** "Clear the area": scores, tags, storage and schedules go; the load tag runs again. */
  clear(): void {
    this.state.clear();
    this.state.games.rules = ruleWords(this.target);
    this.loadPending = true;
  }

  /**
   * Gives the engine a meter (B1290, Will it slow the game?), or takes it away with `undefined`.
   * With `sequenceLimit` (the game's `max_command_sequence_length`), each run started by the tick
   * tag, a schedule, the load tag or a typed line may run that many commands, as the game allows,
   * and one that reaches it stops alone (the next runs, as in the game); without it the preview's
   * own cap of {@link TICK_COMMAND_CAP} a tick stays. Only a measuring run gives one.
   */
  measureWith(
    meter: CommandMeter | undefined,
    options: { readonly sequenceLimit?: number } = {},
  ): void {
    this.meter = meter;
    this.sequenceLimit = meter === undefined ? undefined : options.sequenceLimit;
  }

  /** Runs the load tag now if it is due (B1290: a measuring run counts the load apart). */
  loadNow(): void {
    this.outermost(() => this.loadIfPending());
  }

  /** Whether a function (or `#` and a function tag) exists. */
  exists(id: string): boolean {
    if (id.startsWith('#')) return this.tagMembers(id.slice(1)) !== undefined;
    return this.functions.has(id);
  }

  /**
   * One tick (call it once per area tick, after the tick count moved on): the load tag if it is
   * due, the tick tag, then the schedules due now.
   */
  tick(): void {
    this.outermost(() => this.tickNow());
  }

  private tickNow(): void {
    // B727: a dead player respawns when the time comes; `health` scores follow the player.
    respawnDue(this.state, this.host, PREVIEW_PLAYER_NAME);
    syncHealthScores(this.state, PREVIEW_PLAYER_NAME);
    this.loadIfPending();
    if (this.tagMembers(TICK_TAG) !== undefined) {
      this.run([{ id: `#${TICK_TAG}`, source: this.serverSource() }], true);
    }
    const now = this.host.now();
    const due = this.state.scheduled.filter((one) => one.due <= now);
    if (due.length > 0) {
      const kept = this.state.scheduled.filter((one) => one.due > now);
      this.state.scheduled.splice(0, this.state.scheduled.length, ...kept);
      this.run(
        due.map((one) => ({ id: one.id, source: this.serverSource() })),
        false,
      );
    }
  }

  /**
   * Runs the load tag when it is due (the first tick, after an edit or "Clear the area"). A line
   * typed or a function run before the area's first tick runs it first (B727): in the game a
   * player can type only once the load functions have run.
   */
  private loadIfPending(): void {
    if (!this.loadPending) return;
    this.loadPending = false;
    if (this.tagMembers(LOAD_TAG) !== undefined) {
      this.run([{ id: `#${LOAD_TAG}`, source: this.serverSource() }], false);
    }
  }

  /**
   * Runs a function now (Run in Try it, a project command's function): as and at the player
   * unless `asServer`, with macro arguments. An event's `run_function` (B613) passes `as` (the
   * event's player or mob, or `null` for the server), `at` (the event's position) and `quiet`
   * (the runtime suppresses the commands' own answers: only what the game shows is logged).
   */
  runFunction(id: string, options: RunFunctionOptions = {}): FunctionRun {
    return this.outermost(() => this.runFunctionNow(id, options));
  }

  private runFunctionNow(id: string, options: RunFunctionOptions): FunctionRun {
    const source = this.sourceFor(options);
    let result: number | undefined;
    const call: FunctionCall = {
      id,
      source: options.origin === undefined ? source : { ...source, origin: options.origin },
      ...(options.args === undefined ? {} : { args: options.args }),
      onDone: (value) => {
        result = value;
      },
    };
    this.loadIfPending();
    if (!this.exists(id)) {
      this.host.log.info(`There is no function ${id} in the project.`, options.origin);
      return { id, commands: 0, stopped: false, answer: [`Unknown function ${id}`] };
    }
    const mode = this.run([call], options.quiet === true);
    this.host.log.info(
      `Ran ${mode.commands} ${mode.commands === 1 ? 'command' : 'commands'} from function ${id}.`,
      options.origin,
    );
    return {
      id,
      commands: mode.commands,
      stopped: mode.stopped,
      ...(result === undefined ? {} : { result }),
      answer: mode.answer,
    };
  }

  /** Runs a line typed in the chat box (one of the game's own commands), as the player. */
  runChatLine(line: string): VanillaChatAnswer {
    return this.runLine(line);
  }

  /**
   * Runs one of the game's own commands (B728): as the player by default, or as another actor
   * (a practice player types too) or the server (`null`), with its own answer logged unless
   * `quiet`.
   */
  runLine(line: string, options: RunLineOptions = {}): VanillaChatAnswer {
    return this.outermost(() => this.runLineNow(line, options));
  }

  private runLineNow(line: string, options: RunLineOptions): VanillaChatAnswer {
    const text = line.trim().replace(/^\//, '');
    const compiled = this.compile(text);
    if (!compiled.ok) {
      if (compiled.kind === 'game') {
        this.host.log.onlyInMinecraft(`the game's ${compiled.why}`);
        return {
          result: 'game',
          answer: [
            VANILLA_COMMANDS.includes(compiled.command) ||
            GAMES_COMMAND_NAMES.includes(compiled.command) ||
            BATCH2_COMMAND_NAMES.includes(compiled.command) ||
            BATCH3_COMMAND_NAMES.includes(compiled.command)
              ? `${compiled.why} runs only in Minecraft.`
              : `/${compiled.command} is one of the game's own commands; it runs only in Minecraft.`,
          ],
        };
      }
      this.host.log.info(`The command /${text} did not run: ${compiled.why}.`);
      return { result: 'error', answer: [compiled.why] };
    }
    this.loadIfPending();
    const mode = this.newMode(options.quiet === true);
    let outcome: Outcome | undefined;
    if (this.meter === undefined ? this.spend(mode) : this.spendMeasured(mode, null) === 'ok') {
      this.meter?.command(undefined, 0, text, true);
      const source =
        options.as === undefined && options.at === undefined
          ? this.playerSource()
          : this.sourceFor({
              ...(options.as === undefined ? {} : { as: options.as }),
              ...(options.at === undefined ? {} : { at: options.at }),
            });
      outcome = runCompiled(compiled.run, this.context(mode), source);
      this.host.commandRan?.();
      if (outcome.calls !== undefined) this.drain(this.framesFor(outcome.calls, null, mode), mode);
    }
    this.flush(mode);
    const failed = outcome === undefined || !outcome.success;
    return { result: failed ? 'error' : 'ran', answer: mode.answer };
  }

  /**
   * A player dies outside any command (B728: a practice player's hit or fall), as `kill` makes
   * them die, with the player who killed them when there is one. False when already dead.
   */
  playerDies(actor: CommandActor, message: string, killer?: CommandActor): boolean {
    return this.outermost(() => {
      this.loadIfPending();
      const mode = this.newMode(true);
      const died = playerDies(this.context(mode), actor, message, undefined, killer);
      this.flush(mode);
      return died;
    });
  }

  /** The project's advancements (parents before children, then by id). */
  projectAdvancements(): readonly SimAdvancement[] {
    this.advancementCache ??= readAdvancements(this.files, this.target);
    const all = [...this.advancementCache.values()];
    const out: SimAdvancement[] = [];
    const placed = new Set<string>();
    const place = (one: SimAdvancement, path: Set<string>): void => {
      if (placed.has(one.id) || path.has(one.id)) return;
      const parent = one.parent === undefined ? undefined : this.advancementCache?.get(one.parent);
      if (parent !== undefined) place(parent, new Set([...path, one.id]));
      placed.add(one.id);
      out.push(one);
    };
    for (const one of all) place(one, new Set());
    return out;
  }

  /** An advancement: the project's, else one the data lookup finds (vanilla's when given). */
  advancement(id: string): SimAdvancement | undefined {
    this.advancementCache ??= readAdvancements(this.files, this.target);
    const own = this.advancementCache.get(id);
    if (own !== undefined) return own;
    const folder = this.target.folders.data.advancement;
    const file = folder === undefined ? undefined : this.host.data?.()(folder, id);
    return file === undefined ? undefined : readAdvancement(id, file);
  }

  /** Whether Try it runs this line (the Function editor's gutter). */
  understands(line: string): boolean {
    const support = lineSupport(line);
    return support.runs && support.blank !== true;
  }

  // -------------------------------------------------------------------------------------------

  /** Runs `run`; when it is the outermost run, tells the host it has ended (B728). */
  private outermost<T>(run: () => T): T {
    this.depth += 1;
    try {
      return run();
    } finally {
      this.depth -= 1;
      if (this.depth === 0) this.host.afterRun?.();
    }
  }

  private signature(files: SimFiles, target: FunctionsTarget): string {
    const folder = `/${target.folders.data.function ?? '-'}/`;
    const tags = `/${target.folders.data.tags ?? '-'}/${target.folders.data.function ?? '-'}/`;
    const parts: string[] = [];
    for (const [path, raw] of files) {
      if (!path.startsWith('data/') || (!path.includes(folder) && !path.includes(tags))) continue;
      parts.push(`${path}\n${typeof raw === 'string' ? raw : raw.length}`);
    }
    return parts.sort().join('\n\n');
  }

  /** The functions of a function tag in order, or `undefined` when it does not resolve. */
  private tagMembers(id: string): readonly string[] | undefined {
    if (this.tagCache.has(id)) return this.tagCache.get(id);
    const { tags, function: folder } = this.target.folders.data;
    if (tags === undefined || folder === undefined) return undefined;
    const project = (wanted: string, one: string): Json | undefined => {
      const colon = one.indexOf(':');
      const ns = colon < 0 ? 'minecraft' : one.slice(0, colon);
      const path = colon < 0 ? one : one.slice(colon + 1);
      const raw = this.files.get(`data/${ns}/${wanted}/${path}.json`);
      if (raw === undefined) return undefined;
      try {
        return JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as Json;
      } catch {
        return undefined;
      }
    };
    const lookup: DataLookup = this.host.data?.() ?? project;
    const resolved = createTagResolver(lookup, {
      tagsFolder: tags,
      exists: (_registry, member) => this.functions.has(member),
    })(folder, id);
    // A tag the game drops (or no file defines) is unknown; an empty tag runs as nothing (B727).
    const members = resolved.dropped ? undefined : resolved.members.map((member) => member.id);
    this.tagCache.set(id, members);
    if (resolved.dropped && resolved.missing.some((one) => one !== `#${id}`)) {
      this.host.log.info(
        `The function tag #${id} names ${resolved.missing.join(', ')}, which do not exist; the game skips the whole tag.`,
      );
    }
    return members;
  }

  /** The source of {@link runFunction}: the player, the server, or an actor at a position. */
  private sourceFor(options: {
    readonly asServer?: boolean;
    readonly as?: CommandActor | null;
    readonly at?: Vec3;
  }): Source {
    if (options.as === undefined) {
      const base = options.asServer === true ? this.serverSource() : this.playerSource();
      return options.at === undefined ? base : { ...base, pos: options.at };
    }
    const actor = options.as;
    if (actor === null) {
      const base = this.serverSource();
      return options.at === undefined ? base : { ...base, pos: options.at };
    }
    if (actor.kind === 'player') {
      const base = this.playerSource();
      return options.at === undefined ? base : { ...base, pos: options.at };
    }
    if (actor.kind === 'practice') {
      // B728: a practice player runs at its own place and facing.
      const one = this.state.games.practice.get(actor.name);
      return {
        executor: actor,
        pos: options.at ?? one?.pos ?? this.serverSource().pos,
        yaw: one?.yaw ?? 0,
        pitch: one?.pitch ?? 0,
        dimension: AREA_DIMENSION,
      };
    }
    const mob = this.host.entities.entity(actor.id);
    return {
      executor: actor,
      pos: options.at ?? mob?.position ?? this.serverSource().pos,
      yaw: mob?.yaw ?? 0,
      pitch: 0,
      dimension: AREA_DIMENSION,
    };
  }

  private playerSource(): Source {
    const { player } = this.host;
    return {
      executor: PLAYER,
      pos: player.position,
      yaw: player.yaw,
      pitch: player.pitch,
      dimension: AREA_DIMENSION,
    };
  }

  /** The server at the area's spawn (the middle of the floor), as load and tick functions run. */
  private serverSource(): Source {
    const { world } = this.host;
    return {
      executor: null,
      pos: { x: world.sizeX / 2 + 0.5, y: 0, z: world.sizeZ / 2 + 0.5 },
      yaw: 0,
      pitch: 0,
      dimension: AREA_DIMENSION,
    };
  }

  private compile(text: string): CompiledLine {
    let found = this.compiled.get(text);
    if (found === undefined) {
      found = compileLine(text);
      if (this.compiled.size > 4096) this.compiled.clear();
      this.compiled.set(text, found);
    }
    return found;
  }

  private newMode(quiet: boolean): RunMode {
    return { quiet, answer: [], logged: 0, hidden: 0, commands: 0, stopped: false };
  }

  /** Takes one command from the tick's budget; false (with one line) when it is spent. */
  private spend(mode: RunMode): boolean {
    const tick = this.host.now();
    if (this.usedTick !== tick) {
      this.usedTick = tick;
      this.used = 0;
    }
    if (this.used >= TICK_COMMAND_CAP) {
      mode.stopped = true;
      if (this.stoppedTick !== tick) {
        this.stoppedTick = tick;
        this.host.log.info(
          `Try it stopped the functions after 10,000 commands in one tick (a function that keeps running itself?); the rest did not run.`,
        );
        mode.answer.push('Stopped after 10,000 commands in one tick.');
      }
      return false;
    }
    this.used += 1;
    mode.commands += 1;
    return true;
  }

  private context(mode: RunMode): RunContext {
    const write = (text: string, origin: SimOrigin | undefined, game?: SimGameWords): void => {
      if (mode.logged >= LOG_LINES_PER_RUN) {
        mode.hidden += 1;
        return;
      }
      mode.logged += 1;
      this.host.log.info(text, origin, game);
    };
    return {
      host: this.host,
      state: this.state,
      meter: this.meter,
      feedback: (text, origin, game) => {
        // The command's answer stays the game's own words (the chat box answers as the game
        // does); What happened says it plainly with the game's words kept (B1498).
        if (mode.answer.length < LOG_LINES_PER_RUN) mode.answer.push(game?.text ?? text);
        if (!mode.quiet) write(text, origin, game);
      },
      chat: (text, origin) => {
        if (mode.answer.length < LOG_LINES_PER_RUN) mode.answer.push(text);
        write(text, origin);
      },
      only: (what, origin) => this.host.log.onlyInMinecraft(what, origin),
      functionExists: (id) => this.exists(id),
      advancement: (id) => this.advancement(id),
      advancements: () => this.projectAdvancements(),
    };
  }

  private flush(mode: RunMode): void {
    if (mode.hidden > 0) {
      this.host.log.info(
        `${mode.hidden} more ${mode.hidden === 1 ? 'line' : 'lines'} from functions were left out of this list.`,
      );
      mode.hidden = 0;
    }
  }

  /** Runs calls to the end (or the budget) and returns how the run went. */
  private run(calls: readonly FunctionCall[], quiet: boolean): RunMode {
    const mode = this.newMode(quiet);
    this.drain(this.framesFor(calls, null, mode), mode);
    this.flush(mode);
    return mode;
  }

  /** Frames for calls, in the order they run (a tag's functions in its order). */
  private framesFor(calls: readonly FunctionCall[], caller: Frame | null, mode: RunMode): Frame[] {
    const frames: Frame[] = [];
    for (const call of calls) {
      const ids = call.id.startsWith('#') ? (this.tagMembers(call.id.slice(1)) ?? []) : [call.id];
      ids.forEach((id, index) => {
        const fn = this.functions.get(id);
        if (fn === undefined) {
          this.context(mode).feedback(`Unknown function ${id}`, call.source.origin);
          call.onDone?.(undefined, false);
          return;
        }
        if (fn.macro && call.args === undefined) {
          this.context(mode).feedback(
            `The function ${id} has macro lines and needs arguments; it did not run.`,
            call.source.origin,
          );
          call.onDone?.(undefined, false);
          return;
        }
        const last = index === ids.length - 1;
        if (fn.macro && call.args !== undefined) this.meter?.macroCall(id, call.args);
        frames.push({
          fn,
          call: last ? call : { ...call, returnFromCaller: false, onDone: () => {} },
          caller,
          depth: caller === null ? 1 : caller.depth + 1,
          root: caller === null ? null : (caller.root ?? caller),
          used: 0,
          index: 0,
          done: false,
          result: undefined,
          success: false,
        });
      });
    }
    return frames;
  }

  /** Runs frames depth first with an explicit stack. */
  private drain(frames: Frame[], mode: RunMode): void {
    const stack: Frame[] = [...frames].reverse();
    const rc = this.context(mode);
    const meter = this.meter;
    while (stack.length > 0) {
      const frame = stack[stack.length - 1] as Frame;
      if (frame.done || frame.index >= frame.fn.lines.length) {
        stack.pop();
        this.finish(frame);
        continue;
      }
      if (meter === undefined) {
        if (!this.spend(mode)) {
          stack.length = 0;
          break;
        }
      } else {
        const spent = meter.stopped ? 'stop' : this.spendMeasured(mode, frame);
        if (spent === 'stop') {
          if (!meter.stopped) meter.limitReached((frame.root ?? frame).fn.id);
          mode.stopped = true;
          stack.length = 0;
          break;
        }
        if (spent === 'limit') {
          this.stopRoot(stack, frame, meter, mode);
          continue;
        }
        if (frame.index === 0) meter.enter(frame.fn.id, frame.depth);
      }
      const line = frame.fn.lines[frame.index] as FunctionLine;
      frame.index += 1;
      const origin: SimOrigin = {
        elementId: frame.fn.id,
        pointer: `/data/lines/${line.line - 1}`,
      };
      let text = line.text;
      if (line.macro) {
        const filled = fillMacro(text, frame.call.args);
        if (filled.missing.length > 0) {
          rc.feedback(
            `Missing argument${filled.missing.length === 1 ? '' : 's'} ${filled.missing.join(', ')} for function ${frame.fn.id}; it stopped.`,
            origin,
          );
          frame.done = true;
          continue;
        }
        text = filled.line;
      }
      const compiled = this.compile(text);
      if (!compiled.ok) {
        if (compiled.kind === 'game') {
          meter?.command(frame.fn.id, line.line, text, false);
          rc.only(`the game's ${compiled.why} (in functions)`, origin);
        } else {
          rc.feedback(`${frame.fn.id}, line ${line.line}: ${compiled.why}`, origin);
        }
        continue;
      }
      meter?.command(frame.fn.id, line.line, text, true);
      const source: Source = { ...frame.call.source, origin };
      const outcome = runCompiled(compiled.run, rc, source);
      this.host.commandRan?.();
      const children =
        outcome.calls === undefined || outcome.calls.length === 0
          ? []
          : this.framesFor(outcome.calls, frame, mode);
      if (outcome.returned === true) {
        const waits = children.some((child) => child.call.returnFromCaller === true);
        if (!waits) {
          frame.done = true;
          frame.result = outcome.success ? outcome.result : undefined;
          frame.success = outcome.success;
        }
      }
      for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i] as Frame);
    }
  }

  /**
   * Takes one command in a measuring run (B1290): from the run's own budget of the game's
   * `max_command_sequence_length` (`limit` when it is spent), or, when the target gives no such
   * rule, from the preview's cap of a tick (`stop` when it is spent).
   */
  private spendMeasured(mode: RunMode, frame: Frame | null): 'ok' | 'limit' | 'stop' {
    const limit = this.sequenceLimit;
    if (limit === undefined) return this.spend(mode) ? 'ok' : 'stop';
    if (frame !== null) {
      const root = frame.root ?? frame;
      if (root.used >= limit) return 'limit';
      root.used += 1;
    }
    const tick = this.host.now();
    if (this.usedTick !== tick) {
      this.usedTick = tick;
      this.used = 0;
    }
    this.used += 1;
    mode.commands += 1;
    return 'ok';
  }

  /**
   * A run reached the game's limit (B1290's measuring run): as in the game (B1288's S9), the rest
   * of that run does not happen, silently, and the next run of the tick goes on.
   */
  private stopRoot(stack: Frame[], frame: Frame, meter: CommandMeter, mode: RunMode): void {
    const root = frame.root ?? frame;
    meter.limitReached(root.fn.id);
    mode.stopped = true;
    while (stack.length > 0) {
      if (stack.pop() === root) break;
    }
  }

  private finish(frame: Frame): void {
    frame.call.onDone?.(frame.result, frame.success);
    if (frame.call.returnFromCaller === true && frame.caller !== null) {
      frame.caller.done = true;
      frame.caller.result = frame.result;
      frame.caller.success = frame.success;
    }
  }
}
