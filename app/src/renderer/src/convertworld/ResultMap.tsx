/**
 * The top-down map of a Java result (ADR 0146 D1's live view; B1146): the new world, once it is
 * in a game folder's `saves/`, read through Copy a building's `listWorldBox` and `readHeights`
 * (one session of its own, forgotten on unmount) and drawn by its `HeightsMapView` around the
 * world's spawn. A lazy chunk inside the dialog's. A Bedrock result has no map: main offers no
 * channel for a Bedrock world's top blocks yet.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { CopyBuildingPlatform } from '../../../shared/copy-building';
import type { HeightsMap } from '../copybuilding/world/box-model';
import HeightsMapView from '../copybuilding/world/HeightsMap';
import { lastPart } from './dialog-model';

/** Blocks around the spawn the map shows. */
const RADIUS = 128;

export default function ResultMap(props: {
  platform: CopyBuildingPlatform;
  targetId: string;
  /** The result's folder. */
  folder: string;
  /** The game folder's name it went to, when known. */
  place: string | null;
}) {
  const { platform, targetId, folder, place } = props;
  const [map, setMap] = useState<{ map: HeightsMap; name: string } | null>(null);
  useEffect(() => {
    let stopped = false;
    const session = `convert-map-${Date.now().toString(36)}`;
    const read = async (): Promise<void> => {
      const name = lastPart(folder);
      const listed = await platform.listWorldBox({ targetId });
      const matches = listed.worlds.filter(
        (world) => world.folder === name && world.gameFolder !== null,
      );
      const world = matches.find((entry) => entry.gameFolder?.name === place) ?? matches[0];
      if (world === undefined || stopped) return;
      const detail = (await platform.listWorldBox({ targetId, world: world.id })).detail;
      const spot = detail?.spawn ?? detail?.player ?? null;
      const centre =
        spot === null || spot.dimension !== 'minecraft:overworld'
          ? { x: 0, z: 0 }
          : { x: spot.pos[0], z: spot.pos[2] };
      const answer = await platform.readHeights({
        session,
        targetId,
        world: world.id,
        dimension: 'minecraft:overworld',
        centre,
        radius: RADIUS,
      });
      if (!stopped && answer.ok) setMap({ map: answer, name: world.name });
    };
    void read().catch(() => {});
    return () => {
      stopped = true;
      void platform.cancel({ session, forget: true }).catch(() => {});
    };
  }, [platform, targetId, folder, place]);
  if (map === null) return null;
  return (
    <div data-testid="convert-world-map">
      <HeightsMapView
        map={map.map}
        label={`Map of ${map.name} around its spawn, the Overworld`}
        caption="The new world from above, around its spawn."
        testId="convert-world-map-view"
      />
    </div>
  );
}
