/**
 * The mechanic `disguise` of `msm:game` (ADR 0132 D2; B748, the B740 spike's K22 and limit GL15):
 * the hiders of Hide and seek look like a block or a mob, with no mod. When a round starts, each
 * hider (the `role`) is:
 *
 * - given a number on `<ns>.msm_disguise` (the next of `#<path>.disguise_next`);
 * - emptied (`clear`: the hands and armour too, or a held item would float in the air) and made
 *   invisible for ever, the particles hidden (their team hides name tags and sees its own invisible
 *   friends: the starter's team, checked by the validator);
 * - given a look that stands at their feet: a block display (`block_state` with `id`, K22; one
 *   block wide, so it is drawn from the block's corner) or a mob that stays still and silent but
 *   can be hit (never `Invulnerable`), and an interaction one block wide and high that catches
 *   clicks; each carries the hider's number.
 *
 * Each tick (hook `tick`) every look and interaction is moved onto its hider in the same tick
 * (K22). B753 made this cheaper without changing what anyone sees (Hide and seek sat at K19's
 * 1.0 ms bar with 16 players, most of it this step): the things of a hider numbered 1 to the
 * game's most players ({@link poolSize}) also carry the tag of that number (`disguise.n<number>`,
 * given by `pool` when they are made), and each such hider finds their own by halving the range
 * of numbers on their score (`to/<from>_<to>`, a handful of score checks), then moves them by the
 * tag, with no score compared for every look and every interaction once for every hider. A
 * hider numbered past the pool (more players than the game's most) still finds their things by
 * the number's score (`follow`, as before).
 *
 * **Found** (`found_by`): `hit`, an interaction's attack record (`execute on attacker`) or, for a
 * mob, the mob's attacker; `use`, an interaction's use record (`execute on target`); `arrow` and
 * `body_hit`, the hider hurt by a player of the seekers' team (the advancement
 * `disguise/hurt`, `minecraft:entity_hurt_player` with the team as the damage's source,
 * `TargetFacts.dataForms.player_hurt_by_team`; an arrow passes through an interaction and hits the
 * invisible body, K22). The two cannot be told apart, so either turns the advancement on. A
 * record left by anyone who is not a seeker (a hider poking another) makes the interaction anew,
 * which clears its memory. The seekers are the players of `seeker_role`, or, with none, everyone
 * in the round who is not a hider.
 *
 * A found hider loses the look and the invisibility, is named in the chat, and then is out
 * (`when_found: out`, the round's `out`) or joins the seekers (`seeker`: the hider role taken
 * off, `role/<seeker_role>/give`, its team and kit). When no hider is left in the round, the
 * seekers win (they are tagged winners and the round ends); when the round's time is up first,
 * its win conditions say who wins (the starter's: the hiders, `timer_ends`).
 *
 * Each tick, too, only a catch box holding a record (an attack or a use: `nbt=` in the selector)
 * runs `catch` (B753); a box with no record had nothing to catch.
 *
 * Under `<ns>:msm_games/game/<path>/disguise/`: `load`, `in`, `wear`, `make`, `pool`,
 * `catch_new`, `tick`, `to/<from>_<to>`, `follow`, `catch`, `mob_hit`, `caught`, `renew`,
 * `renew/at`, `hurt`, `found`, `left`, `second`, `respawned`, `again`, `stop`, `off`.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { snbtOf } from '../../kit';
import { isRecord, str } from '../../shared-functions';
import { type GameModel, readGame } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  advancementOf,
  fillDataForm,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';

/**
 * Whether the Game Studio offers `disguise` and its lowering is real (B748).
 */
export const DISGUISE_LISTED = true;

/** How a hider is found. */
export type FoundBy = 'hit' | 'use' | 'arrow' | 'body_hit';

/** A `disguise` mechanic read, with its defaults. */
export interface DisguiseSettings {
  readonly role: string;
  readonly as: 'block' | 'mob';
  readonly block: string;
  readonly blockState: Readonly<Record<string, string>>;
  readonly mob: string;
  readonly foundBy: readonly FoundBy[];
  readonly whenFound: 'out' | 'seeker';
  readonly seekerRole: string | undefined;
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const FOUND_BY: readonly FoundBy[] = ['hit', 'use', 'arrow', 'body_hit'];

/** Reads a `disguise` mechanic. */
export function readDisguise(mechanic: JsonObject): DisguiseSettings {
  const state: Record<string, string> = {};
  if (isRecord(mechanic.block_state)) {
    for (const [key, value] of Object.entries(mechanic.block_state)) {
      if (typeof value === 'string' && /^[a-z0-9_]+$/.test(key)) state[key] = value;
    }
  }
  const listed = Array.isArray(mechanic.found_by) ? mechanic.found_by : [];
  const seekerRole = str(mechanic.seeker_role, '');
  return {
    role: str(mechanic.role, ''),
    as: mechanic.as === 'mob' ? 'mob' : 'block',
    block: typeof mechanic.block === 'string' && ID.test(mechanic.block) ? mechanic.block : '',
    blockState: state,
    mob: typeof mechanic.mob === 'string' && ID.test(mechanic.mob) ? mechanic.mob : '',
    foundBy: FOUND_BY.filter((one) => listed.includes(one)),
    whenFound: mechanic.when_found === 'out' ? 'out' : 'seeker',
    seekerRole: seekerRole === '' ? undefined : seekerRole,
  };
}

/** The objective of each hider's number (and their things'): `<ns>.msm_disguise`. */
export const disguiseObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'disguise');

/** The tag of a hider wearing a disguise. */
export const DISGUISED_TAG = 'disguised';

/** The tag of a look (block display or mob). */
export const LOOK_TAG = 'disguise.look';

/** The tag of an interaction that catches clicks. */
export const CATCH_TAG = 'disguise.catch';

/** The tag of a hider's things when the hider's number is within the pool (B753). */
export const poolTag = (n: number): string => `disguise.n${n}`;

/** The most numbers the pool holds, whatever the game's most players (B753). */
export const POOL_MOST = 64;

/**
 * How many hiders' numbers have a tag of their own for their things (B753): the game's most
 * players (every hider of a round when nobody leaves and comes back), at most {@link POOL_MOST}.
 */
export const poolSize = (game: GameModel): number => Math.max(1, Math.min(POOL_MOST, game.max));

/** What a disguise lowers to in the game it is in, or why it lowers to nothing. */
export interface DisguisePlan {
  readonly settings: DisguiseSettings;
  /** The seekers' role, when it is one of the game's. */
  readonly seekerRole: string | undefined;
  /** The `msm:team` of the seekers' role, when it has one (for arrows and body hits). */
  readonly seekerTeam: string | undefined;
  /** Whether the hurt advancement is written (an arrow or a body hit, and a seekers' team). */
  readonly hurt: boolean;
  /** Whether the interaction is summoned (a block, or a mob found by `use`). */
  readonly interaction: boolean;
  /** Whether a mob's own attacker finds the hider (a mob found by a hit or an arrow). */
  readonly mobHit: boolean;
}

/** Plans a disguise in `game`, or `undefined` when it cannot be lowered (a role or look missing). */
export function planDisguise(mechanic: JsonObject, game: GameModel): DisguisePlan | undefined {
  const settings = readDisguise(mechanic);
  if (!game.roles.some((role) => role.id === settings.role)) return undefined;
  if (settings.as === 'block' ? settings.block === '' : settings.mob === '') return undefined;
  if (settings.foundBy.length === 0) return undefined;
  const seeker = game.roles.find(
    (role) => role.id === settings.seekerRole && role.id !== settings.role,
  );
  if (settings.whenFound === 'seeker' && seeker === undefined) return undefined;
  const has = (one: FoundBy): boolean => settings.foundBy.includes(one);
  const seekerTeam = seeker?.team;
  return {
    settings,
    seekerRole: seeker?.id,
    seekerTeam,
    hurt: (has('arrow') || has('body_hit')) && seekerTeam !== undefined,
    interaction: settings.as === 'block' || has('use'),
    mobHit: settings.as === 'mob' && (has('hit') || has('arrow')),
  };
}

/** The most items `clear` takes: every one. */
const CLEAR_ALL = 2_147_483_647;

/** Lowers the `disguise` mechanic; nothing when it cannot be (the validator says why). */
export const lowerDisguise: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, game } = build;
  const plan = planDisguise(mechanic, game);
  if (plan === undefined) return [];
  const { settings } = plan;
  const ns = game.namespace;
  const id = disguiseObjective(ns);
  const fn = (name: string): string => `disguise/${name}`;
  const run = (name: string): string => build.run(fn(name));
  const tag = names.tag;
  const disguised = tag(DISGUISED_TAG);
  const look = tag(LOOK_TAG);
  const catcher = tag(CATCH_TAG);
  const fresh = tag('disguise.new');
  const finder = tag('disguise.finder');
  const hider = names.roleTag(settings.role);
  const seekerFilter =
    plan.seekerRole === undefined ? `tag=!${hider}` : `tag=${names.roleTag(plan.seekerRole)}`;
  const seekers = `tag=${tag('in')},${seekerFilter}`;
  const lookType = settings.as === 'block' ? 'minecraft:block_display' : settings.mob;
  const current = names.holder('disguise_current');
  const sameNumber = (entities: string, command: string): string =>
    form('as_if_score_compare_run', {
      entities,
      holder: '@s',
      objective: id,
      comparison: '=',
      holder_2: current,
      objective_2: id,
      command,
    });
  const keepNumber = form('score_operation', {
    holders: current,
    objective: id,
    score_operation: '=',
    holder_2: '@s',
    objective_2: id,
  });

  const load = [form('objective_add', { objective: id, criterion: 'dummy' })];
  const inLines = [
    form('if_entity_run', {
      entities: `@s[tag=${hider},tag=${tag('in')}]`,
      command: run('wear'),
    }),
  ];
  const wear = [
    form('score_add', { holders: names.holder('disguise_next'), objective: id, score: 1 }),
    form('score_operation', {
      holders: '@s',
      objective: id,
      score_operation: '=',
      holder_2: names.holder('disguise_next'),
      objective_2: id,
    }),
    form('tag_add', { entities: '@s', tag: disguised }),
    run('again'),
    form('at_run', { entities: '@s', command: run('make') }),
    build.say('@s', 'You are in disguise: hide, and keep still when a seeker comes near.'),
  ];
  const lookData: Json =
    settings.as === 'block'
      ? {
          Tags: [look, fresh],
          block_state: {
            id: settings.block,
            ...(Object.keys(settings.blockState).length === 0
              ? {}
              : { properties: settings.blockState }),
          },
          teleport_duration: 1,
        }
      : { Tags: [look, fresh], NoAI: true, Silent: true, PersistenceRequired: true };
  const make = [
    form('summon_with_data', {
      entity_type: lookType,
      x: settings.as === 'block' ? '~-0.5' : '~',
      y: '~',
      z: settings.as === 'block' ? '~-0.5' : '~',
      entity_data: snbtBytes(lookData),
    }),
    ...(plan.interaction ? [run('catch_new')] : []),
    form('score_operation', {
      holders: `@e[tag=${fresh}]`,
      objective: id,
      score_operation: '=',
      holder_2: '@s',
      objective_2: id,
    }),
    run('pool'),
    form('tag_remove', { entities: `@e[tag=${fresh}]`, tag: fresh }),
  ];
  // B753: the new things of a hider within the pool get the tag of the hider's number.
  const size = poolSize(game);
  const pool: string[] = [];
  for (let n = 1; n <= size; n += 1) {
    pool.push(
      form('if_score_run', {
        holder: '@s',
        objective: id,
        range: String(n),
        command: form('tag_add', { entities: `@e[tag=${fresh}]`, tag: tag(poolTag(n)) }),
      }),
    );
  }
  const catchNew = [
    form('summon_with_data', {
      entity_type: 'minecraft:interaction',
      x: '~',
      y: '~',
      z: '~',
      entity_data: snbtBytes({ Tags: [catcher, fresh], width: 1, height: 1, response: true }, [
        'width',
        'height',
      ]),
    }),
  ];
  const lookSelector = `@e[type=${lookType},tag=${look}]`;
  const catchSelector = `@e[type=minecraft:interaction,tag=${catcher}]`;
  const lookTo = (entities: string): string =>
    settings.as === 'block'
      ? form('teleport', { entities, x: '~-0.5', y: '~', z: '~-0.5' })
      : form('teleport', { entities, x: '~', y: '~', z: '~' });
  // B753: `to/<from>_<to>` halves the range on the hider's number until it names one, then moves
  // that number's things by their tag.
  const toFiles: OutputFile[] = [];
  const toName = (from: number, to: number): string => `to/${from}_${to}`;
  const moveLines = (n: number): string[] => {
    const lines = [
      lookTo(`@e[type=${lookType},tag=${tag(poolTag(n))},limit=1]`),
      ...(plan.interaction
        ? [
            form('teleport', {
              entities: `@e[type=minecraft:interaction,tag=${tag(poolTag(n))},limit=1]`,
              x: '~',
              y: '~',
              z: '~',
            }),
          ]
        : []),
    ];
    return lines.map((command) =>
      form('if_score_run', { holder: '@s', objective: id, range: String(n), command }),
    );
  };
  const halve = (from: number, to: number): void => {
    if (to - from < 2) {
      const lines: string[] = [];
      for (let n = from; n <= to; n += 1) lines.push(...moveLines(n));
      toFiles.push(build.file(fn(toName(from, to)), lines));
      return;
    }
    const middle = Math.floor((from + to) / 2);
    const lines: string[] = [];
    for (const [a, b] of [
      [from, middle],
      [middle + 1, to],
    ] as const) {
      if (a === b) {
        lines.push(...moveLines(a));
        continue;
      }
      lines.push(
        form('if_score_run', {
          holder: '@s',
          objective: id,
          range: `${a}..${b}`,
          command: run(toName(a, b)),
        }),
      );
      halve(a, b);
    }
    toFiles.push(build.file(fn(toName(from, to)), lines));
  };
  halve(1, size);
  const tick = [
    form('as_at_run', {
      entities: `@a[tag=${disguised}]`,
      anchor: '@s',
      command: form('if_score_run', {
        holder: '@s',
        objective: id,
        range: `1..${size}`,
        command: run(toName(1, size)),
      }),
    }),
    form('as_at_run', {
      entities: `@a[tag=${disguised}]`,
      anchor: '@s',
      command: form('unless_score_run', {
        holder: '@s',
        objective: id,
        range: `1..${size}`,
        command: run('follow'),
      }),
    }),
    // B753: only a catch box holding a record (an attack or a use) is checked, not every box
    // every tick; with no record `catch` changes nothing.
    ...(plan.interaction
      ? [
          form('as_run', {
            entities: `@e[type=minecraft:interaction,tag=${catcher},nbt={attack:{}}]`,
            command: run('catch'),
          }),
          form('as_run', {
            entities: `@e[type=minecraft:interaction,tag=${catcher},nbt={interaction:{}},nbt=!{attack:{}}]`,
            command: run('catch'),
          }),
        ]
      : []),
    ...(plan.mobHit ? [form('as_run', { entities: lookSelector, command: run('mob_hit') })] : []),
  ];
  const follow = [
    keepNumber,
    sameNumber(
      lookSelector,
      settings.as === 'block'
        ? form('teleport', { entities: '@s', x: '~-0.5', y: '~', z: '~-0.5' })
        : form('teleport', { entities: '@s', x: '~', y: '~', z: '~' }),
    ),
    ...(plan.interaction
      ? [sameNumber(catchSelector, form('teleport', { entities: '@s', x: '~', y: '~', z: '~' }))]
      : []),
  ];
  const has = (one: FoundBy): boolean => settings.foundBy.includes(one);
  const findsByHit = has('hit');
  const findsByUse = has('use');
  const seekerFinder = `@a[tag=${finder},${seekers}]`;
  const catchLines = [
    form('tag_remove', { entities: '@a', tag: finder }),
    form('on_attacker_run', { command: form('tag_add', { entities: '@s', tag: finder }) }),
    form('on_target_run', { command: form('tag_add', { entities: '@s', tag: finder }) }),
    ...build.count('disguise_any', `@a[tag=${finder}]`),
    build.setHolder('disguise_seek', 0),
  ];
  // Only the ways that find count for a seeker; any other record is cleared by making it anew.
  if (findsByHit) {
    catchLines.push(
      form('on_attacker_run', {
        command: form('if_entity_run', {
          entities: `@s[${seekers}]`,
          command: build.setHolder('disguise_seek', 1),
        }),
      }),
    );
  }
  if (findsByUse) {
    catchLines.push(
      form('on_target_run', {
        command: form('if_entity_run', {
          entities: `@s[${seekers}]`,
          command: build.setHolder('disguise_seek', 1),
        }),
      }),
    );
  }
  catchLines.push(
    build.ifHolder('disguise_seek', '1', run('caught')),
    form('if_score_if_score_run', {
      holder: names.holder('disguise_seek'),
      objective: names.objective,
      range: '0',
      holder_2: names.holder('disguise_any'),
      objective_2: names.objective,
      range_2: '1..',
      command: run('renew'),
    }),
  );
  const mobHit = [
    form('tag_remove', { entities: '@a', tag: finder }),
    form('on_attacker_run', { command: form('tag_add', { entities: '@s', tag: finder }) }),
    ...build.count('disguise_seek', seekerFinder),
    build.ifHolder('disguise_seek', '1..', run('caught')),
  ];
  const caught = [
    keepNumber,
    form('tag_remove', { entities: '@a', tag: finder }),
    sameNumber(`@a[tag=${disguised}]`, run('found')),
  ];
  const renew = [
    keepNumber,
    form('kill', { entities: '@s' }),
    form('as_at_run', { entities: `@a[tag=${disguised}]`, anchor: '@s', command: run('renew/at') }),
  ];
  const renewAt = [
    form('if_score_compare_run', {
      holder: '@s',
      objective: id,
      comparison: '=',
      holder_2: current,
      objective_2: id,
      command: run('renew/make'),
    }),
  ];
  const renewMake = [
    run('catch_new'),
    form('score_operation', {
      holders: `@e[tag=${fresh}]`,
      objective: id,
      score_operation: '=',
      holder_2: '@s',
      objective_2: id,
    }),
    run('pool'),
    form('tag_remove', { entities: `@e[tag=${fresh}]`, tag: fresh }),
  ];
  const hurt = [
    form('advancement_revoke_only', { players: '@s', advancement: build.jsonId(fn('hurt')) }),
    build.ifPlaying(
      form('if_entity_run', {
        entities: `@s[tag=${disguised},tag=${tag('in')}]`,
        command: run('found'),
      }),
    ),
  ];
  const found = [
    keepNumber,
    sameNumber(`@e[tag=${look}]`, form('kill', { entities: '@s' })),
    sameNumber(`@e[tag=${catcher}]`, form('kill', { entities: '@s' })),
    run('off'),
    build.tell('@a', [{ selector: '@s' }, { text: ' was found!' }]),
    // A found hider is a hider no more: the time-up's winners are the hiders still hidden.
    form('tag_remove', { entities: '@s', tag: hider }),
  ];
  if (settings.whenFound === 'out' || plan.seekerRole === undefined) {
    found.push(build.run('out'));
  } else {
    found.push(
      form('tag_remove', { entities: '@s', tag: tag('has_role') }),
      build.run(`role/${plan.seekerRole}/give`),
      build.say('@s', 'You were found: now you seek the others.'),
    );
  }
  found.push(run('left'));
  const left = [
    ...build.count('disguise_left', `@a[tag=${tag('in')},tag=${hider}]`),
    build.ifHolder('disguise_left', '0', run('all_found')),
  ];
  const allFound = [
    build.say('@a', 'Every hider was found.'),
    form('as_run', {
      entities: `@a[tag=${tag('player')},${seekerFilter}]`,
      command: form('tag_add', { entities: '@s', tag: tag('winner') }),
    }),
    build.run('end'),
  ];
  const again = [
    form('clear', { players: '@s', item_predicate: '*', max_count: CLEAR_ALL }),
    form('effect_give', {
      entities: '@s',
      effect: 'minecraft:invisibility',
      seconds: 'infinite',
      amplifier: 0,
      hide_particles: true,
    }),
  ];
  const second = [
    form('clear', { players: `@a[tag=${disguised}]`, item_predicate: '*', max_count: CLEAR_ALL }),
  ];
  const respawned = [
    form('if_entity_run', { entities: `@s[tag=${disguised}]`, command: run('again') }),
  ];
  const off = [
    form('tag_remove', { entities: '@s', tag: disguised }),
    form('effect_clear', { entities: '@s', effect: 'minecraft:invisibility' }),
    form('score_reset', { holders: '@s', objective: id }),
  ];
  const stop = [
    form('as_run', { entities: `@a[tag=${disguised}]`, command: run('off') }),
    form('kill', { entities: `@e[tag=${look}]` }),
    form('kill', { entities: `@e[tag=${catcher}]` }),
    form('score_set', { holders: names.holder('disguise_next'), objective: id, score: 0 }),
  ];

  const files: OutputFile[] = [
    ...build.loadFiles(fn('load'), load),
    build.file(fn('in'), inLines),
    build.onHook('player_in', fn('in')),
    build.file(fn('wear'), wear),
    build.file(fn('make'), make),
    build.file(fn('pool'), pool),
    ...toFiles,
    build.file(fn('tick'), tick),
    build.onHook('tick', fn('tick')),
    build.file(fn('follow'), follow),
    build.file(fn('caught'), caught),
    build.file(fn('found'), found),
    build.file(fn('left'), left),
    build.file(fn('all_found'), allFound),
    build.file(fn('again'), again),
    build.file(fn('second'), second),
    build.onHook('second', fn('second')),
    build.file(fn('respawned'), respawned),
    build.onHook('player_respawned', fn('respawned')),
    build.file(fn('off'), off),
    build.file(fn('stop'), stop),
    build.onHook('starting', fn('stop')),
    build.onHook('ended', fn('stop')),
    build.onHook('stopped', fn('stop')),
  ];
  if (plan.interaction) {
    files.push(
      build.file(fn('catch_new'), catchNew),
      build.file(fn('catch'), catchLines),
      build.file(fn('renew'), renew),
      build.file(fn('renew/at'), renewAt),
      build.file(fn('renew/make'), renewMake),
    );
  }
  if (plan.mobHit) files.push(build.file(fn('mob_hit'), mobHit));
  if (plan.hurt && plan.seekerTeam !== undefined) {
    const criterion = fillDataForm(build.target, 'player_hurt_by_team', {
      team: names.team(plan.seekerTeam),
    });
    files.push(
      build.jsonFile(
        'advancement',
        fn('hurt'),
        advancementOf('hurt', criterion, names.fn(fn('hurt'))),
      ),
      build.file(fn('hurt'), hurt),
    );
  }
  return files;
};

/**
 * Entity data as SNBT: booleans as bytes (`1b`), and the numbers named in `floats` as floats
 * (`1.0f`), as the game's entity data takes them.
 */
function snbtBytes(value: Json, floats: readonly string[] = []): string {
  const convert = (one: Json, key: string | undefined): string => {
    if (typeof one === 'boolean') return one ? '1b' : '0b';
    if (typeof one === 'number' && key !== undefined && floats.includes(key)) {
      return `${Number.isInteger(one) ? one.toFixed(1) : String(one)}f`;
    }
    if (Array.isArray(one)) return `[${one.map((item) => convert(item, undefined)).join(',')}]`;
    if (isRecord(one)) {
      return `{${Object.entries(one)
        .map(([name, item]) => `${name}:${convert(item, name)}`)
        .join(',')}}`;
    }
    return snbtOf(one);
  };
  return convert(value, undefined);
}

/** The `to/<from>_<to>` functions of a pool of `size` numbers (B753), as `halve` writes them. */
function toNames(size: number): string[] {
  const out: string[] = [];
  const halve = (from: number, to: number): void => {
    out.push(`to/${from}_${to}`);
    if (to - from < 2) return;
    const middle = Math.floor((from + to) / 2);
    if (middle > from) halve(from, middle);
    if (to > middle + 1) halve(middle + 1, to);
  };
  halve(1, size);
  return out;
}

/** The ids the `disguise` mechanic of a game writes. */
export const disguiseGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const game = readGame(element);
  const plan = planDisguise(mechanic, game);
  if (plan === undefined) return {};
  const functions = [
    'load',
    'in',
    'wear',
    'make',
    'pool',
    ...toNames(poolSize(game)),
    'tick',
    'follow',
    'caught',
    'found',
    'left',
    'all_found',
    'again',
    'second',
    'respawned',
    'off',
    'stop',
  ];
  if (plan.interaction) functions.push('catch_new', 'catch', 'renew', 'renew/at', 'renew/make');
  if (plan.mobHit) functions.push('mob_hit');
  if (plan.hurt) functions.push('hurt');
  const list = addGameIds(
    new IdList(),
    names,
    functions.map((name) => `disguise/${name}`),
    ['player_in', 'tick', 'second', 'player_respawned', 'starting', 'ended', 'stopped'],
    true,
  )
    .add('objective', disguiseObjective(names.namespace))
    .add(
      'tag',
      names.tag(DISGUISED_TAG),
      names.tag(LOOK_TAG),
      names.tag(CATCH_TAG),
      names.tag('disguise.new'),
      names.tag('disguise.finder'),
      ...Array.from({ length: poolSize(game) }, (_unused, k) => names.tag(poolTag(k + 1))),
      names.tag('winner'),
    );
  if (plan.hurt) list.add('advancement', names.fn('disguise/hurt'));
  return list.done();
};
