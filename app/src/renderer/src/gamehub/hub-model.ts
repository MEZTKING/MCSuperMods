/**
 * The Game and map Studio's model (ADR 0132; plan `docs/PLAN-game-studio.md` section 12): its
 * nine tabs in the approved mock-up's order, each tab's words (its why line and **New here?**),
 * and what each list tab shows for a mod (B730): the mod's own things of the tab's kinds, and
 * the parts of the mod's game that live inside the game itself (its roles and its named places).
 *
 * Pure: no React, no session, no Studio. Kinds are named by id here, as the Studio registry
 * names them; the hub never imports a Studio or the games plugin's internals (only its public
 * `STORY_KIND_LISTED`: the Story tab lists the mod's stories once the kind is listed, B741; and
 * `MAIN_LOBBY_KIND_LISTED`: the Lobby tab becomes a list with the mod's main lobbies first once
 * that kind is listed, B881).
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { MAIN_LOBBY_KIND_LISTED, STORY_KIND_LISTED } from '@msm/plugin-games';
import { displayNameOf, wordsOfId } from '../session/plain-problems';
// B743 (the Command blocks tab): the mod's command chains.
import { CHAINS_GROUP_TITLE, chainDetail, STRUCTURE_TEMPLATE_KIND } from './command-blocks-model';

/** A tab of the hub. */
export type HubTabId =
  | 'game'
  | 'teams'
  | 'timers'
  | 'areas'
  | 'command-blocks'
  | 'map'
  | 'story'
  | 'lobby'
  | 'test-share';

/** One tab: its id, its label, its one-line why and its **New here?** words. */
export interface HubTab {
  readonly id: HubTabId;
  readonly label: string;
  /** What the tab is for, in one line. */
  readonly why: string;
  /** The **New here?** tip: what a first game needs here. */
  readonly newHere: string;
}

/** The nine tabs, in the mock-up's order. */
export const HUB_TABS: readonly HubTab[] = Object.freeze([
  {
    id: 'game',
    label: 'Game',
    why: 'How a round starts, how it is won and what makes your game different.',
    newHere:
      'Pick a game type to start from a working game, then change any part of it. Try it plays a round at once.',
  },
  {
    id: 'teams',
    label: 'Teams and players',
    why: 'Who plays together, the parts players are dealt and the gear they get.',
    newHere:
      'Many games need no teams at all. Add teams for games played side against side, roles for games where players have different jobs, and kits for the gear everyone starts with.',
  },
  {
    id: 'timers',
    label: 'Timers and scores',
    why: 'Clocks that count down a round and numbers that keep score.',
    newHere:
      'A timer can end a round or start the next part of it. A score counts something for each player or team, such as kills or points.',
  },
  {
    id: 'areas',
    label: 'Areas',
    why: 'The boxes of your world the game cares about, and the places its parts stand.',
    newHere:
      'An area is a box in the world, such as an arena or a lobby, and can be put back as it was after each round. Places such as a team’s bed are set in the game itself.',
  },
  {
    id: 'command-blocks',
    label: 'Command blocks',
    why: 'Commands that run in your world, made in plain words.',
    newHere:
      'A function is a list of commands, one per line, that your game can run at any time. It does everything a chain of command blocks does and is easier to change.',
  },
  {
    id: 'map',
    label: 'Map',
    why: 'Everything that turns your game into a map others can download and play.',
    newHere: 'Work down the steps; each one opens the part of your mod it needs.',
  },
  {
    id: 'story',
    label: 'Story',
    why: 'A story told in steps: talk to someone, go somewhere, find something.',
    newHere: STORY_KIND_LISTED
      ? 'A story is a list of steps players finish in order, shown in its own tab of the advancements screen. Goals and dialogs can add to it.'
      : 'Goals show in the game’s own advancements screen, and dialogs show a message with buttons. Together they can tell a story today.',
  },
  {
    id: 'lobby',
    label: 'Lobby',
    why: 'Where players wait before a round, and how they are put into teams.',
    newHere: 'A lobby is optional: without one, a round starts where players stand.',
  },
  {
    id: 'test-share',
    label: 'Test and share',
    why: 'Play your game here or in Minecraft, then share it.',
    newHere: 'Try it plays your game in the app at once. Play my game opens it in Minecraft.',
  },
]);

/** The tab of `id`. */
export function hubTab(id: HubTabId): HubTab {
  return HUB_TABS.find((tab) => tab.id === id) ?? (HUB_TABS[0] as HubTab);
}

/** Whether `value` names a tab (a stored tab may be from an older app). */
export function isHubTabId(value: unknown): value is HubTabId {
  return typeof value === 'string' && HUB_TABS.some((tab) => tab.id === value);
}

/**
 * The tabs built as a list of the mod's things beside the chosen thing's Studio. The Lobby tab is
 * one only once `msm:main_lobby` is listed (B881 names it; B889 shows it as a list).
 */
export type HubListTabId = 'teams' | 'timers' | 'areas' | 'command-blocks' | 'story' | 'lobby';

/** The list tabs. */
export const HUB_LIST_TABS: readonly HubListTabId[] = Object.freeze([
  'teams',
  'timers',
  'areas',
  'command-blocks',
  'story',
  ...(MAIN_LOBBY_KIND_LISTED ? (['lobby'] as const) : []),
]);

/** Whether `tab` is a list tab. */
export function isHubListTab(tab: HubTabId): tab is HubListTabId {
  return (HUB_LIST_TABS as readonly string[]).includes(tab);
}

/**
 * The tabs not built yet in this batch: what is coming, in one sentence, and what works today
 * instead (the list below it).
 */
export const HUB_COMING: Readonly<Partial<Record<HubTabId, string>>> = Object.freeze({
  // B743 built the Command blocks tab: nothing is coming there any more.
  // Until the story's kind is listed (B742); then the tab's why says what it is for.
  ...(STORY_KIND_LISTED
    ? {}
    : {
        story:
          'Telling a story in steps is coming. Until then, goals and dialogs tell one: a goal can show a dialog and give a reward when it is reached.',
      }),
});

/** The kinds the hub lists, by id (as the Studio registry names them). */
export const HUB_KINDS = Object.freeze({
  game: 'msm:game',
  team: 'msm:team',
  kit: 'msm:kit',
  timer: 'msm:timer',
  objective: 'msm:objective',
  area: 'msm:area',
  function: 'minecraft:function',
  advancement: 'minecraft:advancement',
  dialog: 'minecraft:dialog',
  story: 'msm:story',
  mainLobby: 'msm:main_lobby',
} as const);

/** One thing in a list: a thing of the mod, or a part inside the mod's game. */
export interface HubItem {
  /** Unique within the tab: the thing's id, or `<game id>#<pointer>` for a part of the game. */
  readonly key: string;
  /** The name shown. */
  readonly name: string;
  /** A short second line in plain words, if any. */
  readonly detail?: string;
  /** The thing whose Studio shows it (the game itself for a role or a place). */
  readonly elementId: string;
  /** The field to go to inside it (a role or a place of the game), or `null`. */
  readonly pointer: string | null;
}

/** What a group's **Make a new one** does. */
export type HubMake =
  /** Opens the new-thing dialog on this kind. */
  | { readonly type: 'kind'; readonly kind: string; readonly label: string }
  /** Opens the game at a field, where the Game Studio adds one (roles). */
  | {
      readonly type: 'in-game';
      readonly gameId: string;
      readonly pointer: string;
      readonly label: string;
    };

/** One group of a list tab, such as the mod's teams. */
export interface HubGroup {
  readonly id: string;
  readonly title: string;
  readonly items: readonly HubItem[];
  /** The empty state, in plain words. */
  readonly empty: string;
  /** **Make a new one**, or `null` when nothing can be made here (a place needs a game). */
  readonly make: HubMake | null;
}

type JsonObject = { readonly [key: string]: Json };

const asObject = (value: Json | undefined): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;

const asArray = (value: Json | undefined): readonly Json[] => (Array.isArray(value) ? value : []);

const asString = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

const asNumber = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Every thing of the mod, in its namespaces' order. */
function elementsOf(project: Project | null): readonly Element[] {
  return project === null ? [] : project.namespaces.flatMap((namespace) => namespace.elements);
}

/** The mod's things of `kind`, by name. */
function elementsOfKind(project: Project | null, kind: string): Element[] {
  return elementsOf(project)
    .filter((element) => element.kind === kind)
    .sort(
      (a, b) =>
        displayNameOf(a).localeCompare(displayNameOf(b), 'en') || a.id.localeCompare(b.id, 'en'),
    );
}

/** The mod's first game, or `null` (the one the hub shows when none is chosen). */
export function gameOf(project: Project | null): Element | null {
  return elementsOf(project).find((element) => element.kind === HUB_KINDS.game) ?? null;
}

/** The mod's games in its namespaces' order (B889: a mod may hold several, ADR 0132 D10). */
export function gamesOf(project: Project | null): Element[] {
  return elementsOf(project).filter((element) => element.kind === HUB_KINDS.game);
}

/**
 * The game the hub shows (B889): the chosen one while the mod still has it, else the mod's first
 * game, else `null`. With one game nothing is chosen and nothing looks different.
 */
export function chosenGameOf(project: Project | null, chosenId: string | null): Element | null {
  const games = gamesOf(project);
  return games.find((game) => game.id === chosenId) ?? games[0] ?? null;
}

/** The mod's main lobby (`msm:main_lobby`, at most one a mod), or `null`. */
export function mainLobbyOf(project: Project | null): Element | null {
  return elementsOf(project).find((element) => element.kind === HUB_KINDS.mainLobby) ?? null;
}

/** The name of the mod's thing `id`, or words made from the id when the mod lacks it. */
function nameOfId(project: Project | null, id: string): string {
  const found = elementsOf(project).find((element) => element.id === id);
  return found === undefined ? wordsOfId(id) : displayNameOf(found);
}

/** "x 1, y 64, z -3" for a block position, or `undefined`. */
export function placeWords(value: Json | undefined): string | undefined {
  const list = asArray(value).map(asNumber);
  if (list.length !== 3 || list.some((part) => part === undefined)) return undefined;
  const [x, y, z] = list as number[];
  return `x ${x}, y ${y}, z ${z}`;
}

/** "2 minutes", "90 seconds", "1 hour". */
export function durationWords(seconds: number): string {
  const unit = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;
  if (seconds >= 3600 && seconds % 3600 === 0) return unit(seconds / 3600, 'hour');
  if (seconds >= 60 && seconds % 60 === 0) return unit(seconds / 60, 'minute');
  return unit(seconds, 'second');
}

/** What the game uses each of the mod's things for, by id (one line each, the first wins). */
function usesOf(game: Element | null): ReadonlyMap<string, string> {
  const uses = new Map<string, string>();
  const note = (id: string | undefined, words: string): void => {
    if (id !== undefined && !uses.has(id)) uses.set(id, words);
  };
  const data = asObject(game?.data);
  if (data === undefined) return uses;
  const round = asObject(data.round);
  note(asString(round?.play_area), 'Where a round is played');
  for (const win of asArray(round?.win).map(asObject)) {
    if (win?.type === 'timer_ends') {
      note(asString(win.timer), 'Ends the round');
      note(asString(win.objective), 'Highest wins when time is up');
    }
    if (win?.type === 'score_target') {
      const target = asNumber(win.target);
      note(
        asString(win.objective),
        target === undefined ? 'Wins the round' : `Reach ${target} to win`,
      );
    }
  }
  note(asString(asObject(data.lobby)?.area), 'The lobby');
  for (const role of asArray(data.roles).map(asObject)) {
    const name = asString(role?.name);
    if (name === undefined) continue;
    note(asString(role?.team), `Team of the ${name.toLowerCase()}`);
    note(asString(role?.kit), `Given to the ${name.toLowerCase()}`);
  }
  for (const mechanic of asArray(data.mechanics).map(asObject)) {
    switch (mechanic?.type) {
      case 'floor':
        note(asString(mechanic.area), 'The floor players break');
        break;
      case 'team_base':
        for (const base of asArray(mechanic.bases).map(asObject)) {
          note(asString(base?.team), 'Has a base with a bed');
        }
        break;
      case 'kit_on':
        note(asString(mechanic.start), 'Given when a round starts');
        note(asString(mechanic.respawn), 'Given at a respawn');
        break;
      default:
        break;
    }
  }
  return uses;
}

/** A thing of the mod as a list item, with what the game uses it for or `detail`. */
function itemOf(element: Element, uses: ReadonlyMap<string, string>, detail?: string): HubItem {
  const words = uses.get(element.id) ?? detail;
  return {
    key: element.id,
    name: displayNameOf(element),
    ...(words === undefined ? {} : { detail: words }),
    elementId: element.id,
    pointer: null,
  };
}

const TEAM_COLOURS: Readonly<Record<string, string>> = Object.freeze({
  dark_aqua: 'Dark aqua',
  dark_blue: 'Dark blue',
  dark_gray: 'Dark grey',
  dark_green: 'Dark green',
  dark_purple: 'Dark purple',
  dark_red: 'Dark red',
  gray: 'Grey',
  light_purple: 'Light purple',
});

/** A team's colour in words ("Red", "Dark grey"). */
function colourWords(value: Json | undefined): string | undefined {
  const colour = asString(value);
  if (colour === undefined) return undefined;
  return TEAM_COLOURS[colour] ?? wordsOfId(colour);
}

/** "1 item", "3 items". */
const countWords = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

function teamDetail(element: Element): string | undefined {
  return colourWords(asObject(element.data)?.colour);
}

function kitDetail(element: Element): string | undefined {
  const data = asObject(element.data);
  if (data === undefined) return undefined;
  const items = asArray(data.items).length + (data.off_hand === undefined ? 0 : 1);
  const armour = Object.keys(asObject(data.armour) ?? {}).length;
  const parts = [items > 0 ? countWords(items, 'item') : null, armour > 0 ? 'armour' : null];
  const text = parts.filter((part) => part !== null).join(' and ');
  return text === '' ? 'Empty' : text.charAt(0).toUpperCase() + text.slice(1);
}

function timerDetail(element: Element): string | undefined {
  const data = asObject(element.data);
  const seconds = asNumber(data?.seconds);
  if (seconds === undefined) return undefined;
  return `${durationWords(seconds)}, counts ${data?.count === 'up' ? 'up' : 'down'}`;
}

function objectiveDetail(element: Element): string | undefined {
  const display = asString(asObject(element.data)?.display);
  if (display === undefined || display === 'none') return 'Not shown';
  if (display === 'sidebar' || display.startsWith('sidebar')) return 'Shown at the side';
  if (display === 'list') return 'Shown in the player list';
  if (display === 'below_name') return 'Shown under names';
  return 'Shown on screen';
}

function areaDetail(element: Element): string | undefined {
  const data = asObject(element.data);
  const from = asArray(data?.from).map(asNumber);
  const to = asArray(data?.to).map(asNumber);
  if (from.length !== 3 || to.length !== 3) return undefined;
  if ([...from, ...to].some((part) => part === undefined)) return undefined;
  const size = [0, 1, 2].map((i) => Math.abs((to[i] as number) - (from[i] as number)) + 1);
  return `${size[0]} by ${size[1]} by ${size[2]} blocks`;
}

/** The game's roles as list items. */
function roleItems(game: Element | null): HubItem[] {
  if (game === null) return [];
  return asArray(asObject(game.data)?.roles).flatMap((value, index) => {
    const role = asObject(value);
    const name = asString(role?.name) ?? asString(role?.id);
    if (role === undefined || name === undefined) return [];
    const count = role.count;
    const detail =
      count === 'rest'
        ? 'Everyone else'
        : typeof count === 'number'
          ? countWords(count, 'player')
          : undefined;
    return [
      {
        key: `${game.id}#/roles/${index}`,
        name,
        ...(detail === undefined ? {} : { detail }),
        elementId: game.id,
        pointer: `/roles/${index}`,
      },
    ];
  });
}

/** The game's named places (the lobby, bases, generators, shops, the border's centre). */
export function placeItems(project: Project | null, game: Element | null): HubItem[] {
  if (game === null) return [];
  const data = asObject(game.data);
  if (data === undefined) return [];
  const out: HubItem[] = [];
  const add = (name: string, pointer: string, value: Json | undefined): void => {
    const detail = placeWords(value);
    out.push({
      key: `${game.id}#${pointer}`,
      name,
      ...(detail === undefined ? {} : { detail }),
      elementId: game.id,
      pointer,
    });
  };
  const lobby = asObject(data.lobby);
  if (lobby !== undefined) add('Where players wait', '/lobby/spawn', lobby.spawn);
  asArray(data.mechanics).forEach((value, m) => {
    const mechanic = asObject(value);
    const at = `/mechanics/${m}`;
    switch (mechanic?.type) {
      case 'team_base':
        asArray(mechanic.bases).forEach((baseValue, b) => {
          const base = asObject(baseValue);
          const team = asString(base?.team);
          const whose = team === undefined ? 'A team’s' : `${nameOfId(project, team)}’s`;
          add(`${whose} bed`, `${at}/bases/${b}/bed`, base?.bed);
          add(`${whose} respawn`, `${at}/bases/${b}/spawn`, base?.spawn);
        });
        break;
      case 'generators':
        asArray(mechanic.generators).forEach((generatorValue, g) => {
          const generator = asObject(generatorValue);
          const item = asString(generator?.item);
          add(
            item === undefined ? 'A generator' : `${wordsOfId(item)} generator`,
            `${at}/generators/${g}/at`,
            generator?.at,
          );
        });
        break;
      case 'shop':
        asArray(mechanic.shops).forEach((shopValue, s) => {
          const shop = asObject(shopValue);
          add(asString(shop?.name) ?? 'A shop', `${at}/shops/${s}/at`, shop?.at);
        });
        break;
      case 'border': {
        const centre = asArray(mechanic.centre).map(asNumber);
        const words =
          centre.length === 2 && centre.every((part) => part !== undefined)
            ? `x ${centre[0]}, z ${centre[1]}`
            : 'x 0, z 0';
        out.push({
          key: `${game.id}#${at}/centre`,
          name: 'The border’s centre',
          detail: words,
          elementId: game.id,
          pointer: `${at}/centre`,
        });
        break;
      }
      default:
        break;
    }
  });
  return out;
}

const makeKind = (kind: string, label: string): HubMake => ({ type: 'kind', kind, label });

/**
 * The groups of list tab `tab` for `project`; the game's own parts (roles, places) are those of
 * `game` (B889: the game chosen in the row of games), by default the mod's first.
 */
export function hubGroups(
  project: Project | null,
  tab: HubListTabId,
  game: Element | null = gameOf(project),
): HubGroup[] {
  const uses = usesOf(game);
  const things = (kind: string, detail: (element: Element) => string | undefined): HubItem[] =>
    elementsOfKind(project, kind).map((element) => itemOf(element, uses, detail(element)));
  switch (tab) {
    case 'teams':
      return [
        {
          id: 'teams',
          title: 'Teams',
          items: things(HUB_KINDS.team, teamDetail),
          empty: 'No teams yet. Players then play each for themselves.',
          make: makeKind(HUB_KINDS.team, 'Make a new team'),
        },
        {
          id: 'roles',
          title: 'Roles',
          items: roleItems(game),
          empty:
            game === null
              ? 'Roles belong to a game. Pick a game type on the Game tab first.'
              : 'No roles: every player plays the same part.',
          make:
            game === null
              ? null
              : { type: 'in-game', gameId: game.id, pointer: '/roles', label: 'Add a role' },
        },
        {
          id: 'kits',
          title: 'Kits',
          items: things(HUB_KINDS.kit, kitDetail),
          empty: 'No kits yet. Players then start with what they have.',
          make: makeKind(HUB_KINDS.kit, 'Make a new kit'),
        },
      ];
    case 'timers':
      return [
        {
          id: 'timers',
          title: 'Timers',
          items: things(HUB_KINDS.timer, timerDetail),
          empty: 'No timers yet. A round then lasts until someone wins.',
          make: makeKind(HUB_KINDS.timer, 'Make a new timer'),
        },
        {
          id: 'scores',
          title: 'Scores',
          items: things(HUB_KINDS.objective, objectiveDetail),
          empty: 'No scores yet. Make one to count kills, points or anything else.',
          make: makeKind(HUB_KINDS.objective, 'Make a new score'),
        },
      ];
    case 'areas':
      return [
        {
          id: 'areas',
          title: 'Areas',
          items: things(HUB_KINDS.area, areaDetail),
          empty: 'No areas yet. Make one for the arena, the lobby or a floor to break.',
          make: makeKind(HUB_KINDS.area, 'Make a new area'),
        },
        {
          id: 'places',
          title: 'Places in the game',
          items: placeItems(project, game),
          empty:
            game === null
              ? 'Places belong to a game. Pick a game type on the Game tab first.'
              : 'This game has no places of its own yet. A lobby, bases, generators and shops add them.',
          make: null,
        },
      ];
    case 'command-blocks':
      // --- B743 (the Command blocks tab): the mod's command chains, then its functions. ---
      return [
        {
          id: 'chains',
          title: CHAINS_GROUP_TITLE,
          items: things(STRUCTURE_TEMPLATE_KIND, chainDetail).filter(
            (item) => item.detail !== undefined,
          ),
          empty: 'No command chains yet. Make a chain above, or try a function first.',
          // Made by the tab's own Make a chain, above the lists.
          make: null,
        },
        {
          id: 'functions',
          title: 'Functions',
          items: things(HUB_KINDS.function, () => undefined),
          empty: 'No functions yet.',
          make: makeKind(HUB_KINDS.function, 'Make a new function'),
        },
      ];
    // --- end of B743's part ---
    case 'story':
      return [
        // The mod's stories first, once the kind is listed (B741; B742 lists it).
        ...(STORY_KIND_LISTED
          ? [
              {
                id: 'stories',
                title: 'Stories',
                items: things(HUB_KINDS.story, () => undefined),
                empty: 'No stories yet.',
                make: makeKind(HUB_KINDS.story, 'Make a new story'),
              },
            ]
          : []),
        {
          id: 'goals',
          title: 'Goals',
          items: things(HUB_KINDS.advancement, () => undefined),
          empty: 'No goals yet.',
          make: makeKind(HUB_KINDS.advancement, 'Make a new goal'),
        },
        {
          id: 'dialogs',
          title: 'Dialogs',
          items: things(HUB_KINDS.dialog, () => undefined),
          empty: 'No dialogs yet.',
          make: makeKind(HUB_KINDS.dialog, 'Make a new dialog'),
        },
      ];
    case 'lobby':
      // Once `msm:main_lobby` is listed (B881 names the groups; B889 shows the tab as a list).
      return [
        {
          id: 'main-lobbies',
          title: 'Main lobbies',
          items: things(HUB_KINDS.mainLobby, () => undefined),
          empty: 'No main lobby yet. Make one to put several games in one mod.',
          make: makeKind(HUB_KINDS.mainLobby, 'Make a main lobby'),
        },
        {
          id: 'game-lobbies',
          title: 'Each game’s lobby',
          items: gameLobbyItems(project),
          empty: 'No game has a lobby of its own yet.',
          make: null,
        },
      ];
  }
}

/** The lobby of each of the mod's games that has one, opened at `/lobby` in its Studio. */
function gameLobbyItems(project: Project | null): HubItem[] {
  return elementsOf(project)
    .filter((element) => element.kind === HUB_KINDS.game)
    .filter((element) => asObject(asObject(element.data as Json)?.lobby) !== undefined)
    .map((element) => ({
      key: `${element.id}#/lobby`,
      name: `${displayNameOf(element)}’s lobby`,
      elementId: element.id,
      pointer: '/lobby',
    }));
}

/** Every item of `groups`, in order. */
export function itemsOf(groups: readonly HubGroup[]): HubItem[] {
  return groups.flatMap((group) => group.items);
}

/** The item of `groups` showing the thing `elementId` at `pointer`: the closest field first. */
export function itemShowing(
  groups: readonly HubGroup[],
  elementId: string | null,
  pointer: string | null,
): HubItem | undefined {
  if (elementId === null) return undefined;
  const candidates = itemsOf(groups).filter((item) => item.elementId === elementId);
  if (pointer !== null) {
    const inside = candidates
      .filter((item) => item.pointer !== null && `${pointer}/`.startsWith(`${item.pointer}/`))
      .sort((a, b) => (b.pointer?.length ?? 0) - (a.pointer?.length ?? 0));
    if (inside[0] !== undefined) return inside[0];
  }
  return candidates.find((item) => item.pointer === null);
}
