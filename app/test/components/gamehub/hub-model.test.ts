/**
 * The Game and map Studio's model (B730): the nine tabs in the mock-up's order, and what each
 * list tab lists for three example mods and an empty one, all in plain words.
 */
import { describe, expect, it } from 'vitest';
import { forbiddenIn } from '../../../src/renderer/src/components/ai/ai-words';
import {
  durationWords,
  gameOf,
  HUB_COMING,
  HUB_LIST_TABS,
  HUB_TABS,
  type HubGroup,
  type HubListTabId,
  hubGroups,
  isHubTabId,
  itemShowing,
  placeWords,
} from '../../../src/renderer/src/gamehub/hub-model';
import { HUB_TAB_IDS } from '../../../src/renderer/src/gamehub/hub-store';
import { BED_BATTLE, EMPTY, HUNT, SPLEEF } from './hub-fixtures';

/** Each group as `title: name (detail), …` or `title: (empty)`. */
const outline = (groups: readonly HubGroup[]): string[] =>
  groups.map((group) =>
    group.items.length === 0
      ? `${group.title}: (empty)`
      : `${group.title}: ${group.items
          .map((item) => (item.detail === undefined ? item.name : `${item.name} (${item.detail})`))
          .join(', ')}`,
  );

describe('the tabs', () => {
  it('are the mock-up’s nine, in its order', () => {
    expect(HUB_TABS.map((tab) => tab.label)).toEqual([
      'Game',
      'Teams and players',
      'Timers and scores',
      'Areas',
      'Command blocks',
      'Map',
      'Story',
      'Lobby',
      'Test and share',
    ]);
  });

  it('match the store’s list of ids', () => {
    expect(HUB_TABS.map((tab) => tab.id)).toEqual([...HUB_TAB_IDS]);
    expect(isHubTabId('areas')).toBe(true);
    expect(isHubTabId('shop')).toBe(false);
  });

  it('each have a why and New here? in plain words; the two still to come say so', () => {
    for (const tab of HUB_TABS) {
      expect(tab.why.length, tab.id).toBeGreaterThan(10);
      expect(tab.newHere.length, tab.id).toBeGreaterThan(10);
      expect(forbiddenIn(`${tab.why} ${tab.newHere}`), tab.id).toEqual([]);
    }
    // B743 built the Command blocks tab and B742 listed the story: nothing is coming.
    expect(Object.keys(HUB_COMING).sort()).toEqual([]);
    for (const words of Object.values(HUB_COMING)) {
      expect(words).toMatch(/is coming\. Until then,/);
      expect(forbiddenIn(words ?? '')).toEqual([]);
    }
  });
});

describe('what each list tab lists', () => {
  it('a Bed Wars-style mod', () => {
    expect(gameOf(BED_BATTLE)?.id).toBe('demo:beds');
    expect(outline(hubGroups(BED_BATTLE, 'teams'))).toEqual([
      'Teams: Blue (Has a base with a bed), Red (Has a base with a bed)',
      'Roles: (empty)',
      'Kits: Base kit (Given when a round starts)',
    ]);
    expect(outline(hubGroups(BED_BATTLE, 'timers'))).toEqual([
      'Timers: (empty)',
      'Scores: (empty)',
    ]);
    expect(outline(hubGroups(BED_BATTLE, 'areas'))).toEqual([
      'Areas: Arena (Where a round is played), Lobby box (The lobby)',
      'Places in the game: Where players wait (x 4, y 121, z 4), Red’s bed (x 30, y 64, z 0), ' +
        'Red’s respawn (x 30, y 65, z 3), Blue’s bed (x -30, y 64, z 0), ' +
        'Blue’s respawn (x -30, y 65, z 3), Iron ingot generator (x 0, y 64, z 0), ' +
        'Red shop (x 28, y 65, z 4), The border’s centre (x 0, z 0)',
    ]);
    const roles = hubGroups(BED_BATTLE, 'teams')[1];
    expect(roles?.empty).toBe('No roles: every player plays the same part.');
    expect(roles?.make).toEqual({
      type: 'in-game',
      gameId: 'demo:beds',
      pointer: '/roles',
      label: 'Add a role',
    });
  });

  it('a hunt, with things in two namespaces', () => {
    expect(outline(hubGroups(HUNT, 'teams'))).toEqual([
      'Teams: (empty)',
      'Roles: Runner (1 player), Hunters (Everyone else)',
      'Kits: (empty)',
    ]);
    expect(outline(hubGroups(HUNT, 'timers'))).toEqual([
      'Timers: Hunt clock (Ends the round)',
      'Scores: Kills (Shown at the side)',
    ]);
    expect(outline(hubGroups(HUNT, 'areas'))).toEqual([
      'Areas: (empty)',
      'Places in the game: (empty)',
    ]);
    expect(outline(hubGroups(HUNT, 'command-blocks'))).toEqual([
      'Command chains: (empty)',
      'Functions: Announce',
    ]);
    const [runner] = hubGroups(HUNT, 'teams')[1]?.items ?? [];
    expect(runner).toMatchObject({ elementId: 'demo:hunt', pointer: '/roles/0' });
  });

  it('a Spleef game', () => {
    expect(outline(hubGroups(SPLEEF, 'teams'))).toEqual([
      'Teams: (empty)',
      'Roles: (empty)',
      'Kits: Shovel (Given when a round starts)',
    ]);
    expect(outline(hubGroups(SPLEEF, 'areas'))).toEqual([
      'Areas: Floor (The floor players break)',
      'Places in the game: (empty)',
    ]);
    expect(outline(hubGroups(SPLEEF, 'story'))).toEqual([
      'Stories: (empty)',
      'Goals: First win',
      'Dialogs: Welcome',
    ]);
  });

  it('an empty mod, and no mod', () => {
    for (const project of [EMPTY, null]) {
      expect(gameOf(project)).toBeNull();
      const teams = hubGroups(project, 'teams');
      expect(teams.map((group) => group.items.length)).toEqual([0, 0, 0]);
      expect(teams[1]?.empty).toBe(
        'Roles belong to a game. Pick a game type on the Game tab first.',
      );
      expect(teams[1]?.make).toBeNull();
      expect(teams.map((group) => group.make?.label ?? null)).toEqual([
        'Make a new team',
        null,
        'Make a new kit',
      ]);
      expect(hubGroups(project, 'areas')[1]?.empty).toBe(
        'Places belong to a game. Pick a game type on the Game tab first.',
      );
    }
  });

  it('makes each kind of thing from its own group', () => {
    const kinds = (tab: HubListTabId) =>
      hubGroups(EMPTY, tab).map((group) =>
        group.make?.type === 'kind' ? group.make.kind : group.make,
      );
    expect(kinds('teams')).toEqual(['msm:team', null, 'msm:kit']);
    expect(kinds('timers')).toEqual(['msm:timer', 'msm:objective']);
    expect(kinds('areas')).toEqual(['msm:area', null]);
    expect(kinds('command-blocks')).toEqual([null, 'minecraft:function']);
    expect(kinds('story')).toEqual(['msm:story', 'minecraft:advancement', 'minecraft:dialog']);
  });

  it('says everything in plain words', () => {
    for (const project of [BED_BATTLE, HUNT, SPLEEF, EMPTY]) {
      for (const tab of HUB_LIST_TABS) {
        for (const group of hubGroups(project, tab)) {
          const words = [
            group.title,
            group.empty,
            group.make?.label ?? '',
            ...group.items.flatMap((item) => [item.name, item.detail ?? '']),
          ];
          expect(words.flatMap(forbiddenIn), `${project.name} ${tab} ${group.id}`).toEqual([]);
        }
      }
    }
  });
});

describe('the item a selection shows', () => {
  const areas = hubGroups(BED_BATTLE, 'areas');

  it('is the thing itself, or the game’s closest field', () => {
    expect(itemShowing(areas, 'demo:arena', null)?.name).toBe('Arena');
    expect(itemShowing(areas, 'demo:beds', '/mechanics/0/bases/1/bed')?.name).toBe('Blue’s bed');
    expect(itemShowing(areas, 'demo:beds', '/mechanics/0/bases/1/bed/0')?.name).toBe('Blue’s bed');
    expect(itemShowing(areas, 'demo:beds', null)).toBeUndefined();
    expect(itemShowing(areas, 'demo:red', null)).toBeUndefined();
    expect(itemShowing(areas, null, null)).toBeUndefined();
  });
});

describe('words', () => {
  it('places and lengths of time', () => {
    expect(placeWords([1, -2, 3])).toBe('x 1, y -2, z 3');
    expect(placeWords([1, 2])).toBeUndefined();
    expect(durationWords(1)).toBe('1 second');
    expect(durationWords(90)).toBe('90 seconds');
    expect(durationWords(120)).toBe('2 minutes');
    expect(durationWords(3600)).toBe('1 hour');
  });
});
