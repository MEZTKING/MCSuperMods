/**
 * The mechanic `secret_roles` of `msm:game` (ADR 0132 D2; B747, the B740 spike's K24 and limits
 * GL16, GL17): roles only their own players know (Murder mystery).
 *
 * The round deals the roles as always (`roles.ts`: tags, never a displayed score; "You are ..."
 * told to the player alone). This mechanic closes what K24 found would give a role away:
 *
 * - each role's players are shown its title and subtitle (`title` to that player alone, K24);
 * - with `quiet`, the game rules `show_advancement_messages` and `show_death_messages` are off
 *   while a round is played (a vanilla advancement named the bow's owner, a death message the
 *   killer) and back to what the round found after it (B883: recorded at the start);
 * - `keep_inventory` is on while a round is played, so a dead player's knife does not lie on the
 *   floor for everyone to see, and back to what the round found after it; with `at_death: clear`
 *   a dead player's items are cleared as well;
 * - the round's players' items are taken back when it ends (a knife must not reach the lobby);
 * - kits give into a slot (`item replace`, GL17: a `give` is seen flying to the player): the
 *   check warns about a kit item without a slot.
 *
 * Sides. The players of the secret roles play on their own; every other role is on one side
 * together (a detective is an innocent with a bow). A player not of a secret role who **shoots**
 * another player not of a secret role dead (the killing blow is a projectile, K24's
 * `#minecraft:is_projectile`: the bow told from the knife) is out too: the genre's rule for a
 * detective who shoots an innocent. A blow (a hand) is not punished.
 *
 * Functions under `<ns>:msm_games/game/<path>/secret_roles/`: `start` (hook `starting`), `show`
 * (hook `player_in`), `died` (hook `player_died`, with `at_death: clear`), `hand_back` (hooks
 * `ended`, `stopped`), and the shot pair under `secret_roles/kill/` (`killHowFiles`) with `shot` on its
 * hook and `own_side`.
 */
import type { JsonObject, OutputFile } from '@msm/plugin-api';
import { bool, isRecord, textComponent } from '../../shared-functions';
import { putBackRule, recordRule } from '../hand-back';
import { type GameModel, type GameNames, readGame } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  addKillHowIds,
  IdList,
  KILL_BY_SHOT,
  killHowFiles,
  killHowHolder,
  killHowVictimTag,
  type MechanicBuild,
  type MechanicIds,
  mechanicBuild,
  namesOf,
} from './kill-pair';

/** Whether the Game Studio offers `secret_roles` and its lowering is real (B747). */
export const SECRET_ROLES_LISTED = true;

/** One role's words at the start. */
export interface SecretRoleTitle {
  readonly role: string;
  readonly title: string;
  readonly subtitle?: string;
}

/** The settings of a `secret_roles` mechanic, with their defaults. */
export interface SecretRolesSettings {
  readonly roles: readonly string[];
  readonly titles: readonly SecretRoleTitle[];
  readonly quiet: boolean;
  readonly atDeath: 'keep' | 'clear';
}

const ROLE_ID = /^[a-z0-9_]+$/;

/** Reads a `secret_roles` mechanic. */
export function readSecretRoles(mechanic: JsonObject): SecretRolesSettings {
  const roles = Array.isArray(mechanic.roles)
    ? [
        ...new Set(
          mechanic.roles.filter(
            (one): one is string => typeof one === 'string' && ROLE_ID.test(one),
          ),
        ),
      ]
    : [];
  const titles: SecretRoleTitle[] = [];
  for (const one of Array.isArray(mechanic.titles) ? mechanic.titles : []) {
    if (!isRecord(one) || typeof one.role !== 'string' || !ROLE_ID.test(one.role)) continue;
    if (typeof one.title !== 'string' || one.title === '') continue;
    titles.push({
      role: one.role,
      title: one.title,
      ...(typeof one.subtitle === 'string' && one.subtitle !== ''
        ? { subtitle: one.subtitle }
        : {}),
    });
  }
  return {
    roles,
    titles,
    quiet: bool(mechanic.quiet, true),
    atDeath: mechanic.at_death === 'clear' ? 'clear' : 'keep',
  };
}

/** The game rules a quiet round turns off, and keeps off until it ends (K24, GL16). */
export const QUIET_RULES = Object.freeze(['show_advancement_messages', 'show_death_messages']);

/** The game rule that keeps a dead player's items from dropping (K24). */
export const KEEP_RULE = 'keep_inventory';

/** The prefix of the shot pair's names. */
const KILL = 'secret_roles/kill';

/** The most items `clear` takes: every one. */
const CLEAR_ALL = 2_147_483_647;

/** Whether the target lists a game rule among the game types' rules. */
const hasRule = (build: MechanicBuild, rule: string): boolean =>
  build.target.gameRules?.forGames?.includes(rule) === true;

/** The colour of each title: the first secret role's red, the others' blue, the rest green. */
function titleColour(settings: SecretRolesSettings, role: string): string {
  const at = settings.roles.indexOf(role);
  return at === 0 ? 'red' : at > 0 ? 'blue' : 'green';
}

/**
 * The selector arguments of a player on the open side: of none of the secret roles. Empty when
 * every role of the game is secret (there is no open side).
 */
function openSide(build: MechanicBuild, settings: SecretRolesSettings): string | undefined {
  const { game, names } = build;
  const open = game.roles.filter((role) => !settings.roles.includes(role.id));
  if (open.length === 0 || settings.roles.length === 0) return undefined;
  return settings.roles.map((role) => `tag=!${names.roleTag(role)}`).join(',');
}

/**
 * The selector arguments of the players who win when `role` wins (B753). In a game with secret
 * roles, a role of the open side wins with its whole side: every player of the round not of a
 * secret role, so the detective wins with the innocents, even one who died earlier in the round
 * (the round's `player` tag stays on the dead and the out). Any other role wins alone.
 */
export function winningSide(game: GameModel, names: GameNames, role: string): string {
  const known = new Set(game.roles.map((one) => one.id));
  const secret = new Set<string>();
  for (const mechanic of game.mechanics) {
    if (mechanic.type !== 'secret_roles') continue;
    for (const one of readSecretRoles(mechanic).roles) if (known.has(one)) secret.add(one);
  }
  const open = game.roles.filter((one) => !secret.has(one.id));
  if (secret.size === 0 || secret.has(role) || open.length < 2) {
    return `tag=${names.roleTag(role)}`;
  }
  return [...secret].map((one) => `tag=!${names.roleTag(one)}`).join(',');
}

/** Lowers the `secret_roles` mechanic. */
export const lowerSecretRoles: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names } = build;
  const settings = readSecretRoles(mechanic);
  const known = new Set(game.roles.map((role) => role.id));
  const rule = (name: string, value: boolean): string[] =>
    hasRule(build, name)
      ? [build.form('game_rule', { rule: name, rule_value: value ? 'true' : 'false' })]
      : [];
  const quietRules = settings.quiet ? QUIET_RULES : [];
  const changed = [...quietRules, KEEP_RULE].filter((name) => hasRule(build, name));
  const start = [
    ...changed.map((name) => recordRule(build, name)),
    ...quietRules.flatMap((name) => rule(name, false)),
    ...rule(KEEP_RULE, true),
  ];
  const show: string[] = [];
  for (const entry of settings.titles) {
    if (!known.has(entry.role)) continue;
    const self = `@s[tag=${names.roleTag(entry.role)}]`;
    const colour = titleColour(settings, entry.role);
    // The subtitle first: the game shows it with the next title.
    if (entry.subtitle !== undefined) {
      show.push(
        build.form('if_entity_run', {
          entities: self,
          command: build.form('title_subtitle', {
            players: '@s',
            text: textComponent(entry.subtitle),
          }),
        }),
      );
    }
    show.push(
      build.form('if_entity_run', {
        entities: self,
        command: build.form('title_title', {
          players: '@s',
          text: textComponent(entry.title, { color: colour }),
        }),
      }),
    );
  }
  const end = [
    ...changed.flatMap((name) => putBackRule(build, name)),
    build.form('clear', {
      players: `@a[tag=${names.tag('player')}]`,
      item_predicate: '*',
      max_count: CLEAR_ALL,
    }),
  ];
  const files: OutputFile[] = [
    build.file('secret_roles/start', start),
    build.file('secret_roles/hand_back', end),
    build.onHook('starting', 'secret_roles/start'),
    build.onHook('ended', 'secret_roles/hand_back'),
    build.onHook('stopped', 'secret_roles/hand_back'),
  ];
  if (show.length > 0) {
    files.push(
      build.file('secret_roles/show', show),
      build.onHook('player_in', 'secret_roles/show'),
    );
  }
  if (settings.atDeath === 'clear') {
    files.push(
      build.file('secret_roles/died', [
        build.form('clear', { players: '@s', item_predicate: '*', max_count: CLEAR_ALL }),
      ]),
      build.onHook('player_died', 'secret_roles/died'),
    );
  }
  const open = openSide(build, settings);
  if (open !== undefined) {
    const victim = killHowVictimTag(names, KILL);
    files.push(
      ...killHowFiles(build, KILL),
      build.file('secret_roles/shot', [
        build.ifHolder(
          killHowHolder(KILL),
          String(KILL_BY_SHOT),
          build.form('if_entity_run', {
            entities: `@s[${open}]`,
            command: build.form('if_entity_run', {
              entities: `@a[tag=${victim},${open}]`,
              command: build.run('secret_roles/own_side'),
            }),
          }),
        ),
      ]),
      build.file('secret_roles/own_side', [
        build.form('tellraw', {
          players: '@s',
          text: textComponent('You shot someone on your own side, so you are out too.', {
            color: 'red',
          }),
        }),
        build.run('out'),
      ]),
      build.onHook(`${KILL}/scored`, 'secret_roles/shot'),
    );
  }
  return files;
};

/** The ids the `secret_roles` mechanic writes, for `gamesGeneratedIds`. */
export const secretRolesGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const game = readGame(element);
  const settings = readSecretRoles(mechanic);
  const known = new Set(game.roles.map((role) => role.id));
  const functions = ['start', 'hand_back'];
  const hooks = ['starting', 'ended', 'stopped'];
  if (settings.titles.some((entry) => known.has(entry.role))) {
    functions.push('show');
    hooks.push('player_in');
  }
  if (settings.atDeath === 'clear') {
    functions.push('died');
    hooks.push('player_died');
  }
  const list = new IdList();
  const open = game.roles.some((role) => !settings.roles.includes(role.id));
  if (open && settings.roles.length > 0) {
    functions.push('shot', 'own_side');
    hooks.push(`${KILL}/scored`);
    addKillHowIds(list, names, KILL);
  }
  return addGameIds(
    list,
    names,
    functions.map((name) => `secret_roles/${name}`),
    hooks,
  ).done();
};
