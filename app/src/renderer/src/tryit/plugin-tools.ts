/**
 * Try it tools from plugins (ADR 0137 D2 `tryItTools`, B856): a running plugin's tools on Try
 * it's tools strip, each with its name, its picture (or a drawn stand-in) and its plugin's name;
 * using one asks the plugin's `use(hit, context)` and does the actions it gives back in the
 * area.
 *
 * - **Collecting** ({@link collectTryItTools}) reads the registry's `tryItTools` app point: a
 *   tool needs an id and a name; its picture is the PNG the host read for the plugin, when it
 *   has one at that path (`registry.pictures`), else the strip draws a stand-in.
 * - **The hit** ({@link tryItHitOf}) is what the player points at: where the player stands, the
 *   block aimed at with its id and face (not the grid's floor, which is no block), or the mob
 *   aimed at with its type.
 * - **Checking** ({@link checkTryItActions}): the answer is a list of at most
 *   {@link APP_PLUGIN_LIMITS}`.tryItActionsPerUse` actions, each one of the simulator's fixed list
 *   with arguments Try it can take; anything else refuses the whole use, so nothing is half done.
 * - **Doing** ({@link doTryItActions}) goes only through `@msm/sim`'s public entries: placing and
 *   breaking a block and summoning run the game's own commands (`setblock`, `setblock … air
 *   destroy` and `summon` through `LocalWorldSource.functions.runLine`, as a command block would:
 *   no player events fire), a project function runs through `LocalWorldSource.runFunction`,
 *   lightning is the Lightning tool's `tool` action, and a line is written to the log. Every
 *   line a plugin's action writes in What happened starts with the plugin's name.
 *
 * Pure but for {@link useTryItPluginTools}; the tools strip in `TryItView.tsx` draws the buttons.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  type CallContextData,
  type TryItAction,
  type TryItHit,
} from '@msm/plugin-api';
import { type LocalWorldSource, type PointedAt, SIM_TOOLS } from '@msm/sim';
import { useMemo, useSyncExternalStore } from 'react';

// The host ----------------------------------------------------------------------------------

/** One app point entry as the registry lists it (`registry.appPoints('tryItTools')`). */
export interface TryItToolPointEntry {
  readonly pluginId: string;
  readonly entry: { readonly data: Readonly<Record<string, unknown>> };
}

/** What Try it needs of the plugin registry (`PluginRegistry`). */
export interface TryItToolHost {
  subscribe(listener: () => void): () => void;
  /** The plugins' states: a new list whenever one starts, stops or changes. */
  readonly states: readonly { readonly id: string; readonly name: string }[];
  appPoints(point: 'tryItTools'): readonly TryItToolPointEntry[];
  /** A plugin's pictures as main read them (base64 PNGs by path in its package). */
  pictures(pluginId: string): Readonly<Record<string, string>>;
  callApp(
    pluginId: string,
    method: 'tryItTool',
    args: [toolId: string, hit: TryItHit, context: CallContextData],
  ): Promise<unknown>;
  /** A fresh user action token. */
  userAction(): string;
}

// Collecting --------------------------------------------------------------------------------

/** One plugin tool as the strip shows it. */
export interface TryItPluginTool {
  readonly pluginId: string;
  /** The plugin's name, shown with the tool (ADR 0137 D14). */
  readonly pluginName: string;
  readonly id: string;
  readonly name: string;
  /** A `data:image/png;base64,…` URL of the plugin's own picture; absent: a drawn stand-in. */
  readonly picture?: string;
}

const NO_TOOLS: readonly TryItPluginTool[] = Object.freeze([]);
const NO_STATES: TryItToolHost['states'] = Object.freeze([]);

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/** The running plugins' tools, in plugin order; a repeated id is left out. */
export function collectTryItTools(host: TryItToolHost): readonly TryItPluginTool[] {
  const names = new Map(host.states.map((state) => [state.id, state.name]));
  const seen = new Set<string>();
  const out: TryItPluginTool[] = [];
  for (const { pluginId, entry } of host.appPoints('tryItTools')) {
    const id = textOf(entry.data.id);
    const name = textOf(entry.data.name);
    if (id === undefined || name === undefined || seen.has(id)) continue;
    seen.add(id);
    const path = textOf(entry.data.picture);
    const base64 = path === undefined ? undefined : host.pictures(pluginId)[path];
    out.push({
      pluginId,
      pluginName: names.get(pluginId) ?? pluginId,
      id,
      name,
      ...(base64 === undefined ? {} : { picture: `data:image/png;base64,${base64}` }),
    });
  }
  return out.length === 0 ? NO_TOOLS : out;
}

/** The running plugins' tools, drawn again whenever a plugin starts, stops or changes. */
export function useTryItPluginTools(
  host: TryItToolHost | null | undefined,
): readonly TryItPluginTool[] {
  const states = useSyncExternalStore(
    (listener) => host?.subscribe(listener) ?? (() => {}),
    () => host?.states ?? NO_STATES,
  );
  return useMemo(
    () =>
      host === null || host === undefined || states.length === 0
        ? NO_TOOLS
        : collectTryItTools(host),
    [host, states],
  );
}

// The hit -----------------------------------------------------------------------------------

/** What the player points at, as a plugin's `use` reads it. */
export function tryItHitOf(source: LocalWorldSource, at: PointedAt): TryItHit {
  const feet = source.player.position;
  const hit: { -readonly [K in keyof TryItHit]: TryItHit[K] } = {
    player: { x: Math.floor(feet.x), y: Math.floor(feet.y), z: Math.floor(feet.z) },
  };
  const block = at?.block ?? null;
  if (block !== null) {
    const state = source.world.get(block.pos);
    if (state !== null) hit.block = { ...block.pos, id: state.name, face: block.face };
  }
  if (at?.kind === 'entity') {
    const entity = source.entities.entity(at.entity.id);
    if (entity !== undefined) {
      const pos = entity.position;
      hit.entity = {
        x: Math.floor(pos.x),
        y: Math.floor(pos.y),
        z: Math.floor(pos.z),
        type: entity.kind.id,
      };
    }
  }
  return hit;
}

// Checking ----------------------------------------------------------------------------------

/** The actions of the simulator's fixed list (ADR 0137 D2; `TryItAction`). */
export const TRY_IT_ACTION_TYPES = Object.freeze([
  'place_block',
  'break_block',
  'summon',
  'run_function',
  'lightning',
  'say',
] as const);

/** Characters of one `say` line, at most. */
export const TRY_IT_SAY_MAX = 256;
/** Characters of one `summon`'s data written as text, at most. */
export const TRY_IT_SUMMON_DATA_MAX = 4096;
/** How far from the middle a coordinate may be (the game's world border). */
const COORDINATE_MAX = 30_000_000;

/** A block state with no data: `minecraft:oak_log[axis=x]`, `stone`. */
const BLOCK_STATE =
  /^(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+(?:\[(?:[a-z0-9_]+=[a-z0-9_]+(?:,[a-z0-9_]+=[a-z0-9_]+)*)?\])?$/;
/** An entity type: `minecraft:pig`, `pig`. */
const ENTITY_ID = /^(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+$/;
/** A function: `mymod:greet`. */
const FUNCTION_ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** What {@link checkTryItActions} found. */
export type TryItActionCheck =
  | { readonly ok: true; readonly actions: readonly TryItAction[] }
  | {
      readonly ok: false;
      /** `plugin.too-large` (more than the limit) or `plugin.bad-request`. */
      readonly code: 'plugin.too-large' | 'plugin.bad-request';
      /** Why, in plain words, to follow "<plugin>'s <tool> …". */
      readonly reason: string;
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= COORDINATE_MAX;

const hasPosition = (action: Record<string, unknown>): boolean =>
  isCoordinate(action.x) && isCoordinate(action.y) && isCoordinate(action.z);

/** Whether `value` is JSON data (no `null` in it: the game's data has none). */
function isData(value: unknown, depth = 0): boolean {
  if (depth > 16) return false;
  if (typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isData(item, depth + 1));
  if (isRecord(value)) return Object.values(value).every((item) => isData(item, depth + 1));
  return false;
}

/** Why one action cannot be done, or `undefined` when it can. */
function actionRefusal(action: unknown, index: number): string | undefined {
  const at = `action ${index + 1}`;
  if (!isRecord(action) || typeof action.type !== 'string') {
    return `gave back ${at} without a type`;
  }
  const type = action.type;
  if (!(TRY_IT_ACTION_TYPES as readonly string[]).includes(type)) {
    return `asked for "${type.slice(0, 40)}" (${at}), which Try it cannot do`;
  }
  const position = `${at} (${type}) needs whole numbers x, y and z`;
  switch (type) {
    case 'place_block':
      if (!hasPosition(action)) return position;
      if (typeof action.block !== 'string' || !BLOCK_STATE.test(action.block)) {
        return `${at} names a block Try it cannot read`;
      }
      return undefined;
    case 'break_block':
      if (!hasPosition(action)) return position;
      if (action.drop !== undefined && typeof action.drop !== 'boolean') {
        return `${at} says whether it drops with something other than true or false`;
      }
      return undefined;
    case 'summon':
      if (!hasPosition(action)) return position;
      if (typeof action.entity !== 'string' || !ENTITY_ID.test(action.entity)) {
        return `${at} names a mob Try it cannot read`;
      }
      if (action.data !== undefined) {
        if (!isRecord(action.data) || !isData(action.data)) {
          return `${at} gives data that is not an object of plain values`;
        }
        if (JSON.stringify(action.data).length > TRY_IT_SUMMON_DATA_MAX) {
          return `${at} gives more than ${TRY_IT_SUMMON_DATA_MAX} characters of data`;
        }
      }
      return undefined;
    case 'run_function':
      if (typeof action.function !== 'string' || !FUNCTION_ID.test(action.function)) {
        return `${at} names a function Try it cannot read`;
      }
      return undefined;
    case 'lightning':
      return hasPosition(action) ? undefined : position;
    default: {
      // 'say'
      if (typeof action.text !== 'string' || action.text.trim() === '') {
        return `${at} says nothing`;
      }
      if (action.text.length > TRY_IT_SAY_MAX) {
        return `${at} says more than ${TRY_IT_SAY_MAX} characters`;
      }
      return undefined;
    }
  }
}

/**
 * Checks a tool's answer whole: a list of at most {@link APP_PLUGIN_LIMITS}`.tryItActionsPerUse`
 * actions of {@link TRY_IT_ACTION_TYPES}, each with what it needs. One that does not fit refuses
 * the whole answer.
 */
export function checkTryItActions(value: unknown): TryItActionCheck {
  if (!Array.isArray(value)) {
    return {
      ok: false,
      code: 'plugin.bad-request',
      reason: 'gave back something that is not a list of actions',
    };
  }
  const limit = APP_PLUGIN_LIMITS.tryItActionsPerUse;
  if (value.length > limit) {
    return {
      ok: false,
      code: 'plugin.too-large',
      reason: `asked for ${value.length} actions at once; at most ${limit} are allowed`,
    };
  }
  for (const [index, action] of value.entries()) {
    const reason = actionRefusal(action, index);
    if (reason !== undefined) return { ok: false, code: 'plugin.bad-request', reason };
  }
  return { ok: true, actions: value as TryItAction[] };
}

// Doing -------------------------------------------------------------------------------------

/** The Lightning tool's id in a `tool` action (`@msm/sim`'s `SIM_TOOLS`). */
const LIGHTNING = SIM_TOOLS.find((tool) => tool.id === 'lightning')?.id ?? 'lightning';

/** One line of a plugin's text: control characters become spaces. */
const plain = (text: string): string =>
  text
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Runs one of the game's own commands quietly and says its answer with the plugin's name. */
function command(source: LocalWorldSource, pluginName: string, line: string): void {
  const answer = source.functions.runLine(line, { quiet: true });
  if (answer.answer.length === 0) {
    if (answer.result === 'error') source.log.info(`${pluginName}: /${line} did not work.`);
    return;
  }
  for (const text of answer.answer) source.log.info(`${pluginName}: ${text}`);
}

/**
 * Does checked actions in the area, in order, through `@msm/sim`'s public entries; see the
 * module comment.
 */
export function doTryItActions(
  source: LocalWorldSource,
  actions: readonly TryItAction[],
  pluginName: string,
): void {
  for (const action of actions) {
    switch (action.type) {
      case 'place_block':
        command(
          source,
          pluginName,
          `setblock ${action.x} ${action.y} ${action.z} ${action.block} replace`,
        );
        break;
      case 'break_block':
        command(
          source,
          pluginName,
          `setblock ${action.x} ${action.y} ${action.z} minecraft:air ${action.drop === false ? 'replace' : 'destroy'}`,
        );
        break;
      case 'summon':
        command(
          source,
          pluginName,
          `summon ${action.entity} ${action.x} ${action.y} ${action.z}${action.data === undefined ? '' : ` ${JSON.stringify(action.data)}`}`,
        );
        break;
      case 'run_function':
        source.log.info(`${pluginName} runs the function ${action.function}.`);
        source.runFunction(action.function);
        break;
      case 'lightning': {
        const pos = { x: action.x, y: action.y, z: action.z };
        if (!source.world.inBounds(pos)) {
          source.log.info(
            `${pluginName}: lightning at ${pos.x}, ${pos.y}, ${pos.z} is outside the test area.`,
          );
          break;
        }
        source.log.info(`${pluginName} strikes lightning at ${pos.x}, ${pos.y}, ${pos.z}.`);
        source.act({ type: 'tool', tool: LIGHTNING, pos });
        break;
      }
      case 'say':
        source.log.info(`${pluginName}: ${plain(action.text)}`);
        break;
    }
  }
}

// Using a tool ------------------------------------------------------------------------------

/** How a use ended. */
export type TryItToolOutcome = 'done' | 'refused' | 'failed' | 'busy';

/** What {@link TryItToolUser.use} needs. */
export interface TryItToolUse {
  readonly tool: TryItPluginTool;
  /** The area's world now, or `null` when Try it has none (or a new one) by the answer. */
  source(): LocalWorldSource | null;
  /** What the player points at when the tool is used. */
  readonly at: PointedAt;
  /** The context's data: the target's facts (the host adds the plugin's settings and language). */
  readonly context: Omit<CallContextData, 'action'>;
}

const codeOf = (error: unknown): string | undefined =>
  isRecord(error) && typeof error.code === 'string' ? error.code : undefined;

/**
 * Uses plugin tools one at a time: asks the plugin with a fresh user action token (within the
 * host's deadline for `tryItTool`), checks the answer whole and does it in the area. Every line
 * names the plugin.
 */
export class TryItToolUser {
  readonly #host: TryItToolHost;
  #busy: TryItPluginTool | null = null;

  constructor(host: TryItToolHost) {
    this.#host = host;
  }

  /** The tool waiting for its plugin's answer, or `null`. */
  get busy(): TryItPluginTool | null {
    return this.#busy;
  }

  /** Uses a tool. Never rejects. */
  async use(request: TryItToolUse): Promise<TryItToolOutcome> {
    const { tool } = request;
    const first = request.source();
    if (first === null) return 'failed';
    const name = tool.pluginName;
    if (this.#busy !== null) {
      first.log.info(`${this.#busy.pluginName}: ${this.#busy.name} is still working.`);
      return 'busy';
    }
    const hit = tryItHitOf(first, request.at);
    this.#busy = tool;
    let answer: unknown;
    try {
      answer = await this.#host.callApp(tool.pluginId, 'tryItTool', [
        tool.id,
        hit,
        { ...request.context, action: this.#host.userAction() },
      ]);
    } catch (error) {
      const source = request.source();
      const code = codeOf(error);
      source?.log.info(
        code === 'plugin.timeout'
          ? `${name}: ${tool.name} took too long to answer; nothing was done.`
          : code === 'plugin.unavailable'
            ? `${name} is not running, so ${tool.name} did nothing.`
            : `${name}: ${tool.name} stopped with an error; nothing was done.`,
      );
      return 'failed';
    } finally {
      this.#busy = null;
    }
    const source = request.source();
    if (source === null) return 'failed';
    const checked = checkTryItActions(answer);
    if (!checked.ok) {
      source.log.info(`${name}: ${tool.name} ${checked.reason}; nothing was done.`);
      return 'refused';
    }
    if (checked.actions.length === 0) {
      source.log.info(`${name}: ${tool.name} did nothing here.`);
      return 'done';
    }
    doTryItActions(source, checked.actions, name);
    return 'done';
  }
}
