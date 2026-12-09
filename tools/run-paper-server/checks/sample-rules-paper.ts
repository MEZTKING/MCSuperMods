/**
 * The scenarios of `fixtures/sample-rules-paper` on a Paper server (B1106, ADR 0144 D11): the
 * file `scenarios.json` (format 1, its README) that `SampleRulesPaperParityTest` plays on Fabric,
 * played here by console commands and headless stand-in players, in its `paper` column with the
 * exported plugin (`--plugin`: the function route and the script host) and in its `datapack`
 * column with the vanilla data pack alone (`--datapack`: the function route).
 *
 * Time follows `round.ts` (the server's own game time, read after every batch of console
 * commands): a `wait` of n ticks ends n ticks after the step before it, an `expect` passes when
 * each of its reads has held once by its `within` ticks (40 when absent), and consecutive console
 * actions run together in one tick, as the GameTest runs them. A read of a player's chat, titles
 * or dialogs first waits until that player's client has read everything the server sent it
 * (`Round.sync`). One row a scenario: it passes, or fails with the action it stopped on and what
 * was there instead.
 *
 * With the plugin, two more phases after the scenarios: an operator stand-in types a command
 * whose rule runs commands as the world and as the player, and the lines it is sent are noted
 * (ADR 0144 PR11: whether operators see the console's answers); then sixteen stand-ins stay for
 * 200 ticks so the script host's cost covers a full server (D13). The host writes its cost line
 * when the plugin is disabled, so it is read after the server has stopped (`costRows`): at most
 * 1 ms a tick on average.
 *
 * The world is a flat one with its layers given (no `No key layers` error line, B1096), no
 * structures, flight allowed (a stand-in sends no movement and hangs where it is put) and
 * unsigned chat taken (`enforce-secure-profile=false`).
 *
 * Only erasable TypeScript and `node:` imports.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Bot } from '../bot/client.ts';
import { Failed, type Player, Round, TICK_MEAN, TICK_PERCENTILES } from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const NS = 'msm_sample_rules_paper';

/** The scenario file, read from the repository (or from `MSM_PARITY_SCENARIOS`). */
export const SCENARIOS_FILE = fileURLToPath(
  new URL('../../../fixtures/sample-rules-paper/scenarios.json', import.meta.url),
);

/** The suite's world: flat, its layers given, nothing generated on it. */
export const LEVEL_TYPE = 'minecraft:flat';
export const PROPERTIES: readonly string[] = [
  'generate-structures=false',
  'allow-flight=true',
  'enforce-secure-profile=false',
  'generator-settings={"layers":[{"block":"minecraft:bedrock","height":1},{"block":"minecraft:dirt","height":2},{"block":"minecraft:grass_block","height":1}],"biome":"minecraft:plains"}',
];

/** The GameTest's default `within` and the world's readiness bound, in ticks. */
export const WITHIN = 40;
export const WORLD_WITHIN = 400;
/** The stand-ins of the cost phase and how long they stay (D13). */
export const COST_PLAYERS = 16;
export const COST_TICKS = 200;
/** The script host's cost bar (ADR 0144 D13, ADR 0132 K19): milliseconds a tick on average. */
export const COST_LIMIT_MS = 1;

export type Column = 'fabric' | 'paper' | 'datapack';

export interface Read {
  test?: string;
  count?: string;
  is?: number;
  items?: string;
  of?: string;
  heard?: string;
  not_heard?: string;
  title?: string;
  dialogs?: number;
  by?: string;
  columns?: Column[];
}

export interface Action {
  console?: string;
  player?: string;
  does?: string;
  text?: string;
  at?: number[];
  entity?: string;
  slot?: number;
  wait?: number;
  expect?: Read[];
  within?: number;
  columns?: Column[];
}

export interface Scenario {
  id: string;
  name: string;
  columns: Column[];
  rules: string[];
  players: string[];
  actions: Action[];
  cleanup?: string[];
}

export interface ScenarioFile {
  format: 1;
  namespace: string;
  world: { setup: string[]; ready: Read[] };
  scenarios: Scenario[];
  not_played: { rule: string; why: string }[];
}

/** Reads and checks the scenario file's shape (format 1). */
export function readScenarios(text: string): ScenarioFile {
  const file = JSON.parse(text) as Partial<ScenarioFile>;
  if (file.format !== 1) throw new Error(`scenarios.json is format ${String(file.format)}, not 1`);
  if (file.namespace !== NS)
    throw new Error(`scenarios.json is for ${String(file.namespace)}, not ${NS}`);
  if (!Array.isArray(file.world?.setup) || !Array.isArray(file.world?.ready))
    throw new Error('scenarios.json has no world setup and ready reads');
  if (!Array.isArray(file.scenarios)) throw new Error('scenarios.json has no scenarios');
  for (const scenario of file.scenarios) {
    for (const [i, action] of scenario.actions.entries()) {
      const keys = ['console', 'player', 'wait', 'expect'].filter((k) => k in action);
      if (keys.length !== 1)
        throw new Error(
          `${scenario.id}, action ${i + 1}: exactly one of console, player, wait and expect, not ${keys.join(', ') || 'none'}`,
        );
    }
  }
  return file as ScenarioFile;
}

export function loadScenarios(env: Record<string, string | undefined> = process.env): ScenarioFile {
  return readScenarios(readFileSync(env.MSM_PARITY_SCENARIOS ?? SCENARIOS_FILE, 'utf8'));
}

/** Whether a scenario, an action or a read belongs to `column` (no `columns`: every one). */
export function inColumn(entry: { columns?: readonly string[] }, column: Column): boolean {
  return entry.columns === undefined || entry.columns.includes(column);
}

/** The scenarios of `column`, each with its actions and reads of that column. */
export function scenariosOf(file: ScenarioFile, column: Column): Scenario[] {
  return file.scenarios
    .filter((s) => inColumn(s, column))
    .map((s) => ({
      ...s,
      actions: s.actions
        .filter((a) => inColumn(a, column))
        .map((a) =>
          a.expect === undefined
            ? a
            : { ...a, expect: a.expect.filter((r) => inColumn(r, column)) },
        ),
    }));
}

// ---------------------------------------------------------------- reads

/** The answers a console read can get: a test, a count of items, or the error that ends it. */
export const READ_ANSWER =
  /^(?:Test (?:passed|failed)|Found \d+ matching item|No items were found|No player was found|No entity was found|Unknown |Incorrect argument|Invalid |Expected )/;

/** The console command that asks a read, or `undefined` for a read of a player's client. */
export function question(read: Read): string | undefined {
  if (read.test !== undefined) return `execute ${read.test}`;
  if (read.count !== undefined) return `execute if entity ${read.count}`;
  if (read.items !== undefined) return `clear ${read.of ?? ''} ${read.items} 0`;
  return undefined;
}

/** The number a console answer gives: a test's count (1 for a plain pass, 0 for a failure) or the items found; -1 for none. */
export function answerNumber(answer: string | undefined): number {
  if (answer === undefined) return -1;
  const test = /^Test (passed|failed)(?:[.,] count: (\d+))?/i.exec(answer);
  if (test !== null) return test[1] === 'failed' ? 0 : Number(test[2] ?? 1);
  const found = /^Found (\d+) matching item/.exec(answer);
  if (found !== null) return Number(found[1]);
  if (/^No items were found/.test(answer)) return 0;
  return -1;
}

/** Whether a console read held with `answer`. */
export function answerHolds(read: Read, answer: string | undefined): boolean {
  const n = answerNumber(answer);
  if (read.test !== undefined) return n > 0;
  return n === read.is;
}

/** What a stand-in's client was sent: chat lines, titles, dialogs. */
export interface Heard {
  chat: readonly string[];
  titles: readonly string[];
  dialogs: number;
}

/** Whether a read of a player's client held. */
export function playerHolds(read: Read, heard: Heard): boolean {
  if (read.heard !== undefined)
    return heard.chat.some((line) => line.includes(read.heard as string));
  if (read.not_heard !== undefined)
    return !heard.chat.some((line) => line.includes(read.not_heard as string));
  if (read.title !== undefined)
    return heard.titles.some((line) => line.includes(read.title as string));
  if (read.dialogs !== undefined) return heard.dialogs >= read.dialogs;
  throw new Failed(
    `a read is none of test, count, items, heard, not_heard, title and dialogs: ${JSON.stringify(read)}`,
  );
}

/** A read as the failure message names it, with what was there instead where it can say. */
export function describeRead(
  read: Read,
  answer: string | undefined,
  heard: Heard | undefined,
): string {
  const { columns: _columns, ...shown } = read;
  let text = JSON.stringify(shown);
  if (read.count !== undefined || read.items !== undefined)
    text += ` (was ${answerNumber(answer)})`;
  else if (read.test !== undefined && answer !== undefined && answerNumber(answer) < 0)
    text += ` (answer: ${answer})`;
  else if (heard !== undefined)
    text += ` (heard ${JSON.stringify(heard.chat.slice(-24))}, titles ${JSON.stringify(heard.titles)}, dialogs ${heard.dialogs})`;
  return text;
}

// ---------------------------------------------------------------- the cost (D13)

/** The script host's cost line, written when the plugin is disabled (B1100). */
export const COST_LINE =
  /rule scripts took ([\d.]+) ms a tick on average and ([\d.]+) ms at most, over (\d+) ticks with work/;

/** The last cost line of the log, or `undefined`. */
export function costOf(
  lines: readonly string[],
): { mean: number; max: number; ticks: number } | undefined {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = COST_LINE.exec(lines[i] as string);
    if (m !== null) return { mean: Number(m[1]), max: Number(m[2]), ticks: Number(m[3]) };
  }
  return undefined;
}

/** The cost row, read from the log once the server has stopped (with the plugin only). */
export function costRows(lines: readonly string[], bridge: boolean): Row[] {
  if (!bridge) return [];
  const test = 'sample-rules-paper paper';
  const name = `the script host's cost: at most ${COST_LIMIT_MS} ms a tick on average (ADR 0144 D13)`;
  const cost = costOf(lines);
  if (cost === undefined)
    return [
      { test, name, pass: false, detail: 'the plugin logged no cost line when it was disabled' },
    ];
  return [
    {
      test,
      name,
      pass: cost.mean <= COST_LIMIT_MS,
      detail: `${cost.mean} ms on average, ${cost.max} ms at most, over ${cost.ticks} ticks with work`,
    },
  ];
}

// ---------------------------------------------------------------- the run

/** The scenarios of the run's column; every row is also given to `ctx.report` as it is made. */
export async function sampleRulesPaper(ctx: CheckContext, file = loadScenarios()): Promise<Row[]> {
  const column: Column = ctx.bridge ? 'paper' : 'datapack';
  const test = `sample-rules-paper ${column}`;
  const rows: Row[] = [];
  const row = (name: string, pass: boolean | null, detail: unknown = ''): void => {
    const r = { test, name, pass, detail: String(detail).slice(0, 1200) };
    rows.push(r);
    ctx.report(r);
  };
  // The rounds' own rows are not this suite's: each scenario is one row.
  const scratch: Row[] = [];
  const started = await new Round(ctx, test, scratch).now();

  // The world: its setup once, then its readiness reads until each has held.
  const world = new Round(ctx, test, scratch);
  world.tick = started;
  await world.act(...file.world.setup);
  try {
    await expectReads(world, new Map(), file.world.ready, WORLD_WITHIN, 'the world is ready');
    row('the world is ready', true);
  } catch (error) {
    row('the world is ready', false, describe(error));
    return rows;
  }

  const scenarios = scenariosOf(file, column);
  let green = 0;
  for (const scenario of scenarios) {
    const round = new Round(ctx, test, scratch);
    round.tick = await round.now();
    const from = round.tick;
    const players = new Map<string, Player>();
    let failure: string | undefined;
    try {
      await play(round, players, scenario);
    } catch (error) {
      failure = describe(error);
    }
    try {
      if (scenario.cleanup !== undefined && scenario.cleanup.length > 0)
        await round.act(...scenario.cleanup);
      await leaveAll(round, players);
    } catch (error) {
      failure ??= `the cleanup: ${describe(error)}`;
    }
    if (failure === undefined) green++;
    row(scenario.id, failure === undefined, failure ?? `${round.tick - from} ticks`);
  }
  const ticks = (await new Round(ctx, test, scratch).now()) - started;
  row(
    `${green} of ${scenarios.length} scenarios green in the ${column} column`,
    null,
    `${ticks} ticks`,
  );

  if (ctx.bridge) {
    await operatorAnswers(ctx, row, scratch);
    await fullServer(ctx, row, scratch);
  }
  return rows;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Plays one scenario's actions (those of the column) in order; throws `Failed` on the first that fails. */
async function play(round: Round, players: Map<string, Player>, scenario: Scenario): Promise<void> {
  const actions = scenario.actions;
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i] as Action;
    const where = `action ${i + 1}`;
    try {
      if (action.console !== undefined) {
        // Console actions in a row run in one tick, as the GameTest runs them.
        const commands = [action.console];
        while (actions[i + 1]?.console !== undefined)
          commands.push(actions[++i]?.console as string);
        await round.act(...commands);
      } else if (action.wait !== undefined) {
        await round.waitTicks(action.wait);
      } else if (action.expect !== undefined) {
        await expectReads(round, players, action.expect, action.within ?? WITHIN, where);
      } else if (action.player !== undefined) {
        await does(round, players, action);
      }
    } catch (error) {
      throw new Failed(`${where}: ${describe(error)}`);
    }
  }
}

/** The stand-in `name`, online. */
function online(players: Map<string, Player>, name: string): Player {
  const player = players.get(name);
  if (player === undefined || player.bot.closed) throw new Failed(`${name} is not online`);
  return player;
}

/** What a stand-in does (the README's table of `does`). */
async function does(round: Round, players: Map<string, Player>, action: Action): Promise<void> {
  const name = action.player as string;
  if (action.does === 'join') {
    if (players.has(name)) throw new Failed(`${name} is online already`);
    const [player] = await round.join([name]);
    players.set(name, player as Player);
    round.tick = await round.now();
    return;
  }
  const player = online(players, name);
  const bot = player.bot;
  switch (action.does) {
    case 'leave':
      await leave(round, players, [player]);
      return;
    case 'respawn':
      await round.player(() => bot.respawn());
      return;
    case 'chat':
      await round.sync(player);
      await round.player(() => bot.say(action.text ?? ''));
      return;
    case 'command':
      // The command has run once its client has the answer to a later one.
      await round.player(async () => {
        bot.command(action.text ?? '');
        await round.sync(player);
      });
      return;
    case 'break':
      // A teleport not yet confirmed makes the server drop a break or a use.
      await round.sync(player);
      await round.player(async () => {
        bot.standOnGround();
        await bot.waitForAck(bot.startBreaking(at(action)));
      });
      return;
    case 'use_on':
      await round.sync(player);
      await round.player(async () => {
        await bot.waitForAck(bot.useOn(at(action)));
      });
      return;
    case 'use_item':
      await round.sync(player);
      await round.player(async () => {
        await bot.waitForAck(bot.useItem());
      });
      return;
    case 'interact': {
      const tag = action.entity ?? '';
      const entity = await round.entityFor(player, `@e[tag=${tag},limit=1]`);
      if (entity === undefined)
        throw new Failed(`no entity tagged ${tag} reached ${name}'s client`);
      await round.sync(player);
      await round.player(async () => {
        bot.interact(entity);
        await round.sync(player);
      });
      return;
    }
    case 'click':
      await round.sync(player);
      await round.player(async () => {
        bot.clickInventory(action.slot ?? 0);
        await round.sync(player);
      });
      return;
    default:
      throw new Failed(`a player cannot "${String(action.does)}"`);
  }
}

function at(action: Action): number[] {
  const pos = action.at;
  if (pos === undefined || pos.length !== 3) throw new Failed('the action has no "at" (x y z)');
  return pos;
}

/** The players leave and the step ends once the server no longer lists them. */
async function leave(round: Round, players: Map<string, Player>, gone: Player[]): Promise<void> {
  if (gone.length === 0) return;
  for (const player of gone) {
    player.bot.close();
    players.delete(player.name);
    const i = round.players.indexOf(player);
    if (i >= 0) round.players.splice(i, 1);
  }
  const end = Date.now() + 10_000;
  for (;;) {
    const b = round.batch();
    const refs = gone.map((p) =>
      b.ask(`execute if entity @a[name=${p.name}]`, READ_ANSWER, answerNumber),
    );
    round.tick = await b.send();
    if (refs.every((r) => r.value === 0)) return;
    if (Date.now() > end)
      throw new Failed(`${gone.map((p) => p.name).join(', ')} still listed after leaving`);
    await round.ctx.sleep(50);
  }
}

async function leaveAll(round: Round, players: Map<string, Player>): Promise<void> {
  await leave(round, players, [...players.values()]);
}

function heardBy(players: Map<string, Player>, name: string): Heard {
  const bot: Bot = online(players, name).bot;
  return { chat: bot.chat, titles: bot.titles, dialogs: bot.dialogs };
}

/**
 * An `expect`: its reads are asked again each step until each has held once; fails when one
 * has not held within `within` ticks, naming each read still open with what was there.
 */
async function expectReads(
  round: Round,
  players: Map<string, Player>,
  reads: readonly Read[],
  within: number,
  what: string,
): Promise<void> {
  let open = [...reads];
  const answers = new Map<Read, string | undefined>();
  const evaluate = async (): Promise<boolean> => {
    const names = [
      ...new Set(open.flatMap((r) => (question(r) === undefined ? [r.by ?? ''] : []))),
    ];
    const listening = names.map((n) => online(players, n));
    if (listening.length > 0) await round.sync(...listening);
    const b = round.batch();
    const refs = open.map((r) => {
      const command = question(r);
      return command === undefined ? undefined : b.ask(command, READ_ANSWER, (a) => a);
    });
    await b.send();
    open = open.filter((r, i) => {
      const ref = refs[i];
      if (ref === undefined) return !playerHolds(r, heardBy(players, r.by ?? ''));
      answers.set(r, ref.value);
      return !answerHolds(r, ref.value);
    });
    return open.length === 0;
  };
  try {
    await round.within(within, what, evaluate);
  } catch (error) {
    if (!(error instanceof Failed)) throw error;
    const shown = open.map((r) =>
      describeRead(
        r,
        answers.get(r),
        question(r) === undefined && players.get(r.by ?? '') !== undefined
          ? heardBy(players, r.by ?? '')
          : undefined,
      ),
    );
    throw new Failed(`${error.message.replace(`: ${what}`, '')}: ${shown.join('; ')}`);
  }
}

// ---------------------------------------------------------------- with the plugin

/** The command the operator types: its rule runs commands as the world and as the player. */
export const OPERATOR_COMMAND = 'rp_world';

/**
 * PR11: an operator stand-in types a command whose rule runs commands from the console (the
 * world's, and a player's as `execute as <uuid> at @s run`), beside a player who is not one;
 * the lines each is sent while the command runs are noted.
 */
async function operatorAnswers(
  ctx: CheckContext,
  row: (name: string, pass: boolean | null, detail?: unknown) => void,
  scratch: Row[],
): Promise<void> {
  const round = new Round(ctx, 'operator', scratch);
  const players = new Map<string, Player>();
  try {
    round.tick = await round.now();
    const joined = await round.join(['RpOperator', 'RpWatcher']);
    for (const p of joined) players.set(p.name, p);
    const [operator, watcher] = joined as [Player, Player];
    await round.act(
      'op RpOperator',
      'fill 27 98 46 34 99 51 minecraft:stone',
      'tp RpOperator 31.5 100 48.5',
      'tp RpWatcher 33.5 100 48.5',
    );
    await round.sync(operator, watcher);
    const from = [operator.bot.chat.length, watcher.bot.chat.length];
    operator.bot.command(OPERATOR_COMMAND);
    await round.waitTicks(20);
    await round.sync(operator, watcher);
    const heard = (p: Player, i: number) => p.bot.chat.slice(from[i]);
    const opLines = heard(operator, 0);
    const otherLines = heard(watcher, 1);
    row(
      "the console's answers to a rule's commands, as an operator and as a player sees them (PR11)",
      null,
      `operator: ${JSON.stringify(opLines)}; not an operator: ${JSON.stringify(otherLines)}`,
    );
  } catch (error) {
    row("the console's answers to a rule's commands (PR11)", false, describe(error));
  } finally {
    await round
      .act(
        'deop RpOperator',
        'kill @e[type=minecraft:pig]',
        'kill @e[type=minecraft:item]',
        'kill @e[type=minecraft:marker,tag=rp_spawn]',
        'fill 27 98 46 34 100 51 minecraft:air',
        'weather clear',
        'gamerule minecraft:keep_inventory false',
        'worldborder set 59999968',
        'setworldspawn 4 100 -12',
      )
      .catch(() => {});
    await leaveAll(round, players).catch(() => {});
  }
}

/**
 * D13: sixteen stand-ins stay `COST_TICKS` ticks, so the host's cost covers a full server; the
 * server's own tick time is noted.
 */
async function fullServer(
  ctx: CheckContext,
  row: (name: string, pass: boolean | null, detail?: unknown) => void,
  scratch: Row[],
): Promise<void> {
  const round = new Round(ctx, 'cost', scratch);
  const players = new Map<string, Player>();
  try {
    round.tick = await round.now();
    const names = Array.from(
      { length: COST_PLAYERS },
      (_, i) => `RpCost${String(i).padStart(2, '0')}`,
    );
    const joined = await round.join(names, (i) => [
      4.5 + 2 * (i % 8),
      100,
      -20.5 - 2 * Math.floor(i / 8),
    ]);
    for (const p of joined) players.set(p.name, p);
    round.tick = await round.now();
    await round.waitTicks(COST_TICKS);
    const from = ctx.lines().length;
    const b = round.batch();
    const pct = b.ask('tick query', TICK_PERCENTILES, (a) =>
      a === undefined ? undefined : TICK_PERCENTILES.exec(a),
    );
    await b.send();
    // The mean is the answer's third line, logged without the chat prefix.
    const meanLine = ctx
      .lines()
      .slice(from)
      .find((line) => TICK_MEAN.test(line.trim()));
    const mean = meanLine === undefined ? undefined : TICK_MEAN.exec(meanLine.trim())?.[1];
    const p = pct.value;
    row(
      `the server tick time with ${COST_PLAYERS} stand-ins for ${COST_TICKS} ticks (the host's own cost is read when the plugin is disabled)`,
      null,
      p === undefined || p === null
        ? 'no answer to tick query'
        : `mean ${mean ?? '?'} ms, P50 ${p[1]} ms, P95 ${p[2]} ms, P99 ${p[3]} ms over ${p[4]} ticks`,
    );
  } catch (error) {
    row(`${COST_PLAYERS} stand-ins for ${COST_TICKS} ticks`, false, describe(error));
  } finally {
    await leaveAll(round, players).catch(() => {});
  }
}
