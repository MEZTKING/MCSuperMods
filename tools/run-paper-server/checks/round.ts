/**
 * What the checks of `fixtures/sample-community-games` share on a Paper server (B790): the
 * steps of `SampleCommunityGamesParityTest` (`once`, `waitTicks`, `within`) on the server's own
 * game time, a batch of console probes answered in one tick, stand-in players, the killing blow
 * and the arrow, survival mining, the world's shape a round must hand back, and the reading of
 * the server's tick time with sixteen stand-ins that replaces the tick cost tests.
 *
 * Time. The GameTest steps run one a tick: a step is first called on the tick after the last
 * one finished, `within(n)` fails when its condition is still false on the n-th tick after
 * that, and `waitTicks(n)` ends n ticks after its first call. Here every probe batch carries
 * `time query gametime` after its probes, so its answer is the tick the probes were read on (or
 * a later one: the stricter side). A `within` passes only when the condition was seen true by
 * the deadline, and the next step counts from the first tick it can have become true (the tick
 * after the last probe that read it false: earlier than or equal to the GameTest's tick, the
 * stricter side again). An action's commands are sent together with the time query, so the next
 * step counts from the tick the action ran on. Nothing waits on wall time.
 *
 * The world's shape (`WorldShape` of the Java test) is read as the server saved it: `save-all
 * flush`, then the overworld's `world_border.dat` (centre, size, damage, buffer, warnings) and
 * the scoreboard's display slots from the saved files, and the game rules from `gamerule`.
 *
 * Only erasable TypeScript and `node:` imports.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Bot } from '../bot/client.ts';
import { type Nbt, Reader } from '../bot/packets.ts';
import { ANSWER } from '../server.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';
import { CLEAR, DATA, passed, TEST } from './sample-game-modes.ts';

// ---------------------------------------------------------------- games

/** A game's states, as `#<path>.state` holds them. */
export const WAITING = 0;
export const COUNTDOWN = 1;
export const PLAYING = 2;
export const ENDING = 3;

/** One game of the fixture: its namespace and the id path of its `msm:game`. */
export class Game {
  readonly namespace: string;
  readonly path: string;

  constructor(namespace: string, path: string) {
    this.namespace = namespace;
    this.path = path;
  }

  get objective(): string {
    return `${this.namespace}.msm_game`;
  }

  /** The id path with `/` as `.`, as holders and tags have it. */
  get dotted(): string {
    return this.path.replaceAll('/', '.');
  }

  /** An objective of the game's mechanics, `<ns>.msm_<name>`. */
  mechanic(name: string): string {
    return `${this.namespace}.msm_${name}`;
  }

  /** The game's entity tag `<ns>.game.<path>.<name>`. */
  tag(name: string): string {
    return `${this.namespace}.game.${this.dotted}.${name}`;
  }

  fn(name: string): string {
    return `${this.namespace}:msm_games/game/${this.path}/${name}`;
  }

  /** A holder `#<dotted path>.<name>` (on {@link Game.objective}). */
  holder(name: string): string {
    return `#${this.dotted}.${name}`;
  }
}

// ---------------------------------------------------------------- answers

export const GAMETIME = /^The game time is (\d+)/;
// A player on a team is named with the team's prefix ("[Red] amy has 3 [Points]").
export const SCORE_ANSWER =
  /^(?:.+ has (-?\d+) \[|Can't get value of |Unknown scoreboard objective|No player was found)/;
export const GAMERULE =
  /^(?:Game rule (\S+) is currently set to:? (\S+)|Incorrect argument|Unknown)/;
export const SAVED = /^(?:Saved the game|Saving is already)/;
export const DAMAGE = /^(?:Applied [\d.]+ damage to |Target is invulnerable|No entity was found)/;
export const ANY = /./;
export const ATTRIBUTE =
  /^(?:The (?:base )?value of attribute .* is (-?[\d.]+(?:E-?\d+)?)|No entity was found|Entity .* has no attribute)/;
export const MODES = ['survival', 'creative', 'adventure', 'spectator'];

function attributeValue(answer: string | undefined): number | undefined {
  const m = answer === undefined ? null : ATTRIBUTE.exec(answer);
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

/** A number a probe read, or `undefined` for none (no score, no answer). */
export function scoreNumber(answer: string | undefined): number | undefined {
  if (answer === undefined) return undefined;
  const m = SCORE_ANSWER.exec(answer);
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

/** The count of `execute if`: `Test passed. Count: n` is n, a plain pass 1, a failure 0. */
export function testCount(answer: string | undefined): number {
  if (answer === undefined) return -1;
  if (passed(answer) !== true) return passed(answer) === false ? 0 : -1;
  const m = /Count: (\d+)/.exec(answer);
  return m === null ? 1 : Number(m[1]);
}

/** Whether `pos` is less than `distance` blocks from `at` (the Java test's `close`: 0.5). */
export function close(pos: readonly number[], at: readonly number[], distance = 0.5): boolean {
  if (pos.length !== 3 || at.length !== 3) return false;
  return Math.hypot(...pos.map((v, i) => v - (at[i] as number))) < distance;
}

/** A `gamerule` answer as the Java test's `rule`: a true rule is 1, a false one 0. */
export function ruleValue(answer: string | undefined): number | undefined {
  const m = answer === undefined ? null : GAMERULE.exec(answer);
  if (m?.[2] === undefined) return undefined;
  if (m[2] === 'true') return 1;
  if (m[2] === 'false') return 0;
  return Number(m[2]);
}

/** A failed step: the test stops there, as a failed assertion stops a GameTest. */
export class Failed extends Error {}

/** One probe's answer, filled when its batch is sent. */
export interface Ref<T> {
  value: T;
}

/** Console probes sent in one write and answered in one tick, with the game time after them. */
export class Batch {
  private readonly round: Round;
  /** Each command in order, with the pattern of its answer (`undefined`: no answer read). */
  private readonly questions: [string, RegExp | undefined][] = [];
  private readonly fills: ((answer: string | undefined) => void)[] = [];

  constructor(round: Round) {
    this.round = round;
  }

  ask<T>(command: string, pattern: RegExp, read: (answer: string | undefined) => T): Ref<T> {
    const ref = { value: read(undefined) };
    this.questions.push([command, pattern]);
    this.fills.push((answer) => {
      ref.value = read(answer);
    });
    return ref;
  }

  /** `execute if <condition>`: true, false, or `undefined` for no answer. */
  test(condition: string): Ref<boolean | undefined> {
    return this.ask(`execute if ${condition}`, TEST, passed);
  }

  /** `execute if <condition>`'s count: 0 when it fails. */
  count(condition: string): Ref<number> {
    return this.ask(`execute if ${condition}`, TEST, testCount);
  }

  score(holder: string, objective: string): Ref<number | undefined> {
    return this.ask(`scoreboard players get ${holder} ${objective}`, SCORE_ANSWER, scoreNumber);
  }

  /** The value part of `data get <target> [path]`, or `undefined` when there is none. */
  data(target: string): Ref<string | undefined> {
    return this.ask(`data get ${target}`, DATA, (a) =>
      a === undefined ? undefined : (DATA.exec(a)?.[1] ?? undefined),
    );
  }

  /** How many of `item` a player carries (`clear <player> <item> 0`), -1 for no answer. */
  items(player: string, item: string): Ref<number> {
    return this.ask(`clear ${player} ${item} 0`, CLEAR, (a) => {
      if (a === undefined) return -1;
      const m = CLEAR.exec(a);
      if (m === null) return -1;
      return m[1] === undefined ? 0 : Number(m[1]);
    });
  }

  /** Whether the player carries the entity tag (dead players too: `@a` keeps them). */
  has(player: string, tag: string): Ref<boolean | undefined> {
    return this.test(`entity @a[name=${player},tag=${tag}]`);
  }

  /** The player's game mode: `survival`, `creative`, `adventure` or `spectator`. */
  mode(player: string): Ref<string | undefined> {
    return this.ask(`data get entity ${player} playerGameType`, DATA, (a) => {
      const id = a === undefined ? undefined : DATA.exec(a)?.[1];
      return id === undefined ? undefined : (MODES[Number(id)] ?? id);
    });
  }

  /** The base value of the player's most health (`maxHealth`). */
  maxHealth(player: string): Ref<number | undefined> {
    return this.ask(`attribute ${player} minecraft:max_health base get`, ATTRIBUTE, attributeValue);
  }

  /** An attribute's value with its modifiers. */
  attribute(player: string, attribute: string): Ref<number | undefined> {
    return this.ask(`attribute ${player} ${attribute} get`, ATTRIBUTE, attributeValue);
  }

  /** The entity's position, `[x, y, z]`, or `[]`. */
  pos(target: string): Ref<number[]> {
    return this.ask(`data get entity ${target} Pos`, DATA, (a) => {
      const v = a === undefined ? undefined : DATA.exec(a)?.[1];
      return v === undefined
        ? []
        : [...v.matchAll(/-?\d+(?:\.\d+)?(?:E-?\d+)?/gi)].map((m) => Number(m[0]));
    });
  }

  /** The block's id at `x y z` among `candidates` (one probe each), or `other`. */
  blockOf(pos: readonly number[], candidates: readonly string[]): Ref<string> {
    const refs = candidates.map((block) => this.test(`block ${pos.join(' ')} ${block}`));
    const ref: Ref<string> = { value: 'other' };
    this.after(() => {
      const i = refs.findIndex((r) => r.value === true);
      ref.value = i < 0 ? 'other' : (candidates[i] as string);
    });
    return ref;
  }

  private readonly afters: (() => void)[] = [];

  /** Runs `fn` once the batch's answers are in. */
  after(fn: () => void): void {
    this.afters.push(fn);
  }

  rule(name: string): Ref<number | undefined> {
    return this.ask(`gamerule ${name}`, GAMERULE, ruleValue);
  }

  /** A probe score stored from `command`'s result (`execute store result`), read back. */
  stored(command: string): Ref<number | undefined> {
    this.silent(`execute store result score #probe ${PROBE_OBJECTIVE} run ${command}`);
    return this.score('#probe', PROBE_OBJECTIVE);
  }

  /** A command whose answer is read but not parsed (an action inside the batch). */
  run(command: string, pattern: RegExp = ANY): Ref<string | undefined> {
    return this.ask(command, pattern, (a) => a);
  }

  /** A command sent in its place in the batch whose answer is not read. */
  silent(command: string): void {
    this.questions.push([command, undefined]);
    this.fills.push(() => {});
  }

  /** Sends the batch; returns the game time it was read on. */
  async send(): Promise<number> {
    const commands = this.round.ctx.commands;
    const server = commands.server;
    const all: [string, RegExp | undefined][] = [
      ...this.questions,
      ['time query gametime', GAMETIME],
    ];
    let index = server.lines.length;
    server.send(all.map(([command]) => command).join('\n'));
    const answers: (string | undefined)[] = [];
    for (const [, pattern] of all) {
      if (pattern === undefined) {
        answers.push(undefined);
        continue;
      }
      const isAnswer = (line: string): boolean => {
        const text = ANSWER.exec(line)?.[1];
        return text !== undefined && pattern.test(text);
      };
      const line = await server.waitFor(isAnswer, index, commands.seconds);
      if (line === undefined) {
        answers.push(undefined);
        continue;
      }
      index = server.lines.indexOf(line, index) + 1;
      answers.push(ANSWER.exec(line)?.[1]);
    }
    answers.forEach((answer, i) => {
      if (i < this.fills.length) this.fills[i]?.(answer);
    });
    for (const fn of this.afters) fn();
    const time = answers[answers.length - 1];
    const m = time === undefined ? null : GAMETIME.exec(time);
    if (m === null) throw new Failed('the server did not answer the time query');
    this.round.observed = Number(m[1]);
    return this.round.observed;
  }
}

/** The scoreboard objective the probes store numbers in (made by {@link Round.begin}). */
export const PROBE_OBJECTIVE = 'msm_paper_probe';

// ---------------------------------------------------------------- the world's shape

/** The game rules the games turn during a round (`TURNED_RULES`). */
export const TURNED_RULES = [
  'pvp',
  'natural_health_regeneration',
  'keep_inventory',
  'show_death_messages',
  'show_advancement_messages',
  'block_drops',
  'immediate_respawn',
  'fall_damage',
] as const;

/** The display slots a round may show an objective in (`ROUND_SLOTS`). */
export const ROUND_SLOTS = ['list', 'below_name', 'sidebar'] as const;

export interface WorldShape {
  size: number;
  centreX: number;
  centreZ: number;
  damage: number;
  buffer: number;
  warningBlocks: number;
  warningTime: number;
  rules: (number | undefined)[];
  slots: string[];
}

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
}

/** Whether two shapes are the same, the border's numbers to a millionth (as the Java test). */
export function sameShape(a: WorldShape, b: WorldShape): boolean {
  return (
    near(a.size, b.size) &&
    near(a.centreX, b.centreX) &&
    near(a.centreZ, b.centreZ) &&
    near(a.damage, b.damage) &&
    near(a.buffer, b.buffer) &&
    a.warningBlocks === b.warningBlocks &&
    a.warningTime === b.warningTime &&
    JSON.stringify(a.rules) === JSON.stringify(b.rules) &&
    JSON.stringify(a.slots) === JSON.stringify(b.slots)
  );
}

export function describeShape(s: WorldShape): string {
  return `border ${s.size} at ${s.centreX} ${s.centreZ}, damage ${s.damage}, buffer ${s.buffer}, warning ${s.warningBlocks} blocks ${s.warningTime} s; rules ${TURNED_RULES.map((r, i) => `${r}=${s.rules[i]}`).join(' ')}; slots ${ROUND_SLOTS.map((slot, i) => `${slot}=${s.slots[i] || '-'}`).join(' ')}`;
}

/** Reads a saved gzip NBT file. */
export function readNbtFile(bytes: Uint8Array): Nbt {
  return new Reader(gunzipSync(bytes)).fileNbt();
}

function field(compound: Nbt | undefined, key: string): Nbt | undefined {
  if (compound === null || compound === undefined || typeof compound !== 'object') return undefined;
  if (Array.isArray(compound) || Buffer.isBuffer(compound)) return undefined;
  return (compound as { [key: string]: Nbt })[key];
}

function num(value: Nbt | undefined, fallback: number): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return fallback;
}

/**
 * The border as the overworld's saved `world_border.dat` has it (`data`: `center_x`,
 * `center_z`, `size`, `damage_per_block`, `safe_zone`, `warning_blocks`, `warning_time`), with
 * a vanilla border's defaults for any field it leaves out.
 */
export function borderOf(file: Nbt): Omit<WorldShape, 'rules' | 'slots'> {
  const data = field(file, 'data');
  return {
    size: num(field(data, 'size'), 59_999_968),
    centreX: num(field(data, 'center_x'), 0),
    centreZ: num(field(data, 'center_z'), 0),
    damage: num(field(data, 'damage_per_block'), 0.2),
    buffer: num(field(data, 'safe_zone'), 5),
    warningBlocks: num(field(data, 'warning_blocks'), 5),
    warningTime: num(field(data, 'warning_time'), 15),
  };
}

/** The objectives the saved scoreboard shows in {@link ROUND_SLOTS} (`data.DisplaySlots`). */
export function slotsOf(file: Nbt): string[] {
  const slots = field(field(file, 'data'), 'DisplaySlots');
  return ROUND_SLOTS.map((slot) => {
    const shown = field(slots, slot);
    return typeof shown === 'string' ? shown : '';
  });
}

// ---------------------------------------------------------------- the round

/** A stand-in player of a round: its name and its client. */
export interface Player {
  name: string;
  bot: Bot;
}

/** Where the overworld's saved files are, under the run folder. */
export const OVERWORLD_DATA = join(
  'world',
  'dimensions',
  'minecraft',
  'overworld',
  'data',
  'minecraft',
);
export const WORLD_DATA = join('world', 'data', 'minecraft');

/** The games' chunks round the origin (`ARENA_CHUNKS` of the Java test: 5 each way). */
export const ARENA_CHUNKS = 5;

/** One test's run: its steps on the server's game time, and its rows. */
export class Round {
  readonly ctx: CheckContext;
  readonly test: string;
  /** The tick the last step finished on (as the GameTest counts it; see the file comment). */
  tick = 0;
  /** The game time the last batch was read on. */
  observed = 0;
  readonly players: Player[] = [];
  private readonly rows: Row[];
  private readonly milestones: string[];
  private reached = new Set<string>();
  /** The step the test is at, for a failure's message. */
  step = '';
  /** The game the test plays (set by {@link gameLoads}). */
  game: Game | undefined;

  constructor(ctx: CheckContext, test: string, rows: Row[], milestones: readonly string[] = []) {
    this.ctx = ctx;
    this.test = test;
    this.rows = rows;
    this.milestones = [...milestones];
  }

  get c(): CheckContext['commands'] {
    return this.ctx.commands;
  }

  batch(): Batch {
    return new Batch(this);
  }

  /** The game time now. */
  async now(): Promise<number> {
    return this.batch().send();
  }

  // ------------------------------------------------------------ rows

  row(name: string, pass: boolean | null, detail: unknown = ''): void {
    const row = { test: this.test, name, pass, detail: String(detail).slice(0, 1200) };
    this.rows.push(row);
    this.ctx.report(row);
  }

  /** A milestone of the round reached (the game loads, a round starts, the win ends it...). */
  mark(milestone: string, detail: unknown = ''): void {
    if (this.reached.has(milestone)) return;
    this.reached.add(milestone);
    this.row(milestone, true, detail);
  }

  /** Fails with `message` unless `ok`. */
  check(ok: boolean, message: string): void {
    if (!ok) throw new Failed(message);
  }

  equal(actual: unknown, expected: unknown, what: string): void {
    if (JSON.stringify(actual) !== JSON.stringify(expected))
      throw new Failed(
        `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
      );
  }

  // ------------------------------------------------------------ steps

  /** Runs `commands` together (one write, one tick); the next step counts from their tick. */
  async act(...commands: string[]): Promise<void> {
    const b = this.batch();
    for (const command of commands) b.silent(command);
    this.tick = await b.send();
  }

  /** Runs `commands` and returns their answers (matched to `pattern`), as one step. */
  async actAnswered(
    commands: readonly string[],
    pattern: RegExp = ANY,
  ): Promise<(string | undefined)[]> {
    const b = this.batch();
    const refs = commands.map((command) => b.run(command, pattern));
    this.tick = await b.send();
    return refs.map((r) => r.value);
  }

  /** A player's action as one step: `action` sends its packets, then the step's tick is read. */
  async player(action: () => Promise<void> | void): Promise<void> {
    await action();
    this.tick = await this.now();
  }

  /** Waits until `ticks` ticks after the step that would follow the last one (`waitTicks`). */
  async waitTicks(ticks: number): Promise<void> {
    const target = this.tick + 1 + ticks;
    for (;;) {
      const now = await this.now();
      if (now >= target) break;
      await this.ctx.sleep(Math.max(0, (target - now) * 50 - 60));
    }
    this.tick = target;
  }

  /**
   * Waits until `done` reads true (it reads the world through batches), failing with `what`
   * when it still reads false after `ticks` ticks (`within`). Returns the tick it read true on.
   */
  async within(
    ticks: number,
    what: string,
    done: () => Promise<boolean>,
    /** The condition's batch also acts (a blow, a shot): the step ends on the tick it read true. */
    acting = false,
  ): Promise<number> {
    const deadline = this.tick + 1 + ticks;
    let lastFalse = this.tick;
    this.step = what;
    for (;;) {
      const ok = await done();
      const at = this.observed;
      if (ok) {
        if (at > deadline && lastFalse + 1 > deadline)
          throw new Failed(`not within ${ticks} ticks: ${what} (read true at +${at - this.tick})`);
        if (at > deadline)
          throw new Failed(
            `not within ${ticks} ticks: ${what} (read false at +${lastFalse - this.tick}, true at +${at - this.tick})`,
          );
        this.tick = acting ? at : Math.max(this.tick + 1, lastFalse + 1);
        return at;
      }
      if (at > deadline) throw new Failed(`not within ${ticks} ticks: ${what}`);
      lastFalse = Math.max(lastFalse, at);
    }
  }

  // ------------------------------------------------------------ the game

  async state(game: Game): Promise<number> {
    const b = this.batch();
    const s = b.score(game.holder('state'), game.objective);
    await b.send();
    return s.value ?? -1;
  }

  async holder(game: Game, name: string): Promise<number | undefined> {
    const b = this.batch();
    const s = b.score(game.holder(name), game.objective);
    await b.send();
    return s.value;
  }

  setHolder(game: Game, name: string, value: number): string {
    return `scoreboard players set ${game.holder(name)} ${game.objective} ${value}`;
  }

  /** A step that waits until the game is in `state`. */
  untilState(game: Game, state: number, ticks: number): Promise<number> {
    return this.within(
      ticks,
      `${game.path} in state ${state}`,
      async () => (await this.state(game)) === state,
    );
  }

  /** A step that waits for the countdown (up to `ticks`) and cuts it to its last second. */
  async shortenCountdown(game: Game, ticks = 100): Promise<void> {
    await this.within(ticks, `${game.path} counting down`, async () => {
      const b = this.batch();
      const s = b.score(game.holder('state'), game.objective);
      await b.send();
      if (s.value !== COUNTDOWN) return false;
      // Set in the next write: the GameTest sets it on the tick it reads the countdown.
      this.c.run(this.setHolder(game, 'time', 1));
      return true;
    });
  }

  /** A step that starts an endless game when it is not playing (`playing`). */
  async playing(game: Game): Promise<void> {
    if ((await this.state(game)) !== PLAYING) await this.act(`function ${game.fn('start')}`);
    else this.tick = this.observed;
  }

  /** A step that waits until every player's first join has run (`untilJoined`). */
  async untilJoined(
    game: Game,
    players: readonly Player[] = this.players,
    ticks = 100,
  ): Promise<void> {
    await this.within(ticks, `the first joins of ${game.namespace}`, async () => {
      const b = this.batch();
      const refs = players.map((p) =>
        b.test(
          `entity @a[name=${p.name},advancements={${game.namespace}:msm_games/first_join=true}]`,
        ),
      );
      await b.send();
      return refs.every((r) => r.value === true);
    });
  }

  // ------------------------------------------------------------ players

  /**
   * Stand-ins joined one after another and sent to `at(i)` at once (the Java test places each
   * where it is made); the run's first step loads the games' chunks first.
   */
  async join(names: readonly string[], at?: (i: number) => readonly number[]): Promise<Player[]> {
    const joined: Player[] = [];
    for (const [i, name] of names.entries()) {
      const bot = await this.ctx.join(name);
      const player = { name, bot };
      this.players.push(player);
      joined.push(player);
      // The game takes no damage on a player still loading in: `kill` answers "Killed" and
      // nothing dies until the server has handled the stand-in's `player_loaded` (B1108: the
      // flake in players-die-and-respawn under load). The marker command of `sync` is handled
      // after it on the server's thread, so its answer means the player has finished loading.
      await this.sync(player);
      const pos = at?.(i);
      // Placed where the Java test makes the stand-in, unless the game's first join has already
      // run for it (that sends it where the game wants it, after the GameTest's placing too).
      const first =
        this.game === undefined
          ? ''
          : `unless entity @a[name=${name},advancements={${this.game.namespace}:msm_games/first_join=true}] `;
      if (pos !== undefined) this.c.run(`execute ${first}run tp ${name} ${pos.join(' ')}`);
    }
    return joined;
  }

  /** One player leaves (closes its connection) and is no longer one of the round's. */
  async leave(player: Player): Promise<void> {
    player.bot.close();
    const i = this.players.indexOf(player);
    if (i >= 0) this.players.splice(i, 1);
    await this.ctx.sleep(300);
  }

  /** Every player leaves (closes its connection). */
  async leaveAll(): Promise<void> {
    for (const p of this.players) p.bot.close();
    this.players.length = 0;
    await this.ctx.sleep(300);
  }

  /** The stand-ins named `<prefix>_<name>`, side by side at y 101 from x 4.5, z 4.5 (`standIns`). */
  async standIns(prefix: string, ...names: string[]): Promise<Player[]> {
    return this.join(
      names.map((n) => `${prefix}_${n}`),
      (i) => [4.5 + 2 * i, 101, 4.5],
    );
  }

  /** The player's team, or `undefined` (read from `team` listing through a probe per team). */
  async teamOf(player: string, teams: readonly string[]): Promise<string | undefined> {
    const b = this.batch();
    const refs = teams.map((t) => b.test(`entity @a[name=${player},team=${t}]`));
    await b.send();
    return teams[refs.findIndex((r) => r.value === true)];
  }

  /**
   * A step that lands a killing blow on `victim` with a melee hit's damage source from `killer`,
   * again each tick while the victim is still protected after joining or respawning (`kill`).
   */
  async kill(killer: string, victim: string, ticks = 100): Promise<void> {
    await this.within(
      ticks,
      `a killing blow on ${victim}`,
      async () => {
        const b = this.batch();
        b.run(`damage ${victim} 1000 minecraft:player_attack by ${killer}`, DAMAGE);
        const health = b.data(`entity ${victim} Health`);
        await b.send();
        return Number.parseFloat(health.value ?? '1') <= 0;
      },
      true,
    );
  }

  /** A death that is no one's doing (fall into the void, a generic death). */
  async die(victim: string, type = 'minecraft:generic', ticks = 100): Promise<void> {
    await this.within(
      ticks,
      `${victim}'s death`,
      async () => {
        const b = this.batch();
        b.run(`damage ${victim} 1000 ${type}`, DAMAGE);
        const health = b.data(`entity ${victim} Health`);
        await b.send();
        return Number.parseFloat(health.value ?? '1') <= 0;
      },
      true,
    );
  }

  /**
   * A step that has `shooter` shoot `victim` with an arrow for `amount`, again until it hurts
   * (`shoot`): an arrow is made far above the arena (no gravity), the damage is an arrow's with
   * the arrow as the direct cause and the shooter as the owner, and the arrow is removed.
   */
  async shoot(shooter: string, victim: string, amount: number, what: string): Promise<void> {
    const arrow = `@e[type=minecraft:arrow,tag=${PROBE_TAG},limit=1]`;
    await this.within(
      100,
      what,
      async () => {
        const b = this.batch();
        b.run(
          `execute at ${shooter} run summon minecraft:arrow ~ 300 ~ {NoGravity:1b,Tags:["${PROBE_TAG}"]}`,
          /^(?:Summoned|Unable|Invalid)/,
        );
        const hurt = b.run(
          `damage ${victim} ${amount} minecraft:arrow by ${arrow} from ${shooter}`,
          DAMAGE,
        );
        b.run(`kill ${arrow}`, /^(?:Killed|No entity)/);
        await b.send();
        return hurt.value?.startsWith('Applied') === true;
      },
      true,
    );
  }

  /**
   * Survival mining (`mine`): the player stands on the ground and starts breaking `pos`, holds
   * the button `ticks` ticks after the server took the start, and lets go.
   */
  async mine(player: Player, pos: readonly number[], ticks: number): Promise<void> {
    // A teleport not yet confirmed by the stand-in makes the server drop its use and break packets.
    await this.sync(player);
    player.bot.standOnGround();
    const sequence = player.bot.startBreaking(pos);
    await player.bot.waitForAck(sequence);
    this.tick = await this.now();
    await this.waitTicks(ticks);
    const stop = player.bot.stopBreaking(pos);
    await player.bot.waitForAck(stop);
    this.tick = await this.now();
  }

  /**
   * A command typed by a stand-in (at permission 0). Returns the feedback lines it was sent and
   * whether the command was refused (an error such as an unprimed trigger, a missing objective or
   * an unknown command): a marker command the server does not know follows it, and every chat
   * line before the marker's error is the command's.
   */
  async playerCommand(
    player: Player,
    command: string,
  ): Promise<{ lines: string[]; refused: boolean }> {
    const marker = `msm_paper_sync ${++syncs}`;
    const from = player.bot.chat.length;
    player.bot.command(command);
    player.bot.command(marker);
    const end = Date.now() + 5000;
    for (;;) {
      const i = player.bot.chat.findIndex((line, k) => k >= from && line.includes(marker));
      if (i >= 0) {
        const lines = player.bot.chat.slice(from, i);
        player.bot.chat.splice(i, 1);
        this.tick = await this.now();
        return { lines, refused: lines.some(isCommandError) };
      }
      if (Date.now() > end) throw new Failed(`${player.name} got no answer to /${command}`);
      await this.ctx.sleep(20);
    }
  }

  /** The network id of the entity the selector finds, as `player`'s client knows it. */
  async entityFor(player: Player, selector: string): Promise<number | undefined> {
    const b = this.batch();
    const uuid = b.data(`entity ${selector} UUID`);
    await b.send();
    const ints = [...(uuid.value ?? '').matchAll(/-?\d+/g)].map((m) => Number(m[0]));
    if (ints.length !== 4) return undefined;
    const hex = ints.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
    const end = Date.now() + 3000;
    for (;;) {
      const id = player.bot.entityId(hex);
      if (id !== undefined || Date.now() > end) return id;
      await this.ctx.sleep(20);
    }
  }

  /**
   * Waits until each player's client has read everything the server sent it before now: a
   * marker command the server does not know is typed, and its error comes back after every
   * packet sent earlier on the same connection. (The GameTest's stand-ins read what they were
   * sent before each step; a real client reads it a moment later.)
   */
  async sync(...players: Player[]): Promise<void> {
    await Promise.all(
      players.map(async (player) => {
        if (player.bot.closed) return;
        const marker = `msm_paper_sync ${++syncs}`;
        player.bot.command(marker);
        const end = Date.now() + 5000;
        for (;;) {
          const i = player.bot.chat.findIndex((line) => line.includes(marker));
          if (i >= 0) {
            player.bot.chat.splice(i, 1);
            return;
          }
          if (Date.now() > end) throw new Failed(`${player.name}'s client did not answer`);
          await this.ctx.sleep(10);
        }
      }),
    );
  }

  /** Whether any player heard a line containing `part` (after {@link Round.sync}). */
  async anyHears(part: string): Promise<boolean> {
    await this.sync(...this.players);
    return this.players.some((p) => p.bot.chat.some((line) => line.includes(part)));
  }

  /** Whether the player heard `line` (after {@link Round.sync}). */
  async hears(player: Player, line: string): Promise<boolean> {
    await this.sync(player);
    return player.bot.chat.includes(line);
  }

  /** The player's chat lines after {@link Round.sync}. */
  async chatOf(player: Player): Promise<string[]> {
    await this.sync(player);
    return player.bot.chat;
  }

  /** Every player's chat lines after {@link Round.sync}. */
  async allChat(): Promise<string[]> {
    await this.sync(...this.players);
    return this.players.flatMap((p) => p.bot.chat);
  }

  // ------------------------------------------------------------ the world

  /**
   * Loads the games' chunks (`forceload`, 5 chunks each way round the origin) and waits until
   * every one of them is loaded, as the Java test's first two steps do.
   */
  async loadArena(): Promise<void> {
    const blocks = ARENA_CHUNKS * 16;
    await this.act(`forceload add ${-blocks} ${-blocks} ${blocks - 1} ${blocks - 1}`);
    await this.within(200, "the games' chunks loaded and ticking", async () => {
      const b = this.batch();
      const refs: Ref<boolean | undefined>[] = [];
      for (let x = -ARENA_CHUNKS; x < ARENA_CHUNKS; x++)
        for (let z = -ARENA_CHUNKS; z < ARENA_CHUNKS; z++)
          refs.push(b.test(`loaded ${x * 16 + 8} 0 ${z * 16 + 8}`));
      await b.send();
      return refs.every((r) => r.value === true);
    });
  }

  /** The border and the display slots as the server saves them (`save-all flush` first). */
  async saved(): Promise<{ border: Omit<WorldShape, 'rules' | 'slots'>; slots: string[] }> {
    const runDir = this.ctx.runDir;
    if (runDir === undefined) throw new Failed('no run folder to read the saved world from');
    const saved = await this.c.ask('save-all flush', SAVED);
    if (saved === undefined) throw new Failed('the server did not save the world');
    const border = borderOf(
      readNbtFile(await readFile(join(runDir, OVERWORLD_DATA, 'world_border.dat'))),
    );
    const slots = slotsOf(readNbtFile(await readFile(join(runDir, WORLD_DATA, 'scoreboard.dat'))));
    return { border, slots };
  }

  /** The world's shape (`WorldShape.of`): saved files for the border and slots, and the rules. */
  async worldShape(): Promise<WorldShape> {
    const { border, slots } = await this.saved();
    const b = this.batch();
    const rules = TURNED_RULES.map((r) => b.rule(r));
    await b.send();
    return { ...border, rules: rules.map((r) => r.value), slots };
  }

  /**
   * How many of `item` lie on the ground within `radius` of `x y z` (`itemsNear`): the stack
   * counts of every item entity whose box meets the cube, summed on the probe objective.
   */
  itemsNear(
    b: Batch,
    x: number,
    y: number,
    z: number,
    radius: number,
    item: string,
  ): Ref<number | undefined> {
    // A selector's box with dx runs from x to x + dx + 1: dx = 2r - 1 spans x - r to x + r.
    const d = 2 * radius - 1;
    const sel = `@e[type=minecraft:item,x=${x - radius},y=${y - radius},z=${z - radius},dx=${d},dy=${d},dz=${d},nbt={Item:{id:"${item}"}}]`;
    b.silent(`scoreboard players set #sum ${PROBE_OBJECTIVE} 0`);
    b.silent(
      `execute as ${sel} store result score @s ${PROBE_OBJECTIVE} run data get entity @s Item.count`,
    );
    b.silent(
      `execute as ${sel} run scoreboard players operation #sum ${PROBE_OBJECTIVE} += @s ${PROBE_OBJECTIVE}`,
    );
    const sum = b.score('#sum', PROBE_OBJECTIVE);
    b.silent(`scoreboard players reset ${sel} ${PROBE_OBJECTIVE}`);
    return sum;
  }

  /** Whether the container at `pos` waits to roll `table` when it is first opened (`rolls`). */
  rolls(b: Batch, pos: readonly number[], table: string): Ref<boolean | undefined> {
    return b.test(`data block ${pos.join(' ')} {LootTable:"${table}"}`);
  }

  hasLootTable(b: Batch, pos: readonly number[]): Ref<boolean | undefined> {
    return b.test(`data block ${pos.join(' ')} LootTable`);
  }

  /**
   * A right click on the block at `pos` (`useOn`); true when a chest's menu opened for the
   * player (`containerMenu instanceof ChestMenu`: the menu types of 1 to 6 rows).
   */
  async openChest(player: Player, pos: readonly number[]): Promise<boolean> {
    player.bot.screen = undefined;
    // The server drops a use while a teleport waits for the stand-in's confirmation.
    await this.sync(player);
    const sequence = player.bot.useOn(pos);
    await player.bot.waitForAck(sequence);
    const end = Date.now() + 1000;
    while (player.bot.screen === undefined && Date.now() < end) await this.ctx.sleep(10);
    const screen = player.bot.screen as { type: number } | undefined;
    return screen !== undefined && screen.type >= 0 && screen.type <= 5;
  }

  /** The stacks in the container at `pos`, read without rolling its loot (`stacksIn`). */
  stacksIn(b: Batch, pos: readonly number[]): Ref<number | undefined> {
    return b.stored(`data get block ${pos.join(' ')} Items`);
  }

  /** The world spawn (`getRespawnData().pos()`), read from a marker made where the console stands. */
  async worldSpawn(): Promise<number[]> {
    const b = this.batch();
    b.silent(`execute summon minecraft:marker run tag @s add ${PROBE_TAG}`);
    const pos = b.pos(`@e[type=minecraft:marker,tag=${PROBE_TAG},limit=1]`);
    b.silent(`kill @e[type=minecraft:marker,tag=${PROBE_TAG}]`);
    await b.send();
    return pos.value.map((v) => Math.floor(v));
  }

  /**
   * The test's milestones not reached when it stopped are failed rows; the test's own row
   * passes or fails with the message of the step it stopped on.
   */
  finish(error: unknown): boolean {
    const message =
      error === undefined
        ? ''
        : error instanceof Error
          ? `${this.step ? `at "${this.step}": ` : ''}${error.message}`
          : String(error);
    for (const milestone of this.milestones)
      if (!this.reached.has(milestone))
        this.row(milestone, false, `not reached: ${message || 'the test ended first'}`);
    this.row("the Java test's own checks", error === undefined, message);
    return error === undefined;
  }
}

let syncs = 0;

/** A tag the probes give the entities they make (arrows). */
export const PROBE_TAG = 'msm_paper_probe';

/** A chat line of a refused command: the server's error keys as the client is sent them. */
export function isCommandError(line: string): boolean {
  return /^(?:commands\.[\w.]*(?:failed|unprimed|unknown|invalid|error)[\w.]*|arguments\.|argument\.|command\.unknown|permissions\.requires|commands\.[\w.]*\.fail)/.test(
    line,
  );
}

/** The milestones every project's test reports first (brief B790, ADR 0134 F16). */
export const MILESTONES = [
  'the game loads',
  'a round starts with its players',
  'the win condition ends it',
  'the world is handed back',
] as const;

/**
 * An endless game's milestones (Prison, Skyblock, One block play from the first join until
 * `stop`): no round is won, so the win condition is a note row (`endless`), not a milestone.
 */
export const ENDLESS_MILESTONES = MILESTONES.filter((m) => m !== 'the win condition ends it');

/** The note row in place of an endless game's win condition. */
export function endless(round: Round, how: string): void {
  round.row('the win condition ends it', null, `an endless game, no round to win: ${how}`);
}

/**
 * Runs one Java test: `body` with a round made for it; a failure ends the test as a failed
 * assertion ends a GameTest. The stand-ins leave at the end.
 */
export async function runTest(
  ctx: CheckContext,
  rows: Row[],
  test: string,
  milestones: readonly string[],
  body: (round: Round) => Promise<void>,
): Promise<boolean> {
  const round = new Round(ctx, test, rows, milestones);
  let failure: unknown;
  try {
    round.tick = await round.now();
    await body(round);
  } catch (error) {
    failure = error ?? new Error('failed');
  }
  await round.leaveAll();
  return round.finish(failure);
}

/** `stepsHandingBack`: the shape read after the first joins, compared once every step ran. */
export async function handingBack(
  round: Round,
  game: Game,
  steps: (round: Round) => Promise<void>,
  joined: () => Promise<void>,
): Promise<void> {
  await joined();
  const before = await round.worldShape();
  await steps(round);
  round.step = 'the hand-back';
  const after = await round.worldShape();
  round.check(
    sameShape(after, before),
    `the world not handed back after the round: ${describeShape(after)}, not ${describeShape(before)}`,
  );
  round.mark('the world is handed back', describeShape(after));
  void game;
}

/**
 * The hand-back of an endless game (Prison, Skyblock, One block: they play from the first join
 * until `stop`, and their Java tests use `steps`, which checks none): the shape is read before
 * any stand-in joins, and once `steps` has stopped the game it must be that again.
 */
export async function handingBackFrom(
  round: Round,
  before: WorldShape,
  steps: () => Promise<void>,
): Promise<void> {
  await steps();
  round.step = 'the hand-back';
  const after = await round.worldShape();
  round.check(
    sameShape(after, before),
    `the world not handed back after \`stop\`: ${describeShape(after)}, not ${describeShape(before)}`,
  );
  round.mark('the world is handed back', `after \`stop\`: ${describeShape(after)}`);
}

/** Whether the game's data is loaded: its state holder answers (the round's first check). */
export async function gameLoads(round: Round, game: Game): Promise<void> {
  round.game = game;
  const state = await round.holder(game, 'state');
  round.check(
    state !== undefined,
    `the game ${game.namespace}:${game.path} is not loaded (no ${game.holder('state')})`,
  );
  round.mark('the game loads', `state ${state}`);
}

/** Makes the probe objective (once per server). */
export async function begin(ctx: CheckContext): Promise<void> {
  await ctx.commands.ask(`scoreboard objectives add ${PROBE_OBJECTIVE} dummy`, /objective/i);
}

// ---------------------------------------------------------------- the tick time reading

/** `tick query`'s answers: the mean and the percentiles of the last sample. */
export const TICK_MEAN = /^Average time per tick: ([\d.]+)ms/;
export const TICK_PERCENTILES =
  /^Percentiles: P50: ([\d.]+)ms P95: ([\d.]+)ms P99: ([\d.]+)ms\. Sample: (\d+)/;

/**
 * The reading that replaces a game's tick cost test (B790): sixteen stand-ins join and play a
 * round (`first` run once all have joined: a game's `start` or a main lobby's choice), the
 * countdown cut short; once the round has played for the 100 ticks `tick query` samples, the
 * server's own tick time is read and reported (not asserted). Crowding is off for the reading
 * (the cost tests' environment) and put back.
 */
export async function tickTime(
  ctx: CheckContext,
  rows: Row[],
  test: string,
  game: Game,
  prefix: string,
  first: string | undefined,
): Promise<void> {
  const round = new Round(ctx, test, rows);
  let failure: unknown;
  try {
    const cramming = await ctx.commands.ask('gamerule max_entity_cramming', GAMERULE);
    await round.act('gamerule max_entity_cramming 0');
    round.tick = await round.now();
    await round.join(
      Array.from({ length: 16 }, (_, i) => `${prefix}_${i}`),
      (i) => [-3.5 + 2 * (i % 4), 101, -3.5 + 2 * Math.floor(i / 4)],
    );
    round.tick = await round.now();
    await round.untilJoined(game, round.players, 200);
    if (first !== undefined) await round.act(first);
    await round.within(200, `${game.path} counting down`, async () => {
      const s = await round.state(game);
      if (s !== COUNTDOWN) return s === PLAYING;
      ctx.commands.run(round.setHolder(game, 'time', 1));
      return true;
    });
    await round.untilState(game, PLAYING, 60);
    await round.waitTicks(110);
    const from = ctx.lines().length;
    const b = round.batch();
    const pct = b.ask('tick query', TICK_PERCENTILES, (a) =>
      a === undefined ? undefined : TICK_PERCENTILES.exec(a),
    );
    const inRound = b.count(`entity @a[tag=${game.tag('in')}]`);
    await b.send();
    // The mean is the answer's third line, logged without the chat prefix.
    const meanLine = ctx
      .lines()
      .slice(from)
      .find((line) => TICK_MEAN.test(line.trim()));
    const mean = {
      value: meanLine === undefined ? undefined : TICK_MEAN.exec(meanLine.trim())?.[1],
    };
    round.check(
      mean.value !== undefined && pct.value !== undefined && pct.value !== null,
      'no answer to tick query',
    );
    const p = pct.value as RegExpExecArray;
    round.row(
      'the server tick time with 16 stand-ins',
      null,
      `mean ${mean.value} ms, P50 ${p[1]} ms, P95 ${p[2]} ms, P99 ${p[3]} ms over ${p[4]} ticks; 16 players (${Math.max(0, inRound.value)} in the round)`,
    );
    await round.act(
      `function ${game.fn('stop')}`,
      `gamerule max_entity_cramming ${ruleValue(cramming) ?? 24}`,
    );
  } catch (error) {
    failure = error;
  }
  await round.leaveAll();
  if (failure !== undefined) {
    round.row(
      'the server tick time with 16 stand-ins',
      null,
      `not read: ${failure instanceof Error ? failure.message : String(failure)}`,
    );
  }
}
