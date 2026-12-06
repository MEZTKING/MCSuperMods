/**
 * A round hands the world back (ADR 0132 D11; B883, the B880 spike's K46): what a round changed
 * is put back when it ends (in rounds; an endless game only when it is stopped) or is stopped,
 * unless the game keeps it on purpose (`Game.keeps`: the border, display slots, spawn points,
 * things summoned). Each mechanic that changes the world puts back its own change in a function
 * named `hand_back` (`border/hand_back`, `healing/hand_back`, `grace/hand_back`,
 * `secret_roles/hand_back`, `loot_refill/hand_back`, and since B890 `floor/hand_back` and
 * `checkpoints/hand_back`) on the hooks `ended` and `stopped`; the
 * round's own `hand_back` puts back what the mechanics of other folders leave (spawn points a
 * team base or checkpoints set, a shop's traders and menus), run by `ending` and `stop/round`.
 *
 * - **Game rules** are recorded when the mechanic changes them (`gamerule <rule>` stored on the
 *   holder `#<path>.found_<rule>` of `<ns>.msm_game`) and set back to what was found: a world
 *   setup's own rules survive a round. A rule never recorded goes back on (vanilla's value of
 *   every rule a game turns off).
 * - **The border**'s size, centre, damage, buffer and warning go back to the world's (B880 K46
 *   read them on both targets: 59,999,968 wide round 0, 0, damage 0.2 past a buffer of 5, a
 *   warning at 5 blocks and 15 seconds); only the size can be read by a command, and none of the
 *   target's forms reads it, so the world's values are put back (a limit for the guide).
 * - **Display slots** a round set are emptied (what they showed before cannot be read).
 * - **Spawn points** a round set go to the game's lobby spawn (a player's own spawn point cannot
 *   be read back, and a game with no lobby keeps them).
 * - **Kept chunks** a round forced are let go (`forceload remove`).
 *
 * Attributes and effects are already put back by the mechanics that set them (hearts' most
 * health, the head start's hold and blindness, the disguises' invisibility).
 */
import type { GameBuild } from './build';
import { readShops } from './mechanics/shop';

/** The round's own hand-back function and the name every mechanic's put-back function takes. */
export const HAND_BACK_FUNCTION = 'hand_back';

/** The holder a game rule's found value is kept on: `#<path>.found_<rule>`. */
export const foundRuleHolder = (rule: string): string => `found_${rule}`;

/**
 * The line that records a game rule as the round found it, before a mechanic changes it:
 * `execute store result score #<path>.found_<rule> <ns>.msm_game run gamerule <rule>`.
 */
export function recordRule(build: GameBuild, rule: string): string {
  const { names } = build;
  return build.form('store_result_score_run', {
    holder: names.holder(foundRuleHolder(rule)),
    objective: names.objective,
    command: build.formWithout('game_rule', { rule }, 'rule_value'),
  });
}

/**
 * The lines that set a boolean game rule back to what {@link recordRule} found: off when it was
 * off, else on (a rule never recorded goes back on). With `unrecorded: 'leave'` (a rule whose
 * vanilla value is off, such as `immediate_respawn`, B890), a rule never recorded is left as it
 * is: on only when it was found on.
 */
export function putBackRule(
  build: GameBuild,
  rule: string,
  options: { readonly unrecorded?: 'on' | 'leave' } = {},
): string[] {
  const { names } = build;
  const holder = names.holder(foundRuleHolder(rule));
  const off = build.form('if_score_run', {
    holder,
    objective: names.objective,
    range: '0',
    command: build.form('game_rule', { rule, rule_value: 'false' }),
  });
  if (options.unrecorded === 'leave') {
    return [
      off,
      build.form('if_score_run', {
        holder,
        objective: names.objective,
        range: '1',
        command: build.form('game_rule', { rule, rule_value: 'true' }),
      }),
    ];
  }
  return [
    off,
    build.form('unless_score_run', {
      holder,
      objective: names.objective,
      range: '0',
      command: build.form('game_rule', { rule, rule_value: 'true' }),
    }),
  ];
}

/** The line that empties a display slot (`scoreboard objectives setdisplay <slot>`). */
export const clearDisplayLine = (build: GameBuild, slot: string): string =>
  build.formWithout('objective_display', { slot }, 'objective');

/** The mechanics whose rounds set players' spawn points (B726's team bases, B747's checkpoints). */
const SETS_SPAWN_POINTS: readonly string[] = Object.freeze(['team_base', 'checkpoints']);

/**
 * The lines of the round's own `hand_back`: what the mechanics of other folders leave behind.
 * Run while the round's players still carry the `player` tag.
 */
export function roundHandBackLines(build: GameBuild): string[] {
  const { game, names } = build;
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const lines: string[] = [];
  const types = new Set(game.mechanics.map((mechanic) => mechanic.type));
  if (
    !build.keeps('spawn_points') &&
    game.lobby !== undefined &&
    SETS_SPAWN_POINTS.some((type) => types.has(type))
  ) {
    const [x, y, z] = game.lobby.spawn;
    lines.push(
      inGame(build.form('spawn_point', { players: `@a[tag=${names.tag('player')}]`, x, y, z })),
    );
  }
  if (!build.keeps('summoned')) {
    for (const mechanic of game.mechanics) {
      if (mechanic.type !== 'shop') continue;
      readShops(mechanic).forEach((shop, i) => {
        if (shop.offers.length === 0) return;
        const type = shop.way === 'menu' ? 'minecraft:interaction' : 'minecraft:villager';
        lines.push(
          inGame(
            build.form('kill', { entities: `@e[type=${type},tag=${names.tag(`shop.${i}`)}]` }),
          ),
        );
      });
    }
  }
  return lines;
}
