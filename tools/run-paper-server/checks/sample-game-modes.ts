/**
 * The seven checks of `SampleGameModesParityTest` (`fixtures/sample-game-modes`) on a Paper
 * server, ported from the B780 spike's `parity.mjs`: console commands and headless stand-in
 * players, with the expectations of the fixture README's "Vanilla data pack" column (no lucky
 * block); with the exported plugin, an eighth: a project command's `player` and `players`
 * arguments typed by the stand-in players.
 *
 * The rule book `arena_rules` is made of commands, so since Rules on Paper (ADR 0144 A2, B1102,
 * B1106) it plays from the data pack on every Paper server, with the plugin or without: walking
 * into the arena puts the player on red, the round's end gives every player a point, and each
 * break of the one block's second phase says "Underground at last!". No function sends the
 * bridge's signal any more, so the signal rows count none in both modes.
 *
 * The spike read the game's state through its own plugin's probes; here every probe is a vanilla
 * console command, with the plain data pack zip and with the exported plugin alike (`execute
 * if`, `data get`, `scoreboard players get`, `clear ... 0`, `bossbar get`, `team modify`
 * answering "Nothing changed"), and what only a player's client can see (a team's prefix, chat,
 * titles, the death screen) is read from the stand-in players' packets.
 *
 * With `bridge` (part 2: the pack inside the exported Paper plugin, `--plugin`) the runtime's
 * signal lines are counted from its log
 * (`[msm_paper] <mod> signal #<n> msm_signal_<ns> <word> (sender=<name> executor=<name|none>)`,
 * B783; none since the overlay), and check 8 runs the command `msm_paper_mark` that the exporter
 * golden test adds to the plugin (`packages/exporters/test/sample-game-modes.golden.test.ts`,
 * `PAPER_CHECK_COMMAND`).
 */
import type { Bot } from '../bot/client.ts';
import type { Commands } from '../server.ts';

export const NS = 'msm_sample_game_modes';
/** The World Type the server is made with (`level-type`). */
export const LEVEL_TYPE = `${NS}:sky_survival`;
/** The game's chunks, force-loaded before any console check (26.x has no spawn chunks). */
export const FORCELOAD = 'forceload add -16 -16 15 15';
/** The check command of the Paper plugin (check 8), its tag and its storage. */
export const MARK_COMMAND = 'msm_paper_mark';
export const MARK_TAG = 'msm_paper_marked';
export const MARK_STORAGE = `${NS}:paper_check`;

/** One result: `pass` is `null` for a note. */
export interface Row {
  test: string;
  name: string;
  pass: boolean | null;
  detail: string;
  /** The suite whose server made it, when a run has several. */
  suite?: string;
}

export interface CheckContext {
  commands: Commands;
  /** Every server log line so far. */
  lines(): readonly string[];
  /** A stand-in player in play (its first teleport confirmed). */
  join(name: string): Promise<Bot>;
  sleep(ms: number): Promise<void>;
  /**
   * Whether the pack is inside the exported Paper plugin (the bridge's signals reach the runtime
   * and check 8 runs), or a plain data pack zip with the bridge absent.
   */
  bridge: boolean;
  /** The server's run folder (B790: the saved world is read from it). */
  runDir?: string;
  report(row: Row): void;
}

// ---------------------------------------------------------------- the answers of vanilla commands

export const TEST = /^Test (passed|failed)/;
export const SCORE = /^(?:\S+ has (-?\d+) \[|Can't get value of |Unknown scoreboard objective)/;
export const CLEAR = /^(?:Found (\d+) matching item\(s\) on player|No items were found on player)/;
export const DATA =
  /has the following (?:entity data|block data|contents): (.*)$|^Found no elements matching|^The target block is not a block entity|^No entity was found|^Unable to /;
export const DIFFICULTY = /^The difficulty is (\w+)/;
export const LOCATE = /^(?:The nearest \S+ is at|Could not find)/;
export const BOSSBAR =
  /^Custom bossbar \[.*\] (?:has a maximum of (\d+)|has a value of (\d+)|is currently (shown|visible|hidden))|^No bossbar exists/;
export const CHANGED = /^(?:Nothing changed|Updated|Set |Unknown )/;
export const LISTED = /^There (?:are|is) (?:\d+|no) (?:objective|team)/;
export const FUNCTION = /function/i;
export const GIVE = /^(?:Gave|Unknown item|No player was found)/;

/** `true` for `Test passed`, `false` for `Test failed`, `undefined` for no answer. */
export function passed(answer: string | undefined): boolean | undefined {
  const m = answer === undefined ? null : TEST.exec(answer);
  return m === null ? undefined : m[1] === 'passed';
}

/** A score from `scoreboard players get`: the number, `unset`, or `?` for no answer. */
export function scoreOf(answer: string | undefined): string {
  if (answer === undefined) return '?';
  const m = SCORE.exec(answer);
  if (m === null) return '?';
  return m[1] ?? 'unset';
}

/** The count of `clear <player> <item> 0`: found items, 0 for none, -1 for no answer. */
export function clearCount(answer: string | undefined): number {
  if (answer === undefined) return -1;
  const m = CLEAR.exec(answer);
  if (m === null) return -1;
  return m[1] === undefined ? 0 : Number(m[1]);
}

/** The value part of a `data get` answer, or `undefined`. */
export function dataOf(answer: string | undefined): string | undefined {
  if (answer === undefined) return undefined;
  return DATA.exec(answer)?.[1];
}

/** A number of a `data get` answer: `20.0f` or `[5.0d, 67.0d, 3.0d]`. */
export function numbersOf(value: string | undefined): number[] {
  if (value === undefined) return [];
  return [...value.matchAll(/-?\d+(?:\.\d+)?(?:[eE]-?\d+)?/g)].map((m) => Number(m[0]));
}

/** What a stand-in player's state reads as through the console. */
export interface PlayerState {
  joined: boolean;
  bread: number;
  slowFalling: boolean;
  survival: boolean;
  health: number;
  noTeam: boolean;
  points: string;
  raw: string;
}

/** Vanilla console probes of the game's state. */
export class Probes {
  readonly commands: Commands;

  constructor(commands: Commands) {
    this.commands = commands;
  }

  async test(condition: string): Promise<boolean | undefined> {
    return passed(await this.commands.ask(`execute if ${condition}`, TEST));
  }

  isBlock(x: number, y: number, z: number, block: string): Promise<boolean | undefined> {
    return this.test(`block ${x} ${y} ${z} ${block}`);
  }

  /** Which of `candidates` the block is (all asked at once), or `other`. */
  async blockOf(x: number, y: number, z: number, candidates: readonly string[]): Promise<string> {
    const answers = await this.commands.askAll(
      candidates.map((block) => `execute if block ${x} ${y} ${z} ${block}`),
      TEST,
    );
    const index = answers.findIndex((answer) => passed(answer) === true);
    return index < 0 ? 'other' : (candidates[index] as string);
  }

  async score(holder: string, objective: string): Promise<string> {
    return scoreOf(await this.commands.ask(`scoreboard players get ${holder} ${objective}`, SCORE));
  }

  /** How many loaded entities carry `tag` (-1 for no answer). */
  async tagged(tag: string): Promise<number> {
    const answer = await this.commands.ask(`execute if entity @e[tag=${tag}]`, TEST);
    if (answer === undefined) return -1;
    const m = /count: (\d+)/.exec(answer);
    return passed(answer) === true ? Number(m?.[1] ?? 1) : 0;
  }

  async hasTag(player: string, tag: string): Promise<boolean> {
    return (await this.test(`entity @a[name=${player},tag=${tag}]`)) === true;
  }

  async player(name: string): Promise<PlayerState> {
    const sel = (filter: string) => `execute if entity @a[name=${name},${filter}]`;
    const answers = await this.commands.askEach([
      [sel(`advancements={${NS}:msm_games/first_join=true}`), TEST],
      [`clear ${name} minecraft:bread 0`, CLEAR],
      [sel('nbt={active_effects:[{id:"minecraft:slow_falling"}]}'), TEST],
      [sel('gamemode=survival'), TEST],
      [`data get entity ${name} Health`, DATA],
      [sel('team='), TEST],
      [`scoreboard players get ${name} ${NS}.arena.points`, SCORE],
    ]);
    const state: PlayerState = {
      joined: passed(answers[0]) === true,
      bread: clearCount(answers[1]),
      slowFalling: passed(answers[2]) === true,
      survival: passed(answers[3]) === true,
      health: numbersOf(dataOf(answers[4]))[0] ?? -1,
      noTeam: passed(answers[5]) === true,
      points: scoreOf(answers[6]),
      raw: '',
    };
    state.raw = `joined ${state.joined} bread ${state.bread} slowFalling ${state.slowFalling} survival ${state.survival} health ${state.health} noTeam ${state.noTeam} points ${state.points}`;
    return state;
  }

  /** The world spawn: where the console's commands run, read from a marker summoned there. */
  async worldSpawn(): Promise<number[]> {
    const tag = 'msm_paper_spawn_probe';
    const [, pos] = await this.commands.askEach([
      [`execute summon minecraft:marker run tag @s add ${tag}`, /tag/i],
      [`data get entity @e[type=minecraft:marker,tag=${tag},limit=1] Pos`, DATA],
    ]);
    await this.commands.ask(`kill @e[type=minecraft:marker,tag=${tag}]`, /Killed|No entity/);
    return numbersOf(dataOf(pos));
  }

  /** `visible`, `value` and `max` of a boss bar. */
  async bossbar(id: string): Promise<{ visible: boolean | undefined; value: number; max: number }> {
    const [visible, value, max] = await this.commands.askAll(
      [`bossbar get ${id} visible`, `bossbar get ${id} value`, `bossbar get ${id} max`],
      BOSSBAR,
    );
    const v = visible === undefined ? null : BOSSBAR.exec(visible);
    return {
      visible: v?.[3] === undefined ? undefined : v[3] !== 'hidden',
      value: Number(value === undefined ? Number.NaN : (BOSSBAR.exec(value)?.[2] ?? Number.NaN)),
      max: Number(max === undefined ? Number.NaN : (BOSSBAR.exec(max)?.[1] ?? Number.NaN)),
    };
  }
}

/** Polls `fn` until it is true or `ms` pass. */
async function until(
  ctx: CheckContext,
  fn: () => Promise<boolean>,
  ms = 10_000,
  step = 100,
): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await ctx.sleep(step);
  }
  return false;
}

/** The bridge's signal lines naming `word` in the whole log so far, with their executors. */
export function signals(
  lines: readonly string[],
  word: string,
): { n: number; executors: string[] } {
  const found = lines.filter((l) => l.includes(`msm_signal_${NS} ${word}`));
  return {
    n: found.length,
    executors: [...new Set(found.map((l) => /executor=([^\s)]+)/.exec(l)?.[1] ?? '?'))],
  };
}

const PLAINS = ['grass_block', 'dirt', 'oak_log', 'oak_leaves', 'melon', 'chest'].map(
  (b) => `minecraft:${b}`,
);
const UNDER = [
  'stone',
  'coal_ore',
  'iron_ore',
  'copper_ore',
  'gold_ore',
  'redstone_ore',
  'lapis_ore',
  'chest',
].map((b) => `minecraft:${b}`);
const ONE_BLOCK_CANDIDATES = ['minecraft:air', ...new Set([...PLAINS, ...UNDER])];

/** Runs the seven checks; every row is also given to `ctx.report` as it is made. */
export async function sampleGameModes(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  const check = (test: string, name: string, pass: boolean, detail: unknown = ''): void => {
    const row = { test, name, pass, detail: String(detail).slice(0, 300) };
    rows.push(row);
    ctx.report(row);
  };
  const note = (test: string, name: string, detail: unknown): void => {
    const row = { test, name, pass: null, detail: String(detail).slice(0, 300) };
    rows.push(row);
    ctx.report(row);
  };
  const c = ctx.commands;
  const probe = new Probes(c);
  const bots: Bot[] = [];
  const join = async (name: string): Promise<Bot> => {
    const bot = await ctx.join(name);
    bots.push(bot);
    return bot;
  };
  const forceload = () => c.ask(FORCELOAD, /chunk/i);
  const timerObjective = `${NS}.msm_timers`;
  const oneBlockObjective = `${NS}.msm_one_block`;
  const roundBar = `${NS}:msm_games/timer/arena/round`;

  try {
    // ------------------------------------------------------------ 1 the game is set up when the world loads
    {
      const T = '1 the_game_is_set_up_when_the_world_loads';
      const red = `${NS}.arena.red`;
      const blue = `${NS}.arena.blue`;
      const points = `${NS}.arena.points`;
      const [
        storage,
        difficulty,
        biome,
        objectives,
        redColour,
        redFire,
        blueColour,
        blueFire,
        sidebar,
      ] = await c.askEach([
        [`data get storage ${NS}:msm_games`, DATA],
        ['difficulty', DIFFICULTY],
        [`locate biome ${NS}:msm_games/sky`, LOCATE],
        ['scoreboard objectives list', LISTED],
        [`team modify ${red} color red`, CHANGED],
        [`team modify ${red} friendlyFire false`, CHANGED],
        [`team modify ${blue} color blue`, CHANGED],
        [`team modify ${blue} friendlyFire false`, CHANGED],
        [`scoreboard objectives setdisplay sidebar ${points}`, CHANGED],
      ]);
      check(
        T,
        'world start ran (storage world_setup:1b)',
        /world_setup: 1b/.test(storage ?? ''),
        storage,
      );
      check(T, 'difficulty normal', /^The difficulty is Normal/.test(difficulty ?? ''), difficulty);
      check(
        T,
        'sky biome (the World Type was used)',
        (biome ?? '').startsWith(`The nearest ${NS}:msm_games/sky is at`),
        biome,
      );
      const nothing = (a: string | undefined) => (a ?? '').startsWith('Nothing changed');
      check(
        T,
        'red team: red, no friendly fire',
        nothing(redColour) && nothing(redFire),
        `${redColour} | ${redFire}`,
      );
      check(
        T,
        'blue team: blue, no friendly fire',
        nothing(blueColour) && nothing(blueFire),
        `${blueColour} | ${blueFire}`,
      );
      check(
        T,
        'Defeats on the sidebar',
        nothing(sidebar) && /\[Defeats\]/.test(objectives ?? ''),
        `${sidebar} | ${objectives}`,
      );
      const bar = await probe.bossbar(roundBar);
      check(T, 'round boss bar max 300', bar.max === 300, JSON.stringify(bar));
    }

    // ------------------------------------------------------------ 2 the island is placed once and the kit given once
    {
      const T = '2 the_island_is_placed_once_and_the_kit_given_once';
      await forceload();
      const first = await join('msmskyfirst');
      note(T, 'first player joined', `${first.joinMs} ms at ${first.pos.join(',')}`);
      const joined = await until(ctx, async () => (await probe.player('msmskyfirst')).joined);
      check(T, 'first join advancement done', joined);
      check(
        T,
        'goals tab root granted on the first tick',
        (await probe.test(
          `entity @a[name=msmskyfirst,advancements={${NS}:sky_survival/goals/root=true}]`,
        )) === true,
      );
      for (const [team, colour, prefix] of [
        ['red', 'red', '[Red] '],
        ['blue', 'blue', '[Blue] '],
      ] as const) {
        const seen = first.teams.get(`${NS}.arena.${team}`);
        check(
          T,
          `${team} team as a player sees it: ${colour}, prefix '${prefix}', no friendly fire`,
          seen !== undefined &&
            seen.colour === colour &&
            seen.prefix === prefix &&
            !seen.friendlyFire,
          JSON.stringify(seen),
        );
      }
      await forceload();
      await ctx.sleep(300);
      const storage = await c.ask(`data get storage ${NS}:msm_games`, DATA);
      check(T, 'start flag set', /start: 1b/.test(storage ?? ''), storage);
      check(
        T,
        'island grass at 2 66 2',
        (await probe.isBlock(2, 66, 2, 'minecraft:grass_block')) === true,
      );
      check(T, 'island dirt at 2 65 2', (await probe.isBlock(2, 65, 2, 'minecraft:dirt')) === true);
      const chest = (await probe.isBlock(7, 67, 3, 'minecraft:chest')) === true;
      const loot = dataOf(await c.ask('data get block 7 67 3 LootTable', DATA));
      check(
        T,
        'chest naming its loot table',
        chest && loot === `"${NS}:sky_survival/start_chest"`,
        `chest ${chest} loot ${loot}`,
      );
      const spawn = await probe.worldSpawn();
      check(T, 'world spawn 5 67 3', spawn.join(' ') === '5 67 3', spawn.join(' '));
      let p = await probe.player('msmskyfirst');
      check(
        T,
        'first kit: 3 bread, slow falling, survival',
        p.bread === 3 && p.slowFalling && p.survival,
        p.raw,
      );
      check(
        T,
        'welcome said to the first player',
        first.chat.some((l) => l.includes('Welcome to Sky Survival')),
        first.chat.join(' | '),
      );
      await ctx.sleep(1000);
      p = await probe.player('msmskyfirst');
      check(T, 'still 3 bread 20 ticks later', p.bread === 3, p.raw);
      await c.ask('setblock 2 66 2 minecraft:air', /block/i);
      const second = await join('msmskysecond');
      const j2 = await until(ctx, async () => (await probe.player('msmskysecond')).joined);
      const p2 = await probe.player('msmskysecond');
      check(T, 'second player joined and got the kit', j2 && p2.bread === 3, p2.raw);
      await forceload();
      await ctx.sleep(200);
      check(
        T,
        'island not placed again',
        (await probe.isBlock(2, 66, 2, 'minecraft:air')) === true,
      );
      await c.askEach([
        ['tp msmskysecond 5.5 67 3.5', /Teleported/],
        ['summon minecraft:pig 3.5 67 3.5 {NoAI:1b,Tags:["msm_b559_pig"]}', /Summoned|Unable/],
      ]);
      const islandTag = `${NS}.area.sky_survival.home_island`;
      check(
        T,
        'home island area tags the player on it',
        await until(ctx, () => probe.hasTag('msmskysecond', islandTag)),
      );
      check(T, 'pig to clear', (await probe.tagged('msm_b559_pig')) === 1);
      await c.ask(`function ${NS}:msm_games/area/sky_survival/home_island/reset`, FUNCTION);
      await ctx.sleep(300);
      check(
        T,
        'reset placed the island',
        (await probe.isBlock(2, 66, 2, 'minecraft:grass_block')) === true,
      );
      check(T, 'reset removed the pig', (await probe.tagged('msm_b559_pig')) === 0);
      const p3 = await probe.player('msmskysecond');
      check(T, 'reset left the player', p3.health > 0 && !second.closed, p3.raw);
      first.close();
      second.close();
      await ctx.sleep(300);
    }

    // ------------------------------------------------------------ 3 the one block refills through its phases
    {
      const T = '3 the_one_block_refills_through_its_phases';
      await forceload();
      const bot = await join('msmoneblock');
      await until(ctx, async () => (await probe.player('msmoneblock')).joined);
      await c.askEach([
        ['gamemode creative msmoneblock', /game mode|gamemode/i],
        ['tp msmoneblock 12.5 67 6.5', /Teleported/],
      ]);
      await ctx.sleep(300);
      const phase = `#one_block.magic_block.phase`;
      check(T, 'phase 0 at the start', (await probe.score(phase, oneBlockObjective)) === '0');
      bot.takeChat();
      const breakWord = `break2+${NS}+one_block+magic_block`;
      const sig0 = signals(ctx.lines(), breakWord).n;
      const seen: string[] = [];
      let bad = '';
      for (let i = 0; i < 20; i++) {
        await forceload();
        let now = 'minecraft:air';
        await until(
          ctx,
          async () => {
            now = await probe.blockOf(12, 66, 4, ONE_BLOCK_CANDIDATES);
            return now !== 'minecraft:air';
          },
          2000,
          50,
        );
        seen.push(now.replace('minecraft:', ''));
        if (!(i < 10 ? PLAINS : UNDER).includes(now)) bad += `break ${i + 1}: ${now}; `;
        await c.ask(
          'kill @e[type=!minecraft:player,x=12,y=66,z=4,distance=..4]',
          /Killed|No entity/,
        );
        bot.breakBlock(12, 66, 4, i + 1);
        // Read the next block only once the server has handled this break, or a stale read
        // would break the same refill twice.
        if (!(await bot.waitForAck(i + 1))) bad += `break ${i + 1} not acknowledged; `;
      }
      await ctx.sleep(300);
      const lines = bot.takeChat();
      check(
        T,
        '20 breaks each refilled from its phase',
        bad === '',
        `${bad} seen ${seen.join(',')}`,
      );
      check(T, 'phase 2 after 20 breaks', (await probe.score(phase, oneBlockObjective)) === '2');
      check(
        T,
        'breaks 0 in the new phase',
        (await probe.score('#one_block.magic_block.breaks', oneBlockObjective)) === '0',
      );
      check(
        T,
        '"Underground" said once',
        lines.filter((l) => l === 'Underground').length === 1,
        lines.join(' | '),
      );
      check(T, '"Deep dark" said once', lines.filter((l) => l === 'Deep dark').length === 1);
      check(
        T,
        '"Underground at last!" on each of the 10 breaks of phase 2 (the rule book, from the data pack)',
        lines.filter((l) => l === 'Underground at last!').length === 10,
        lines.join(' | '),
      );
      const sig = signals(ctx.lines(), breakWord);
      check(
        T,
        'no bridge signal for the breaks (the rule plays as a function)',
        sig.n - sig0 === 0,
        `${sig.n - sig0}; executors ${sig.executors.join(',')}`,
      );
      await c.ask('kill @e[type=!minecraft:player,x=12,y=66,z=4,distance=..3]', /Killed|No entity/);
      bot.close();
      await ctx.sleep(300);
    }

    // ------------------------------------------------------------ 4 the round timer ends and runs its end
    {
      const T = '4 the_round_timer_ends_and_runs_its_end';
      await forceload();
      const bot = await join('msmlistener');
      await until(ctx, async () => (await probe.player('msmlistener')).joined);
      await c.askEach([
        ['gamemode spectator msmlistener', /game mode|gamemode/i],
        ['tp msmlistener 0.5 120 30.5', /Teleported/],
      ]);
      await forceload();
      await ctx.sleep(200);
      await c.askEach([
        [`function ${NS}:msm_games/area/arena/arena/reset`, FUNCTION],
        ['setblock 3 101 3 minecraft:gold_block', /block/i],
      ]);
      await ctx.sleep(300);
      const before = (await probe.player('msmlistener')).points;
      bot.titles = [];
      const endWord = `end+${NS}+arena+round`;
      const end0 = signals(ctx.lines(), endWord).n;
      // The start and the first reads in one batch: the holder counts down once a second.
      const [, holder, running] = await c.askEach([
        [`function ${NS}:msm_games/timer/arena/round/start`, FUNCTION],
        [`scoreboard players get #arena.round ${timerObjective}`, SCORE],
        [`scoreboard players get #arena.round.on ${timerObjective}`, SCORE],
      ]);
      const start = await probe.bossbar(roundBar);
      check(
        T,
        'boss bar visible at the start, full',
        start.visible === true && start.value === start.max,
        JSON.stringify(start),
      );
      check(T, 'holder 300 at the start', scoreOf(holder) === '300', holder);
      check(T, 'running', scoreOf(running) === '1', running);
      await c.ask(`scoreboard players set #arena.round ${timerObjective} 2`, /Set /);
      const ended = await until(
        ctx,
        async () => (await probe.score('#arena.round.on', timerObjective)) === '0',
        8000,
        200,
      );
      await ctx.sleep(200);
      check(T, 'the timer ended', ended);
      check(T, 'holder 0 at the end', (await probe.score('#arena.round', timerObjective)) === '0');
      const after = await probe.bossbar(roundBar);
      check(T, 'boss bar hidden after the end', after.visible === false, JSON.stringify(after));
      check(
        T,
        'title "Round over" reached the player',
        bot.titles.includes('Round over'),
        bot.titles.join(' | '),
      );
      await forceload();
      await ctx.sleep(200);
      check(
        T,
        'round_end rebuilt the arena',
        (await probe.isBlock(3, 101, 3, 'minecraft:air')) === true,
      );
      const afterPoints = (await probe.player('msmlistener')).points;
      check(
        T,
        'one point from the round end (the rule book, from the data pack)',
        Number(afterPoints) === (before === 'unset' ? 0 : Number(before)) + 1,
        `${before} -> ${afterPoints}`,
      );
      const end1 = signals(ctx.lines(), endWord);
      check(
        T,
        'no bridge signal for the round end (the rule plays as a function)',
        end1.n - end0 === 0,
        `${end1.n - end0}; executors ${end1.executors.join(',')}`,
      );
      bot.close();
      await ctx.sleep(300);
    }

    // ------------------------------------------------------------ 5 the arena is entered and reset
    {
      const T = '5 the_arena_is_entered_and_reset';
      await forceload();
      const bot = await join('msmarena');
      await until(ctx, async () => (await probe.player('msmarena')).joined);
      await c.askEach([
        ['gamemode creative msmarena', /game mode|gamemode/i],
        ['tp msmarena 5.5 67 3.5', /Teleported/],
      ]);
      await forceload();
      await ctx.sleep(200);
      await c.ask(`function ${NS}:msm_games/area/arena/arena/reset`, FUNCTION);
      await ctx.sleep(300);
      check(
        T,
        'arena floor',
        (await probe.isBlock(-12, 100, -12, 'minecraft:stone_bricks')) === true,
      );
      check(
        T,
        'arena wall',
        (await probe.isBlock(-12, 101, -12, 'minecraft:mossy_stone_bricks')) === true,
      );
      check(
        T,
        'corner lantern',
        (await probe.isBlock(-12, 104, -12, 'minecraft:lantern')) === true,
      );
      const tag = `${NS}.area.arena.arena`;
      check(T, 'not tagged before walking in', !(await probe.hasTag('msmarena', tag)));
      const enterWord = `enter+${NS}+arena+arena`;
      const enter0 = signals(ctx.lines(), enterWord).n;
      await c.ask('tp msmarena 0.5 101 0.5', /Teleported/);
      check(T, 'tagged on entering', await until(ctx, () => probe.hasTag('msmarena', tag)));
      await ctx.sleep(150);
      check(
        T,
        'on red by the rule book (from the data pack)',
        await until(ctx, () =>
          probe.test(`entity @a[name=msmarena,team=${NS}.arena.red]`).then((v) => v === true),
        ),
        (await probe.player('msmarena')).raw,
      );
      const enter1 = signals(ctx.lines(), enterWord);
      check(
        T,
        'no bridge signal for the entry (the rule plays as a function)',
        enter1.n - enter0 === 0,
        `${enter1.n - enter0}; executors ${enter1.executors.join(',')}`,
      );
      await c.ask('tp msmarena 0.5 120 40.5', /Teleported/);
      check(
        T,
        'untagged on leaving',
        await until(ctx, async () => !(await probe.hasTag('msmarena', tag))),
      );
      await forceload();
      await c.askEach([
        ['setblock 2 101 2 minecraft:dirt', /block/i],
        [
          'summon minecraft:pig 4.5 101 4.5 {NoAI:1b,Tags:["msm_b559_arena_pig"]}',
          /Summoned|Unable/,
        ],
        ['tp msmarena -3.5 101 -3.5', /Teleported/],
      ]);
      await ctx.sleep(300);
      check(T, 'pig to clear', (await probe.tagged('msm_b559_arena_pig')) === 1);
      await c.ask(`function ${NS}:msm_games/area/arena/arena/reset`, FUNCTION);
      await ctx.sleep(300);
      check(
        T,
        'reset removed the dirt',
        (await probe.isBlock(2, 101, 2, 'minecraft:air')) === true,
      );
      check(T, 'reset removed the pig', (await probe.tagged('msm_b559_arena_pig')) === 0);
      const p = await probe.player('msmarena');
      check(T, 'reset left the player', !bot.closed && p.health > 0, p.raw);
      bot.close();
      await ctx.sleep(300);
    }

    // ------------------------------------------------------------ 6 a kill scores on the sidebar
    {
      const T = '6 a_kill_scores_on_the_sidebar';
      const winner = await join('msmwinner');
      const loser = await join('msmloser');
      await until(
        ctx,
        async () =>
          (await probe.player('msmwinner')).joined && (await probe.player('msmloser')).joined,
      );
      await c.askEach([
        ['tp msmwinner 40.5 100 40.5', /Teleported/],
        ['tp msmloser 41.5 100 40.5', /Teleported/],
      ]);
      await ctx.sleep(3600); // the loser's invulnerability after joining
      // Paper puts a joining player on the highest block at the spawn, the arena's floor, so
      // the rule book has put both on red (no friendly fire); the GameTest makes them outside it.
      await c.ask('team leave @a', /team/i);
      const before = (await probe.player('msmwinner')).points;
      await c.ask('damage msmloser 1000 minecraft:player_attack by msmwinner', /damage/i);
      await ctx.sleep(400);
      const after = (await probe.player('msmwinner')).points;
      const b = before === 'unset' ? 0 : Number(before);
      check(
        T,
        'the winner scores one point on Defeats',
        Number(after) === b + 1,
        `${before} -> ${after}`,
      );
      note(
        T,
        'the loser saw the death screen packet',
        `${loser.deathScreens} (player_combat_kill)`,
      );
      const side = await c.ask(
        `scoreboard objectives setdisplay sidebar ${NS}.arena.points`,
        CHANGED,
      );
      check(T, 'sidebar still Defeats', (side ?? '').startsWith('Nothing changed'), side);
      loser.respawn();
      await ctx.sleep(300);
      winner.close();
      loser.close();
      await ctx.sleep(300);
    }

    // ------------------------------------------------------------ 7 the lucky block (vanilla pack column)
    {
      const T = '7 the_lucky_block_rule_fires_in_the_jar_only';
      const give = await c.ask(`give @a ${NS}:lucky_block`, GIVE);
      check(T, 'the lucky block item is not registered', /^Unknown item/.test(give ?? ''), give);
      // The rules play as functions (the overlay), so the pack carries no signal function, with
      // the plugin or without.
      const fn = await c.ask(`function ${NS}:msm_rules/signal/timer/arena/round/ended`, FUNCTION);
      check(
        T,
        "the bridge's signal functions are not in the pack (the rules play as functions)",
        /^Unknown function/.test(fn ?? ''),
        fn,
      );
    }

    // ------------------------------------------------------------ 8 a project command's player arguments (Paper plugin)
    if (ctx.bridge) {
      const T = '8 player_and_players_arguments_of_a_project_command';
      const one = await join('msmcmdone');
      const two = await join('msmcmdtwo');
      await until(
        ctx,
        async () =>
          (await probe.player('msmcmdone')).joined && (await probe.player('msmcmdtwo')).joined,
      );
      const marked = async (): Promise<string[]> => {
        const [a, b] = await c.askAll(
          [
            `execute if entity @a[name=msmcmdone,tag=${MARK_TAG}]`,
            `execute if entity @a[name=msmcmdtwo,tag=${MARK_TAG}]`,
          ],
          TEST,
        );
        return [
          ...(passed(a) === true ? ['msmcmdone'] : []),
          ...(passed(b) === true ? ['msmcmdtwo'] : []),
        ];
      };
      const stored = async (): Promise<{ who: string; crowd: string }> => {
        const [who, crowd] = await c.askAll(
          [`data get storage ${MARK_STORAGE} who`, `data get storage ${MARK_STORAGE} crowd`],
          DATA,
        );
        return { who: storedText(who), crowd: storedText(crowd) };
      };
      // A player who is not an operator, with plain names (a selector needs level 2 in vanilla).
      one.takeChat();
      one.command(`${MARK_COMMAND} msmcmdtwo msmcmdone`);
      const first = await until(ctx, async () => (await marked()).includes('msmcmdtwo'), 5000);
      const firstMarked = await marked();
      const firstStored = await stored();
      check(
        T,
        `/${MARK_COMMAND} by a player: the player argument reaches the function as a name`,
        first && firstMarked.join(',') === 'msmcmdtwo' && firstStored.who === 'msmcmdtwo',
        `marked ${firstMarked.join(',')} ${JSON.stringify(firstStored)} chat ${one.takeChat().join(' | ')}`,
      );
      check(
        T,
        'the players argument with one name',
        firstStored.crowd === 'msmcmdone',
        JSON.stringify(firstStored),
      );
      // An operator, through the namespaced label, with a selector for the players argument.
      await c.ask('op msmcmdtwo', /operator|Nothing changed/);
      await ctx.sleep(300);
      two.takeChat();
      two.command(`${NS}:${MARK_COMMAND} msmcmdone @a`);
      const second = await until(ctx, async () => (await marked()).includes('msmcmdone'), 5000);
      const secondStored = await stored();
      check(
        T,
        `/${NS}:${MARK_COMMAND} by an operator: the player argument`,
        second && secondStored.who === 'msmcmdone',
        `${JSON.stringify(secondStored)} chat ${two.takeChat().join(' | ')}`,
      );
      check(
        T,
        'the players argument from @a: both names, separated by a space',
        secondStored.crowd.split(' ').sort().join(' ') === 'msmcmdone msmcmdtwo',
        JSON.stringify(secondStored),
      );
      await c.ask('deop msmcmdtwo', /operator|Nothing changed/);
      one.close();
      two.close();
      await ctx.sleep(300);
    }
  } finally {
    for (const bot of bots) bot.close();
  }
  return rows;
}

/** The string of a `data get storage <id> <path>` answer (`"a b"` gives `a b`). */
export function storedText(answer: string | undefined): string {
  const value = dataOf(answer);
  if (value === undefined) return `? ${answer ?? 'no answer'}`;
  const m = /^"(.*)"$|^'(.*)'$/.exec(value);
  return m === null ? value : (m[1] ?? m[2] ?? '');
}
