/**
 * Try it's main lobby visit in the right place (B903; ADR 0132 batch 3's open follow-up): the
 * test area is moved round the main lobby (its spawn, its pads and its building) before the
 * practice players arrive, as the Main lobby Studio's live view does, and the building is placed
 * there, so the visit is watched on the main lobby itself rather than on empty sky.
 *
 * A building bigger than the test area is placed as far as it fits, round the spawn and the pads;
 * the simulation then says once, in plain words, which part of it is left out and why
 * (`GamesArea.placeTemplate`).
 *
 * @packageDocumentation
 */

import type { LocalWorldSource } from '@msm/sim';
import type { lobbyFocus } from '../../gamehub/rounds/main-lobby';
import { cornerFor, ROOM_BELOW } from '../../gamehub/rounds/run';

type WorldPos = readonly [number, number, number];

/** What {@link fitMainLobby} reads of a main lobby: its spawn, its pads and its building. */
export interface MainLobbyPlace {
  readonly spawn: WorldPos;
  readonly pads: readonly { readonly from: WorldPos; readonly to: WorldPos }[];
  readonly building?: { readonly structure: string; readonly at: WorldPos };
}

const isPos = (value: unknown): value is WorldPos =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((part) => typeof part === 'number' && Number.isFinite(part));

/** The building a main lobby's data names (`building: { structure, at }`), when it has one. */
export function mainLobbyBuilding(data: unknown): MainLobbyPlace['building'] {
  const building = (data as { building?: unknown } | null)?.building;
  if (building === null || typeof building !== 'object') return undefined;
  const { structure, at } = building as { structure?: unknown; at?: unknown };
  return typeof structure === 'string' && isPos(at) ? { structure, at } : undefined;
}

/**
 * The test area's corner for a visit: round the spawn, the pads and the building when all of them
 * fit an area of `size`, else round the spawn and the pads (`lobbyCorner`'s), the building then
 * cut where it does not fit.
 */
export function visitCorner(
  place: MainLobbyPlace,
  buildingSize: WorldPos | undefined,
  size: { readonly x: number; readonly y: number; readonly z: number },
): { readonly x: number; readonly y: number; readonly z: number } {
  const focus: WorldPos[] = [place.spawn, ...place.pads.flatMap((pad) => [pad.from, pad.to])];
  if (place.building === undefined || buildingSize === undefined) return cornerFor(focus);
  const [bx, by, bz] = place.building.at;
  const [sx, sy, sz] = buildingSize;
  const all: WorldPos[] = [...focus, [bx, by, bz], [bx + sx - 1, by + sy - 1, bz + sz - 1]];
  const span = (axis: 0 | 1 | 2): number =>
    Math.max(...all.map((one) => one[axis])) - Math.min(...all.map((one) => one[axis])) + 1;
  const fits = span(0) <= size.x && span(2) <= size.z && span(1) + ROOM_BELOW <= size.y;
  return cornerFor(fits ? all : focus);
}

/**
 * Moves the test area round the main lobby and places its building there (B903). Call before the
 * visit's players arrive. Returns the corner set.
 */
export function fitMainLobby(
  source: LocalWorldSource,
  place: MainLobbyPlace,
): { readonly x: number; readonly y: number; readonly z: number } {
  const template =
    place.building === undefined
      ? undefined
      : source.games.project.templates.get(place.building.structure);
  const corner = visitCorner(place, template?.size, {
    x: source.world.sizeX,
    y: source.world.sizeY,
    z: source.world.sizeZ,
  });
  source.functions.state.corner = corner;
  if (place.building !== undefined && template !== undefined) {
    const [x, y, z] = place.building.at;
    source.functions.runLine(`place template ${place.building.structure} ${x} ${y} ${z}`, {
      quiet: true,
    });
  }
  return corner;
}

/** The spawn and pads of a visit, as `lobbyFocus` reads them, with the building of `data`. */
export function mainLobbyPlace(
  lobby: Parameters<typeof lobbyFocus>[0],
  spawn: WorldPos,
  data: unknown,
): MainLobbyPlace {
  const building = mainLobbyBuilding(data);
  return {
    spawn,
    pads: lobby.games.flatMap((one) => (one.pad === undefined ? [] : [one.pad])),
    ...(building === undefined ? {} : { building }),
  };
}
