/**
 * The function route (ADR 0144 D2, A2, A4): a rule on a games trigger, made only of the function
 * table's steps, conditions and values, written as data pack functions for the hosts without
 * MSM's Fabric mod (a Paper server, a vanilla data pack, a Map). `ruleRoutes` chooses the route;
 * this module only writes it. Pure.
 *
 * - One function a rule, `<book ns>:msm_rules/run/<book path>/<hook>/<rule key>`, with further
 *   functions `<that id>.<n>` for a part that needs its own (an "if" with an "else", a loop over
 *   several lines, "Pick one at random").
 * - Command words come only from `TargetFacts.commands.forms`; this module fills in selectors,
 *   numbers, text components and inline predicates (keyed by `type`; a time check names its
 *   clock).
 * - A games function runs a hook as the player (an area) or as the server (the others), at the
 *   world's spawn. A rule on a player's trigger that uses a place runs `at @s` first. The four
 *   player triggers of `players.ts` (A9) are run by the overlay's tick function, as the player
 *   and at them already.
 * - A condition list is checked once, before its steps: a line each that leaves the function
 *   (`return`) when the list fails, so a step cannot change what its own "if" asked.
 * - Scores of its own (a random pick, a count, a sum) are kept on `<book ns>.msm_rules`, made by
 *   the book's load function only when a rule uses it.
 *
 * Differences from the script route, by design of the commands: seconds of an effect are whole;
 * a block removed without drops shows no break; a boss bar's players are set, not added to.
 */
import type { CommandFormName, Json, JsonObject, TargetFacts } from '@msm/plugin-api';
import { asArray, asObject, bool, conditionList, num, stepList, str } from '../book';
import {
  MAX_DROP_COUNT,
  MAX_PICK_CHOICES,
  MAX_PICK_WEIGHT,
  MAX_RADIUS,
  MAX_REPEAT,
  MAX_WEATHER_SECONDS,
  MAX_WORLD_BORDER,
  MAX_WORLD_BORDER_SECONDS,
} from '../catalogue';
import {
  areaFunction,
  areaTag,
  commandForm,
  fillForm,
  gameFunction,
  gameName,
  gameTag,
  heartsObjective,
  kitGiveFunction,
  MOST_HEALTH_ATTRIBUTE,
  piecesText,
  timerFunction,
  timerHolder,
  timersObjective,
} from './games';
import type { GamesContext } from './script';

type Values = Readonly<Record<string, string | number | boolean | undefined>>;

/** Wraps a command in a check: run when it holds (`yes`) or when it does not. */
type Test = (command: string, yes: boolean) => string;

interface Conditions {
  /** Lines that work out a score a test reads. */
  readonly before: string[];
  readonly tests: Test[];
  /** Whether one of several is enough. */
  readonly any: boolean;
}

/** Lines of a function, and whether none of them leaves it (so they can sit in another's). */
interface Lines {
  readonly lines: string[];
  readonly plain: boolean;
}

/** A one block's phase check: its holder, objective and value (the phase, from 0). */
export interface PhaseCheck {
  readonly holder: string;
  readonly objective: string;
  readonly value: number;
}

/** The most checks written in front of one step on its line; more are a line each. */
const ONE_LINE_CHECKS = 3;

/** A number as command text: at most two decimals, never an exponent. */
const text = (value: number): string => String(Math.round(value * 100) / 100);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** A value as SNBT, an object's keys in order. */
function snbt(value: Json | undefined): string {
  if (Array.isArray(value)) return `[${value.map(snbt).join(',')}]`;
  const object = asObject(value);
  if (object === undefined) return typeof value === 'string' ? JSON.stringify(value) : `${value}`;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${/^\w+$/.test(key) ? key : JSON.stringify(key)}:${snbt(object[key])}`)
    .join(',')}}`;
}

/** The objective a namespace's function-routed rules keep their own scores on. */
export const rulesObjective = (namespace: string): string => `${namespace}.msm_rules`;

/** Writes the run functions of one book's function-routed rules. */
export class FunctionWriter {
  /** Every function written: its id to its lines. */
  readonly functions = new Map<string, string[]>();
  /**
   * The names the functions use that the function checker must be told of, by its category
   * (an entity tag needs no telling).
   */
  readonly ids: Record<'objective' | 'bossbar', Set<string>> = {
    objective: new Set(),
    bossbar: new Set(),
  };
  private readonly target: TargetFacts;
  private readonly games: GamesContext;
  private readonly namespace: string;
  private base = '';
  private parts = 0;
  private temps = 0;
  private placed = false;
  private before: string[] = [];

  constructor(target: TargetFacts, games: GamesContext, namespace: string) {
    this.target = target;
    this.games = games;
    this.namespace = namespace;
  }

  /** Whether a rule keeps a score of its own, so the book needs its load function. */
  get usesObjective(): boolean {
    return this.ids.objective.size > 0;
  }

  /**
   * Writes one rule as the function `id`.
   *
   * @param atPlayer - Whether the hook runs as a player (an area's), whose place is "here".
   * @param phase - The one block's phase the rule is for, when it names one.
   */
  rule(
    id: string,
    rule: JsonObject,
    sentence: string,
    atPlayer: boolean,
    phase?: PhaseCheck,
  ): void {
    this.base = id;
    this.parts = 0;
    this.temps = 0;
    this.placed = false;
    const conditions = this.conditions(asObject(rule.only_if));
    let body = this.guarded(conditions, this.steps(rule, 'do', false));
    if (phase !== undefined && body.lines.length > 0) {
      const check = this.score(phase.holder, phase.objective, phase.value);
      body = this.single(body)
        ? { lines: [check(body.lines[0] as string, true)], plain: true }
        : { lines: [check(this.leave(), false), ...body.lines], plain: false };
    }
    let lines = body.lines;
    if (atPlayer && this.placed) {
      lines = [this.cmd('at_run', { entities: '@s', command: this.block(body) })];
    }
    this.functions.set(id, [`# ${sentence.replace(/\s+/g, ' ')}`, ...lines]);
  }

  // Words

  /** A form of the target filled in; empty when the target lacks it (`hasFunctionForms`). */
  private cmd(name: CommandFormName, values: Values): string {
    const pieces = fillForm(
      commandForm(this.target, name) ?? '',
      Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key,
          value === undefined ? undefined : { text: String(value) },
        ]),
      ),
    );
    return (pieces === undefined ? undefined : piecesText(pieces)) ?? '';
  }

  private call(id: string): string {
    return this.cmd('run_function', { function: id });
  }

  private leave(): string {
    return this.cmd('return_value', { value: 0 });
  }

  /** The namespace's own objective, noted so the load function makes it. */
  private objective(): string {
    const name = rulesObjective(this.namespace);
    this.ids.objective.add(name);
    return name;
  }

  private temp(): string {
    this.temps += 1;
    return `#t${this.temps}`;
  }

  /** A new function of this rule holding `lines`; its id. */
  private part(lines: string[]): string {
    this.parts += 1;
    const id = `${this.base}.${this.parts}`;
    this.functions.set(id, lines);
    return id;
  }

  private single(body: Lines): boolean {
    return body.plain && body.lines.length === 1;
  }

  /** Lines as one command: the line itself, or a call of a function holding them. */
  private block(body: Lines): string {
    return this.single(body) ? (body.lines[0] as string) : this.call(this.part(body.lines));
  }

  /**
   * Lines as the one command a `return run` ends its function with: a command that may run
   * several times over (`execute as` several players) goes into a function, which runs whole.
   */
  private last(body: Lines): string {
    const line = this.single(body) ? (body.lines[0] as string) : undefined;
    return this.cmd('return_run', {
      command:
        line === undefined || line.startsWith('execute ') ? this.call(this.part(body.lines)) : line,
    });
  }

  /** A command run as each of `targets`, written for `@s`. */
  private each(targets: string, command: string): string {
    return targets === '@s' ? command : this.cmd('as_run', { entities: targets, command });
  }

  /** The players a "who" means, as a selector; undefined for one a function has no word for. */
  private who(value: Json | undefined, fallback = 'player'): string | undefined {
    const who = value ?? fallback;
    if (who === 'player') return '@s';
    if (who === 'every_player') return '@a';
    const object = asObject(who);
    if (str(object, 'who') !== 'players_nearby') return undefined;
    return this.near(num(object, 'radius'));
  }

  private near(radius: number | undefined): string {
    this.placed = true;
    return `@a[distance=..${clamp(Math.floor(radius ?? 1), 1, MAX_RADIUS)}]`;
  }

  /** A place as relative coordinates: here, or offsets from here. */
  private pos(value: Json | undefined): { x: string; y: string; z: string } {
    this.placed = true;
    const sum = [0, 0, 0];
    for (let place = asObject(value); str(place, 'place') === 'offset'; ) {
      asArray(place?.offset).forEach((part, axis) => {
        if (axis < 3 && typeof part === 'number') sum[axis] = (sum[axis] ?? 0) + part;
      });
      place = asObject(place?.from);
    }
    const [x, y, z] = sum.map((part) => `~${part === 0 ? '' : text(part)}`);
    return { x: x ?? '~', y: y ?? '~', z: z ?? '~' };
  }

  /** A whole number of at least `min`. */
  private whole(value: Json | undefined, min: number, max = 2147483647): number {
    return clamp(Math.floor(typeof value === 'number' ? value : min), min, max);
  }

  /** A text as a text component: literal words, a score, the seconds left on a timer. */
  private text(value: Json | undefined): string {
    const pieces = asArray(value).map((piece) => {
      if (typeof piece === 'string') return JSON.stringify(piece);
      const object = asObject(piece);
      const [name, objective] =
        str(object, 'value') === 'timer_left'
          ? this.timerLeft(str(object, 'timer') ?? '')
          : ['@s', gameName(str(object, 'objective') ?? '')];
      return `{score:{name:${JSON.stringify(name)},objective:${JSON.stringify(objective)}}}`;
    });
    return pieces.length === 1 ? (pieces[0] as string) : `[${pieces.join(',')}]`;
  }

  /** The holder and objective that read a timer's seconds left (worked out when it counts up). */
  private timerLeft(timer: string): [string, string] {
    const facts = this.games.timer(timer);
    const holder = timerHolder(timer);
    if (facts?.up !== true) return [holder, timersObjective(timer)];
    const holders = this.temp();
    const objective = this.objective();
    this.before.push(
      this.cmd('score_set', { holders, objective, score: Math.round(facts.seconds) }),
      this.cmd('score_operation', {
        holders,
        objective,
        score_operation: '-=',
        holder_2: holder,
        objective_2: timersObjective(timer),
      }),
      this.cmd('if_score_run', {
        holder: holders,
        objective,
        range: '..-1',
        command: this.cmd('score_set', { holders, objective, score: 0 }),
      }),
    );
    return [holders, objective];
  }

  // Conditions

  private score(holder: string, objective: string, range: string | number): Test {
    return (command, yes) =>
      this.cmd(yes ? 'if_score_run' : 'unless_score_run', { holder, objective, range, command });
  }

  /** A check of `@s` by a selector. */
  private entity(selector: string): Test {
    return (command, yes) =>
      yes
        ? this.cmd('if_entity_run', { entities: selector, command })
        : this.cmd('as_unless_entity_run', { entities: '@s', entities_2: selector, command });
  }

  private predicate(predicate: string): Test {
    return (command, yes) =>
      this.cmd(yes ? 'if_predicate_run' : 'unless_predicate_run', { predicate, command });
  }

  private items(item_slots: string, item_predicate: string): Test {
    return (command, yes) =>
      yes
        ? this.cmd('if_items_run', { entities: '@s', item_slots, item_predicate, command })
        : this.cmd('as_unless_items_run', {
            entities: '@s',
            item_slot: item_slots,
            item_predicate,
            command,
          });
  }

  private conditions(owner: JsonObject | undefined): Conditions {
    const { match, conditions } = conditionList(owner);
    const before: string[] = [];
    const tests = conditions.map(({ condition }): Test => {
      const test = this.test(condition, before);
      const not = bool(condition, 'not') === true;
      return (command, yes) => test(command, yes !== not);
    });
    return { before, tests, any: match === 'any' && tests.length > 1 };
  }

  private test(condition: JsonObject, before: string[]): Test {
    const text_ = (name: string): string => str(condition, name) ?? '';
    switch (str(condition, 'condition')) {
      case 'player_sneaking':
        return this.predicate(
          '{type:"minecraft:entity_properties",entity:"this",predicate:{flags:{is_sneaking:true}}}',
        );
      case 'player_in_creative':
        return this.entity('@s[gamemode=creative]');
      case 'player_holding': {
        const hand = text_('hand');
        return this.items(
          hand === 'either' ? 'weapon.*' : hand === 'off' ? 'weapon.offhand' : 'weapon.mainhand',
          text_('item'),
        );
      }
      case 'player_has_item': {
        const count = this.whole(condition.count, 1);
        if (count === 1) return this.items('container.*', text_('item'));
        // Counting takes none away: `clear` with a count of 0 only says how many there are.
        const holder = this.temp();
        const objective = this.objective();
        before.push(
          this.cmd('store_result_score_run', {
            holder,
            objective,
            command: this.cmd('clear', {
              players: '@s',
              item_predicate: text_('item'),
              max_count: 0,
            }),
          }),
        );
        return this.score(holder, objective, `${count}..`);
      }
      case 'player_level': {
        const number = num(condition, 'number') ?? 0;
        const ranges: Record<string, string> = {
          less_than: `..${Math.ceil(number) - 1}`,
          at_most: `..${Math.floor(number)}`,
          at_least: `${Math.ceil(number)}..`,
          more_than: `${Math.floor(number) + 1}..`,
        };
        return this.entity(`@s[level=${ranges[text_('compare')] ?? Math.round(number)}]`);
      }
      case 'chance':
        return this.predicate(
          `{type:"minecraft:random_chance",chance:${text(clamp((num(condition, 'percent') ?? 0) / 100, 0, 1))}}`,
        );
      case 'is_day':
      case 'is_night': {
        // Night as the script reads it: from 13000 to sunrise at 23000 in the day's ticks.
        const night = this.predicate(
          '{type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:13000,max:22999},period:24000}',
        );
        const day = condition.condition === 'is_day';
        return (command, yes) => night(command, yes !== day);
      }
      case 'is_raining':
      case 'is_thundering':
        this.placed = true;
        return this.predicate(
          `{type:"minecraft:weather_check",${condition.condition === 'is_raining' ? 'raining' : 'thundering'}:true}`,
        );
      case 'block_is': {
        const at = this.pos(condition.where);
        return (command, yes) =>
          this.cmd(yes ? 'if_block_run' : 'unless_block_run', {
            ...at,
            block_predicate: text_('block'),
            command,
          });
      }
      case 'is_riding': {
        const mount = str(condition, 'mount');
        return this.predicate(
          `{type:"minecraft:entity_properties",entity:"this",predicate:{vehicle:{${mount === undefined ? '' : `entity_type:${JSON.stringify(mount)}`}}}}`,
        );
      }
      case 'dimension_is':
        this.placed = true;
        return this.predicate(
          `{type:"minecraft:location_check",predicate:{dimension:${JSON.stringify(text_('dimension'))}}}`,
        );
      case 'in_area':
        return this.entity(`@s[tag=${areaTag(text_('area'))}]`);
      case 'on_team':
        return this.entity(`@s[team=${gameName(text_('team'))}]`);
      case 'score_at_least':
        return this.score(
          '@s',
          gameName(text_('objective')),
          `${Math.ceil(num(condition, 'number') ?? 0)}..`,
        );
      case 'timer_running':
        return this.score(
          timerHolder(text_('timer'), true),
          timersObjective(text_('timer')),
          '1..',
        );
      default: {
        // `only_one_left`: the players still in the game's round carry its tag `in` (B724).
        const holder = this.temp();
        const objective = this.objective();
        before.push(
          this.cmd('store_result_score_if_entity', {
            holder,
            objective,
            entities: `@a[tag=${gameTag(text_('game'), 'in')}]`,
          }),
        );
        return this.score(holder, objective, 1);
      }
    }
  }

  /**
   * Steps behind a condition list, with other steps for when it fails: on one line when there
   * is one step, a few checks that must all hold and nothing else to run; else the checks first,
   * each leaving the function (through the other steps, when there are any), then the steps.
   */
  private guarded(conditions: Conditions, then: Lines, otherwise?: Lines): Lines {
    const { before, tests, any } = conditions;
    if (tests.length === 0) return then;
    const other = otherwise !== undefined && otherwise.lines.length > 0 ? otherwise : undefined;
    if (other === undefined) {
      if (then.lines.length === 0) return then;
      if (this.single(then) && !any && tests.length <= ONE_LINE_CHECKS) {
        const line = tests.reduceRight((command, test) => test(command, true), then.lines[0] ?? '');
        return { lines: [...before, line], plain: true };
      }
    }
    const out = other === undefined ? this.leave() : this.last(other);
    const checks = any
      ? [tests.reduce((command, test) => test(command, false), out)]
      : tests.map((test) => test(out, false));
    return { lines: [...before, ...checks, ...then.lines], plain: false };
  }

  // Steps

  private steps(owner: JsonObject, field: string, loop: boolean): Lines {
    const lines: string[] = [];
    for (const { step } of stepList(owner, field)) lines.push(...this.withBefore(step, loop));
    return { lines, plain: true };
  }

  /** One step's lines, after the lines that work out what its texts read. */
  private withBefore(step: JsonObject, loop: boolean): string[] {
    const before: string[] = [];
    this.before = before;
    const lines = this.step(step, loop);
    return [...before, ...lines];
  }

  private step(step: JsonObject, loop: boolean): string[] {
    const id = str(step, 'step') ?? '';
    const of = (name: string): string => str(step, name) ?? '';
    const number = (name: string, fallback = 0): number => num(step, name) ?? fallback;
    const c = (name: CommandFormName, values: Values): string => this.cmd(name, values);
    const targets = this.who(step.who, id === 'show_boss_bar' ? 'every_player' : 'player') ?? '@s';
    // A command or function of the user's runs where its player is, as the script runs it.
    const asPlayer = (command: string): string[] => {
      if (!loop) this.placed = true;
      return [loop ? c('at_run', { entities: '@s', command }) : command];
    };
    switch (id) {
      case 'give_item':
        return [
          c('give', { players: targets, item: of('item'), count: this.whole(step.count, 1) }),
        ];
      case 'take_item':
        return [
          c('clear', {
            players: targets,
            item_predicate: of('item'),
            max_count: this.whole(step.count, 1),
          }),
        ];
      case 'hurt':
        return [
          this.each(
            targets,
            c('damage', { entity: '@s', damage: text(Math.max(0, number('amount'))) }),
          ),
        ];
      case 'give_experience':
        return [
          c(bool(step, 'levels') === true ? 'xp_add_levels' : 'xp_add_points', {
            players: targets,
            amount: Math.round(number('amount')),
          }),
        ];
      case 'set_game_mode':
        return [c('game_mode', { game_mode: str(step, 'mode') ?? 'survival', players: targets })];
      case 'teleport':
        return [c('teleport', { entities: targets, ...this.pos(step.to) })];
      case 'show_message':
        return [c('tellraw', { players: targets, text: this.text(step.text) })];
      case 'show_action_bar':
        return [c('actionbar', { players: targets, text: this.text(step.text) })];
      case 'show_title':
        return [
          ...(step.subtitle === undefined
            ? []
            : [c('title_subtitle', { players: targets, text: this.text(step.subtitle) })]),
          c('title_title', { players: targets, text: this.text(step.title) }),
        ];
      case 'give_effect':
        return [
          c('effect_give', {
            entities: targets,
            effect: of('effect'),
            seconds: clamp(Math.round(number('seconds', 1)), 1, 1000000),
            amplifier: clamp(Math.round(number('level', 1)) - 1, 0, 255),
            hide_particles: false,
          }),
        ];
      case 'remove_effect':
        return [c('effect_clear', { entities: targets, effect: of('effect') })];
      case 'open_dialog':
        return [c('dialog_show', { players: targets, dialog: of('dialog') })];
      case 'give_loot':
        return [c('loot_give', { players: targets, loot_table: of('loot_table') })];
      case 'join_team':
        return [c('team_join', { team: gameName(of('team')), members: targets })];
      case 'leave_team':
        return [c('team_leave', { members: targets })];
      case 'set_score':
      case 'add_to_score': {
        const amount = Math.round(number('amount'));
        return [
          c(id === 'set_score' ? 'score_set' : 'score_add', {
            holders: targets,
            objective: gameName(of('objective')),
            score: id === 'set_score' ? amount : Math.max(0, amount),
          }),
        ];
      }
      case 'start_timer':
      case 'stop_timer':
        return [this.call(timerFunction(of('timer'), id === 'start_timer' ? 'start' : 'stop'))];
      case 'set_most_hearts':
      case 'add_most_hearts':
        return [this.each(targets, this.mostHearts(id === 'add_most_hearts', step))];
      case 'give_kit':
        return [this.each(targets, this.call(kitGiveFunction(of('kit'))))];
      case 'take_out_of_game':
        return [this.each(targets, this.call(gameFunction(of('game'), 'out')))];
      case 'start_game':
        return [this.call(gameFunction(of('game'), 'start'))];
      case 'end_game': {
        // The players tagged `winner` win (B724): the winners named here are tagged first.
        const winners = step.winners === undefined ? undefined : this.who(step.winners);
        return [
          ...(winners === undefined
            ? []
            : [c('tag_add', { entities: winners, tag: gameTag(of('game'), 'winner') })]),
          this.call(gameFunction(of('game'), 'end')),
        ];
      }
      case 'reset_area':
        return [
          this.call(
            areaFunction(of('area'), this.games.areaHasReset(of('area')) ? 'reset' : 'clear'),
          ),
        ];
      case 'set_spawn_point':
        return [c('spawn_point', { players: targets, ...this.pos(step.where) })];
      case 'set_world_spawn':
        return [c('set_world_spawn', this.pos(step.where))];
      case 'set_world_border': {
        const width = text(clamp(number('width', 1), 1, MAX_WORLD_BORDER));
        const seconds = Math.min(MAX_WORLD_BORDER_SECONDS, Math.round(number('seconds')));
        const centre = step.center === undefined ? undefined : this.pos(step.center);
        return [
          ...(centre === undefined ? [] : [c('worldborder_center', { x: centre.x, z: centre.z })]),
          seconds > 0
            ? c('worldborder_set_over_seconds', { width, seconds })
            : c('worldborder_set', { width }),
        ];
      }
      case 'place_block':
        return [c('setblock', { ...this.pos(step.where), block: of('block') })];
      case 'remove_block':
        return [
          c(bool(step, 'drop_items') === true ? 'setblock_destroy' : 'setblock', {
            ...this.pos(step.where),
            block: 'minecraft:air',
          }),
        ];
      case 'spawn_mob':
        return Array<string>(this.whole(step.count, 1, 100)).fill(
          c('summon', { entity_type: of('mob'), ...this.pos(step.where) }),
        );
      case 'drop_item':
        return [
          c('summon_item', {
            ...this.pos(step.where),
            item: of('item'),
            count: this.whole(step.count, 1, MAX_DROP_COUNT),
          }),
        ];
      case 'set_weather': {
        const weather = str(step, 'weather') ?? 'clear';
        const seconds = number('seconds');
        return [
          seconds > 0
            ? c('weather_for', {
                weather,
                seconds: clamp(Math.round(seconds), 1, MAX_WEATHER_SECONDS),
              })
            : c('weather', { weather }),
        ];
      }
      case 'set_game_rule': {
        const value = step.value;
        return [
          c('game_rule', {
            rule: of('game_rule'),
            rule_value: typeof value === 'boolean' ? value : Math.round(number('value')),
          }),
        ];
      }
      case 'run_function':
        return asPlayer(this.call(of('function')));
      case 'run_command': {
        // The user's own words, on one line and without the slash a command block does not take.
        const command = asArray(step.command)
          .filter((piece) => typeof piece === 'string')
          .join('')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^\//, '');
        return command.length === 0 ? [] : asPlayer(command);
      }
      case 'drop_loot':
        return [c('loot_spawn', { ...this.pos(step.where), loot_table: of('loot_table') })];
      case 'place_structure': {
        const mirror = str(step, 'mirror');
        return [
          c('place_template', {
            template: of('structure'),
            ...this.pos(step.where),
            rotation: str(step, 'rotation') ?? (mirror === undefined ? undefined : 'none'),
            mirror,
          }),
        ];
      }
      case 'play_sound': {
        const pitch = num(step, 'pitch');
        return [
          c('playsound', {
            sound: of('sound'),
            source: 'master',
            players: '@a',
            ...this.pos(step.where),
            volume: num(step, 'volume') ?? (pitch === undefined ? undefined : 1),
            pitch,
          }),
        ];
      }
      case 'spawn_particles': {
        const { type, ...options } = asObject(step.particle) ?? { type: step.particle };
        const spread = text(Math.max(0, number('spread')));
        return [
          c('particle', {
            particle: `${typeof type === 'string' ? type : 'minecraft:poof'}${Object.keys(options).length === 0 ? '' : snbt(options)}`,
            ...this.pos(step.where),
            dx: spread,
            dy: spread,
            dz: spread,
            speed: text(Math.max(0, number('speed'))),
            count: this.whole(step.count, 1),
          }),
        ];
      }
      case 'set_on_fire':
        // `data` cannot change a player, so players are passed over, as the script passes them.
        return [
          c('as_run', {
            entities: targets,
            command: c('set_fire', {
              entities: '@s[type=!minecraft:player]',
              ticks: clamp(Math.round(number('seconds') * 20), 1, 32767),
            }),
          }),
        ];
      case 'ride': {
        // The game lets nothing ride a player or itself; the lines say who was asked to.
        if (step.mount !== 'player' || targets === '@s') return [];
        const tag = `${this.namespace}.msm_rules.mount`;
        return [
          c('tag_add', { entities: '@s', tag }),
          c('as_run', {
            entities: targets,
            command: c('ride_mount', { entity: '@s', vehicle: `@a[tag=${tag},limit=1]` }),
          }),
          c('tag_remove', { entities: '@s', tag }),
        ];
      }
      case 'dismount':
        return [this.each(targets, c('ride_dismount', { entity: '@s' }))];
      case 'show_boss_bar': {
        const bossbar = `${this.namespace}:rules_${(str(step, 'bar') ?? 'bar').toLowerCase().replace(/[^a-z0-9_.-]/g, '_')}`;
        this.ids.bossbar.add(bossbar);
        if (bool(step, 'visible') === false) return [c('bossbar_remove', { bossbar })];
        const title = step.title === undefined ? undefined : this.text(step.title);
        const colour = str(step, 'color');
        return [
          c('bossbar_add', { bossbar, text: title ?? '""' }),
          ...(title === undefined ? [] : [c('bossbar_name', { bossbar, text: title })]),
          ...(colour === undefined
            ? []
            : [c('bossbar_colour', { bossbar, bossbar_colour: colour })]),
          ...(step.value === undefined
            ? []
            : [
                c('bossbar_max', { bossbar, max: 1000 }),
                c('bossbar_value', {
                  bossbar,
                  value: Math.round(
                    1000 * clamp(number('value') / (number('max', 100) || 1), 0, 1),
                  ),
                }),
              ]),
          c('bossbar_players', { bossbar, players: targets }),
        ];
      }
      case 'if': {
        const conditions = this.conditions(step);
        const body = this.guarded(
          conditions,
          this.steps(step, 'do', loop),
          this.steps(step, 'else', loop),
        );
        return body.plain ? body.lines : [this.block(body)];
      }
      case 'repeat': {
        const body = this.steps(step, 'do', loop);
        if (body.lines.length === 0) return [];
        return Array<string>(clamp(Math.floor(number('times', 1)), 1, MAX_REPEAT)).fill(
          this.block(body),
        );
      }
      case 'for_each_player': {
        const radius = num(step, 'radius');
        const body = this.steps(step, 'do', true);
        if (body.lines.length === 0) return [];
        return [
          c('as_run', {
            entities: radius === undefined ? '@a' : this.near(radius),
            command: this.block(body),
          }),
        ];
      }
      case 'pick_random':
        return this.pick(step, loop);
      default:
        return [];
    }
  }

  /**
   * "Pick one at random": a random value into a score, then the choice whose share of the
   * weights it falls in, from a function of its own that ends with the choice.
   */
  private pick(step: JsonObject, loop: boolean): string[] {
    const choices = stepList(step, 'do').slice(0, MAX_PICK_CHOICES);
    const weights = asArray(step.weights);
    const shares = choices.map((_, index) => {
      const weight = weights[index];
      return typeof weight === 'number' ? clamp(Math.floor(weight), 0, MAX_PICK_WEIGHT) : 1;
    });
    const total = shares.reduce((sum, share) => sum + share, 0);
    const bodies = choices.map(({ step: choice }): Lines => {
      const lines = this.withBefore(choice, loop);
      return { lines, plain: true };
    });
    // Every weight 0: the last choice, as the script picks.
    if (total === 0) return bodies[bodies.length - 1]?.lines ?? [];
    const holder = this.temp();
    const objective = this.objective();
    const lines = [
      this.cmd('store_result_score_run', {
        holder,
        objective,
        command: this.cmd('random_value', { min: 1, max: total }),
      }),
    ];
    let from = 1;
    bodies.forEach((body, index) => {
      const share = shares[index] ?? 0;
      if (share > 0 && body.lines.length > 0) {
        lines.push(
          this.score(
            holder,
            objective,
            share === 1 ? from : `${from}..${from + share - 1}`,
          )(this.last(body), true),
        );
      }
      from += share;
    });
    return [this.call(this.part(lines))];
  }

  /**
   * "Set most hearts" and "Add to most hearts" for `@s` (B729), as one command. In a game that
   * keeps hearts the player's hearts score changes (never below 1) and the game's
   * `hearts/apply` sets the most health from it; without one the most health is set by
   * `attribute`, two points to a heart, and adding reads it first and sets it through a macro.
   */
  private mostHearts(add: boolean, step: JsonObject): string {
    const game = str(step, 'game');
    const hearts = Math.round(num(step, 'hearts') ?? 0);
    const self = '@s';
    const c = (name: CommandFormName, values: Values): string => this.cmd(name, values);
    const change = (holders: string, objective: string): string =>
      c(hearts < 0 ? 'score_remove' : 'score_add', { holders, objective, score: Math.abs(hearts) });
    const floor = (holder: string, objective: string): string =>
      c('if_score_run', {
        holder,
        objective,
        range: '..0',
        command: c('score_set', { holders: holder, objective, score: 1 }),
      });
    if (game !== undefined && this.games.gameHasHearts(game)) {
      const objective = heartsObjective(game);
      return this.block({
        lines: [
          ...(add
            ? [change(self, objective), floor(self, objective)]
            : [c('score_set', { holders: self, objective, score: Math.max(1, hearts) })]),
          this.call(gameFunction(game, 'hearts/apply')),
        ],
        plain: false,
      });
    }
    const set = (value: string | number): string =>
      c('attribute_base_set', { entity: self, attribute: MOST_HEALTH_ATTRIBUTE, value });
    if (!add) return set(Math.min(1024, Math.max(1, hearts) * 2));
    const holder = this.temp();
    const two = this.temp();
    const objective = this.objective();
    const storage = `${this.namespace}:msm_rules`;
    const operation = (score_operation: string): string =>
      c('score_operation', {
        holders: holder,
        objective,
        score_operation,
        holder_2: two,
        objective_2: objective,
      });
    return this.call(
      this.part([
        c('store_result_score_run', {
          holder,
          objective,
          command: c('attribute_get', { entity: self, attribute: MOST_HEALTH_ATTRIBUTE }),
        }),
        // Hearts now (half the most health, rounded), with the hearts added, at least one.
        c('score_set', { holders: two, objective, score: 2 }),
        c('score_add', { holders: holder, objective, score: 1 }),
        operation('/='),
        change(holder, objective),
        floor(holder, objective),
        operation('*='),
        c('if_score_run', {
          holder,
          objective,
          range: '1025..',
          command: c('score_set', { holders: holder, objective, score: 1024 }),
        }),
        c('store_result_storage_run', {
          storage,
          nbt_path: 'v',
          scale: 1,
          command: c('score_get', { holder, objective }),
        }),
        c('function_with_storage', { function: this.part([`$${set('$(v)')}`]), storage }),
      ]),
    );
  }
}
