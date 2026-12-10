/**
 * The Paper settings of a game (ADR 0134 D5, D10; B785): what a Paper server with the game's
 * plugin does beyond its data pack. Five settings, all optional and off when absent: the game's
 * `on_paper` (`protect_blocks`, `no_death_screen`, `fresh_world`), the `hearts` mechanic's
 * (`real_time_ban`) and each `shop`'s and the `kit_choice` mechanic's (`chest_menu`).
 *
 * When at least one is on, the game writes one more file, `msm/<ns>/paper/<path>.json` on the
 * `msm` layer (`paperFilePath` of `@msm/core` names the same path, and `isPaperOnlyFile` there
 * tells it apart). Nothing else changes: the data pack's files are byte for byte the same with
 * the settings on or off, and every exporter but the Paper one (B786) leaves the file out, so the
 * game still plays without mods. The Paper runtime (B784) reads it to act without reading the
 * pack. Its shape, format 1 (every key sorted when written; a section is there only when its
 * setting is on):
 *
 * ```text
 * {
 *   "format": 1,
 *   "game": "<ns>:<path>",
 *   "name": "<the game's name>",
 *   "dimension": "<the dimension of the game's places>",
 *   "round": {
 *     "objective": "<ns>.msm_game",              // the game's state holders live here
 *     "state": "#<path>.state",                  // 0 waiting, 1 counting down, 2 playing, 3 ending
 *     "states": { "waiting": 0, "countdown": 1, "playing": 2, "ending": 3 },
 *     "tags": { "player", "in", "out", "dead", "watching" },   // entity tags, <ns>.game.<path>.<name>
 *     "hooks": { "<hook>": "#<ns>:msm_games/game/<path>/<hook>", ... }  // the round's function tags
 *   },
 *   "lobby": { "spawn": [x, y, z] },             // when the game has a lobby
 *   "protect_blocks": {                          // protect_blocks
 *     "break": [Box, ...],                       // where a block may be broken
 *     "place": [Box, ...],                       // where a block may be placed (and broken again)
 *     "plot_objective": "<ns>.msm_plot"          // with plots: each builder's plot number
 *   },
 *   "no_death_screen": true,                     // no_death_screen
 *   "fresh_world": true,                         // fresh_world
 *   "real_time_ban": {                           // hearts' real_time_ban, with at_zero kept_out
 *     "seconds": <kept_out_seconds>,
 *     "tag": "<ns>.game.<path>.kept_out",        // the data pack tags a player it keeps out
 *     "until": "<ns>.msm_out_until",             // the game time the data pack lets them back at
 *     "back": "<ns>:msm_games/game/<path>/hearts/return"  // run as the player to let them back
 *   },
 *   "chest_menus": [Menu, ...]                   // each shop and the kit choice with chest_menu
 * }
 * ```
 *
 * A `Box` is `{ "what", "min", "max" }`, both corners included, in the game's dimension: `what`
 * is `floor`, `mine` (with its `name`), `plot` (with its number `plot`: only the builder whose
 * plot score is that number), `bed` (a team base's bed foot, with the plain `team` name: either
 * half of the bed) or `play_area`. A box whose area the project lacks is left out.
 *
 * A `Menu` is a shop, `{ "what": "shop", "shop": <its index>, "name", "at", "team"?, "trigger":
 * "<ns>.msm_shop", "offers": [{ "value", "cost", "cost_b"?, "gives" }] }` (`value` is what the
 * dialog's button sets the trigger to; a stack is `{ "item", "count", "components"? }`), or the
 * kit choice, `{ "what": "kit_choice", "trigger": "<ns>.msm_kit", "kept": "<ns>.msm_kit_kept",
 * "kits": [{ "value", "kit", "name", "icon", "give" }], "default_kit"? }`. Setting the trigger to
 * `value` as the player does what the dialog's button does.
 */
import type {
  Element,
  ElementPatch,
  Json,
  JsonObject,
  OutputFile,
  ProjectExpander,
} from '@msm/plugin-api';
import { kindIfShared } from '../kind-if-shared';
import { bool, dataOf, isRecord, teamName } from '../shared-functions';
import { readFloor } from './mechanics/floor';
import { readHearts } from './mechanics/hearts';
import type { GameLoweringContext } from './mechanics/index';
import { mechanicObjective } from './mechanics/kill-pair';
import { kitKeptObjective, kitTrigger, readKitChoice } from './mechanics/kit-choice';
import { readMines } from './mechanics/mines';
import { plotInside, plotObjective, plotsOf } from './mechanics/plots';
import { offerNumber, readShops, shopTrigger } from './mechanics/shop';
import { readTeamBases } from './mechanics/team-base';
import { GAME_STATES, type GameHook, gameNames, kitGiveFunction, readGame } from './names';

/** The format of the Paper settings file. */
export const PAPER_SETTINGS_FORMAT = 1;

/** The folder under `msm/<ns>/` of the Paper settings (`PAPER_FOLDER` of `@msm/core`). */
const PAPER_FOLDER = 'paper';

/** The round's hooks the Paper runtime is told of, in the order a round meets them. */
const PAPER_HOOKS: readonly GameHook[] = Object.freeze([
  'lobby',
  'starting',
  'started',
  'player_died',
  'player_respawned',
  'player_out',
  'ended',
  'stopped',
]);

/** The round's entity tags the Paper runtime is told of. */
const PAPER_TAGS = Object.freeze(['player', 'in', 'out', 'dead', 'watching']);

/** The Paper settings of a game, read (each `false` when absent). */
export interface PaperSettings {
  readonly protectBlocks: boolean;
  readonly noDeathScreen: boolean;
  readonly freshWorld: boolean;
  /** The `hearts` mechanic's, whatever its `at_zero` (the validator refuses another). */
  readonly realTimeBan: boolean;
  /** The indexes of the shops with `chest_menu` (of the first `shop` mechanic). */
  readonly chestMenuShops: readonly number[];
  readonly chestMenuKits: boolean;
}

const listOf = (value: Json | undefined): JsonObject[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const onPaper = (value: JsonObject): JsonObject => dataOf(value.on_paper ?? null);

/** The first mechanic of `type` in a game's data, if any (a game has each at most once). */
const mechanicOf = (data: JsonObject, type: string): JsonObject | undefined =>
  listOf(data.mechanics).find((mechanic) => mechanic.type === type);

/** Reads the Paper settings of a game's data. */
export function readPaperSettings(data: JsonObject): PaperSettings {
  const game = onPaper(data);
  const hearts = mechanicOf(data, 'hearts');
  const shop = mechanicOf(data, 'shop');
  const kits = mechanicOf(data, 'kit_choice');
  const chestMenuShops = listOf(shop?.shops).flatMap((one, index) =>
    bool(onPaper(one).chest_menu, false) ? [index] : [],
  );
  return {
    protectBlocks: bool(game.protect_blocks, false),
    noDeathScreen: bool(game.no_death_screen, false),
    freshWorld: bool(game.fresh_world, false),
    realTimeBan: hearts !== undefined && bool(onPaper(hearts).real_time_ban, false),
    chestMenuShops,
    chestMenuKits: kits !== undefined && bool(onPaper(kits).chest_menu, false),
  };
}

/** Whether any Paper setting of a game is on. */
export function hasPaperSettings(settings: PaperSettings): boolean {
  return (
    settings.protectBlocks ||
    settings.noDeathScreen ||
    settings.freshWorld ||
    settings.realTimeBan ||
    settings.chestMenuShops.length > 0 ||
    settings.chestMenuKits
  );
}

type Pos = readonly [number, number, number];

const box = (what: string, min: Pos, max: Pos, extra: JsonObject = {}): JsonObject => ({
  what,
  min: [...min],
  max: [...max],
  ...extra,
});

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n));

/** Where blocks may be broken and placed, for `protect_blocks`. */
function protectSection(data: JsonObject, namespace: string): JsonObject {
  const breaks: JsonObject[] = [];
  const places: JsonObject[] = [];
  const mechanics = listOf(data.mechanics);
  const floor = mechanicOf(data, 'floor');
  if (floor !== undefined) {
    const found = readFloor(floor).box;
    if (found !== undefined) breaks.push(box('floor', found.min, found.max));
  }
  const mines = mechanicOf(data, 'mines');
  if (mines !== undefined) {
    for (const mine of readMines(mines)) {
      if (mine.box !== undefined)
        breaks.push(box('mine', mine.box.min, mine.box.max, { name: mine.name }));
    }
  }
  const bases = mechanicOf(data, 'team_base');
  if (bases !== undefined) {
    for (const base of readTeamBases(bases)) {
      breaks.push(box('bed', base.bed, base.bed, { team: teamName(base.team) }));
    }
  }
  const plots = plotsOf(mechanics);
  if (plots !== undefined) {
    for (let k = 1; k <= plots.count; k++) {
      const inside = plotInside(plots, k);
      const plot = box('plot', inside.min, inside.max, { plot: k });
      breaks.push(plot);
      places.push(plot);
    }
  }
  const play = onPaper(data);
  if (isPos(play.play_from) && isPos(play.play_to)) {
    const from = play.play_from;
    const to = play.play_to;
    const min: Pos = [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.min(from[2], to[2])];
    const max: Pos = [Math.max(from[0], to[0]), Math.max(from[1], to[1]), Math.max(from[2], to[2])];
    places.push(box('play_area', min, max));
  }
  return {
    break: breaks,
    place: places,
    ...(plots === undefined ? {} : { plot_objective: plotObjective(namespace) }),
  };
}

const stack = (value: { item: string; count: number; components?: Json }): JsonObject => ({
  item: value.item,
  count: value.count,
  ...(value.components === undefined ? {} : { components: value.components }),
});

/** The shops and the kit choice shown as chest menus. */
function menusSection(data: JsonObject, settings: PaperSettings, element: Element): JsonObject[] {
  const { namespace } = readGame(element);
  const menus: JsonObject[] = [];
  const shop = mechanicOf(data, 'shop');
  if (shop !== undefined && settings.chestMenuShops.length > 0) {
    const shops = readShops(shop);
    for (const index of settings.chestMenuShops) {
      const one = shops[index];
      if (one === undefined || one.way !== 'menu') continue;
      menus.push({
        what: 'shop',
        shop: index,
        name: one.name,
        at: [...one.at],
        ...(one.team === undefined ? {} : { team: teamName(one.team) }),
        trigger: shopTrigger(namespace),
        offers: one.offers.map((offer, j) => ({
          value: offerNumber(index, j),
          cost: stack(offer.cost),
          ...(offer.costB === undefined ? {} : { cost_b: stack(offer.costB) }),
          gives: stack(offer.gives),
        })),
      });
    }
  }
  const kits = mechanicOf(data, 'kit_choice');
  if (kits !== undefined && settings.chestMenuKits) {
    const choice = readKitChoice(kits);
    menus.push({
      what: 'kit_choice',
      trigger: kitTrigger(namespace),
      kept: kitKeptObjective(namespace),
      kits: choice.kits.map((kit, i) => ({
        value: i + 1,
        kit: kit.kit,
        name: kit.name,
        icon: kit.icon,
        give: kitGiveFunction(kit.kit),
      })),
      ...(choice.defaultKit === undefined ? {} : { default_kit: choice.defaultKit }),
    });
  }
  return menus;
}

/**
 * The Paper settings file of a game, or nothing when no Paper setting is on (so a game without
 * them lowers byte for byte as before).
 */
export function paperFiles(context: GameLoweringContext): OutputFile[] {
  const { element } = context;
  const data = dataOf(element.data);
  const settings = readPaperSettings(data);
  if (!hasPaperSettings(settings)) return [];
  const game = readGame(element);
  const names = gameNames(game.namespace, game.path);
  const contents: JsonObject = {
    format: PAPER_SETTINGS_FORMAT,
    game: game.id,
    name: game.name,
    dimension: game.dimension,
    round: {
      objective: names.objective,
      state: names.holder('state'),
      states: { ...GAME_STATES },
      tags: Object.fromEntries(PAPER_TAGS.map((tag) => [tag, names.tag(tag)])),
      hooks: Object.fromEntries(PAPER_HOOKS.map((hook) => [hook, `#${names.fn(hook)}`])),
    },
  };
  if (game.lobby !== undefined) contents.lobby = { spawn: [...game.lobby.spawn] };
  if (settings.protectBlocks) contents.protect_blocks = protectSection(data, game.namespace);
  if (settings.noDeathScreen) contents.no_death_screen = true;
  if (settings.freshWorld) contents.fresh_world = true;
  const hearts = mechanicOf(data, 'hearts');
  if (settings.realTimeBan && hearts !== undefined) {
    const read = readHearts(hearts);
    if (read.atZero === 'kept_out') {
      contents.real_time_ban = {
        seconds: read.keptOutSeconds,
        tag: names.tag('kept_out'),
        until: mechanicObjective(game.namespace, 'out_until'),
        back: names.fn('hearts/return'),
      };
    }
  }
  const menus = menusSection(data, settings, element);
  if (menus.length > 0) contents.chest_menus = menus;
  return [
    {
      path: `msm/${game.namespace}/${PAPER_FOLDER}/${game.path}.json`,
      contents,
      layer: 'msm',
    },
  ];
}

/**
 * The project expander that gives a game with `protect_blocks` its play area's corners
 * (`on_paper.play_from` and `on_paper.play_to`) on the copy that is lowered, as
 * `floorAreaExpander` does for the floor: a kind lowers one element at a time and cannot read the
 * area itself. A game without `protect_blocks`, with both corners already, with no `play_area` or
 * whose area the project lacks is left as it is, so a game without Paper settings is unchanged.
 */
export const paperAreaExpander: ProjectExpander = {
  id: 'msm.games.paper-area',
  kinds: ['msm:game', 'msm:area'],
  expand: ({ elements }) => ({ patches: paperAreaPatches(elements), problems: [] }),
};

/** The patches of {@link paperAreaExpander}. */
export function paperAreaPatches(elements: readonly Element[]): ElementPatch[] {
  const areas = new Map<string, JsonObject>(
    elements.filter((one) => one.kind === 'msm:area').map((one) => [one.id, dataOf(one.data)]),
  );
  const patches: ElementPatch[] = [];
  const kindOf = kindIfShared(elements);
  for (const game of elements.filter((one) => one.kind === 'msm:game')) {
    const data = dataOf(game.data);
    const paper = data.on_paper;
    if (!isRecord(paper) || paper.protect_blocks !== true) continue;
    if (isPos(paper.play_from) && isPos(paper.play_to)) continue;
    const id = dataOf(data.round ?? null).play_area;
    const area = typeof id === 'string' ? areas.get(id) : undefined;
    if (area === undefined || !isPos(area.from) || !isPos(area.to)) continue;
    const origin = { elementId: game.id, ...kindOf(game), pointer: '/round/play_area' };
    for (const [corner, from] of [
      ['play_from', 'from'],
      ['play_to', 'to'],
    ] as const) {
      patches.push({
        elementId: game.id,
        ...kindOf(game),
        path: ['on_paper', corner],
        value: area[from] as Json,
        origin,
      });
    }
  }
  return patches;
}
