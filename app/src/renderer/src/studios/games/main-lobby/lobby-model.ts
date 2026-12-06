/**
 * The Main lobby Studio's model (B889, ADR 0132 D10): its words (the four ways players choose, what
 * happens after a round) and the lobby's scene from above, read from the project as it is now so
 * the view follows an edit at once: the test area's 48 blocks around the spawn and the pads, the
 * building's floor, every area inside it (a pad can be picked from them) and each listed game's pad.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { mainLobbyOf, type WorldBox, type WorldPos } from '../../../gamehub/rounds/facts';
import { lobbyCorner } from '../../../gamehub/rounds/main-lobby';
import { isObject, objectOf, textOf } from '../games-model';

/** How players choose, in the schema's order. */
export const CHOOSE_WAYS = ['walk', 'menu', 'vote', 'in_order'] as const;

/** A way of choosing. */
export type ChooseWayName = (typeof CHOOSE_WAYS)[number];

/** Each way's label. */
export const CHOOSE_LABELS: Readonly<Record<ChooseWayName, string>> = Object.freeze({
  walk: 'Walk onto a pad',
  menu: 'Pick from a menu',
  vote: 'Vote',
  in_order: 'Take turns',
});

/** Each way in a plain sentence. */
export const CHOOSE_WORDS: Readonly<Record<ChooseWayName, string>> = Object.freeze({
  walk: 'Each game has a pad on the floor. Players walk onto the one they want; after 10 seconds the pad with the most players starts its game.',
  menu: 'Players keep an item in their hotbar. Using it opens a menu with a button for each game; the first game picked starts.',
  vote: 'A menu opens for everyone with a button for each game. When the time is up, the game with the most votes starts.',
  in_order:
    'Nobody chooses: the games take turns in the order of the list, the first one starting when players arrive.',
});

/** What happens after a round, in the schema's order. */
export const AFTER_ROUND = ['back_here', 'next_in_order'] as const;

/** Each choice's label. */
export const AFTER_LABELS: Readonly<Record<(typeof AFTER_ROUND)[number], string>> = Object.freeze({
  back_here: 'Everyone comes back here to choose again',
  next_in_order: 'The next game in the list starts at once',
});

/** The menu item's defaults (the lowering's when there is none). */
export const MENU_ITEM_DEFAULT = Object.freeze({ name: 'Choose a game', slot: 8 });

/** How long a vote lasts when the main lobby does not say (seconds). */
export const VOTE_SECONDS_DEFAULT = 30;

/** The pad size a new pad gets (blocks across). */
export const NEW_PAD_SIZE = 3;

/** The scene's size in blocks (the test area's). */
export const SCENE = 48;

/** An area drawn in the scene. */
export interface SceneArea {
  readonly id: string;
  readonly name: string;
  readonly box: WorldBox;
  /** The listed game (from 0) whose pad it is, or -1. */
  readonly padOf: number;
}

/** The lobby's scene from above. */
export interface LobbyScene {
  /** The test area's corner (world x and z of the scene's top left). */
  readonly corner: { readonly x: number; readonly z: number };
  readonly spawn: WorldPos | undefined;
  /** The building's floor, when it has one whose size is known. */
  readonly building: WorldBox | undefined;
  readonly areas: readonly SceneArea[];
}

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((one) => typeof one === 'number');

const allOf = (project: Project): Element[] =>
  project.namespaces.flatMap((one) => one.elements as Element[]);

/** The main lobby's listed games, as its data holds them. */
export function listedOf(
  lobby: Element,
): { game: string; name: string; icon: string; pad: string }[] {
  const games = objectOf(lobby.data).games;
  return (Array.isArray(games) ? games : []).filter(isObject).map((one) => ({
    game: textOf(one.game),
    name: textOf(one.name),
    icon: textOf(one.icon),
    pad: textOf(one.pad),
  }));
}

/** Whether two boxes of x and z overlap. */
const overlaps = (box: WorldBox, left: number, top: number): boolean => {
  const minX = Math.min(box.from[0], box.to[0]);
  const maxX = Math.max(box.from[0], box.to[0]);
  const minZ = Math.min(box.from[2], box.to[2]);
  const maxZ = Math.max(box.from[2], box.to[2]);
  return maxX >= left && minX < left + SCENE && maxZ >= top && minZ < top + SCENE;
};

/** The scene of `lobby` in `project`; see the module comment. */
export function lobbySceneOf(project: Project, lobby: Element): LobbyScene {
  const all = allOf(project);
  const data = objectOf(lobby.data);
  const spawn = isPos(data.spawn) ? (data.spawn as WorldPos) : undefined;
  const facts = mainLobbyOf(all);
  const corner =
    facts !== undefined && spawn !== undefined
      ? lobbyCorner(facts, spawn)
      : { x: (spawn?.[0] ?? 0) - SCENE / 2, z: (spawn?.[2] ?? 0) - SCENE / 2 };
  const building = objectOf(data.building);
  let buildingBox: WorldBox | undefined;
  if (isPos(building.at)) {
    const template = all.find((one) => one.id === textOf(building.structure));
    const size = objectOf(template?.data).size;
    if (isPos(size)) {
      const at = building.at as WorldPos;
      buildingBox = {
        from: at,
        to: [at[0] + size[0] - 1, at[1] + size[1] - 1, at[2] + size[2] - 1],
      };
    }
  }
  const pads = listedOf(lobby).map((one) => one.pad);
  const areas: SceneArea[] = [];
  for (const one of all) {
    if (one.kind !== 'msm:area') continue;
    const area = objectOf(one.data);
    if (!isPos(area.from) || !isPos(area.to)) continue;
    const box: WorldBox = { from: area.from as WorldPos, to: area.to as WorldPos };
    const padOf = pads.indexOf(one.id);
    if (padOf < 0 && !overlaps(box, corner.x, corner.z)) continue;
    // A big area (an arena) is left out unless it is a pad: the scene is for the lobby.
    const across = Math.abs(box.to[0] - box.from[0]) + 1;
    if (padOf < 0 && across > SCENE / 2) continue;
    areas.push({ id: one.id, name: textOf(area.name) || one.id, box, padOf });
  }
  return { corner: { x: corner.x, z: corner.z }, spawn, building: buildingBox, areas };
}

/** The area under world `x`, `z` (the smallest first), or `undefined`. */
export function areaAt(scene: LobbyScene, x: number, z: number): SceneArea | undefined {
  const inside = scene.areas.filter((one) => {
    const { from, to } = one.box;
    return (
      x >= Math.min(from[0], to[0]) &&
      x <= Math.max(from[0], to[0]) &&
      z >= Math.min(from[2], to[2]) &&
      z <= Math.max(from[2], to[2])
    );
  });
  const size = (one: SceneArea) =>
    (Math.abs(one.box.to[0] - one.box.from[0]) + 1) *
    (Math.abs(one.box.to[2] - one.box.from[2]) + 1);
  return inside.sort((a, b) => size(a) - size(b))[0];
}

/** A pad's box moved so its corner is at `x`, `z`, its size and height kept. */
export function movedBox(box: WorldBox, x: number, z: number): { from: Json; to: Json } {
  const minX = Math.min(box.from[0], box.to[0]);
  const minZ = Math.min(box.from[2], box.to[2]);
  const dx = x - minX;
  const dz = z - minZ;
  return {
    from: [box.from[0] + dx, box.from[1], box.from[2] + dz],
    to: [box.to[0] + dx, box.to[1], box.to[2] + dz],
  };
}
