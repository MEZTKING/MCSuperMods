/**
 * **Put it in my world…** for a building of the open project (ADR 0145 D11; B1129): the chunk the
 * Building Studio (B1128) and the palette open with `import('../copybuilding/place/Host')`. It
 * reads the building and its pieces from the session itself and hands main each piece's
 * contents only when main asks (`missing`), by a key that changes only when the piece does; the
 * data pack for **In the game** is made in memory by `buildMapContent`, only when asked.
 *
 * Props: `session`, `bridge` (the window's `copyBuilding` and `play` services), `buildingId` and
 * `onClose`. Renders nothing when the building is not in the project or the window has no Copy
 * a building service.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { useMemo } from 'react';
import type { CopyBuildingPlatform, CopyBuildingVec3 } from '../../../../shared/copy-building';
import type { PlayPlatform } from '../../../../shared/platform';
import type { ProjectSession } from '../../session/project-session';
import PutInWorld, { type PlaceBuilding } from './PutInWorld';
import { playBridge } from './play-bridge';

const PIECE_ENTRIES_UNKNOWN = 32 ** 3;

/** A key a piece's contents keep while they are the same object (the project state is frozen). */
const keys = new WeakMap<object, string>();
let counter = 0;
function keyOf(structure: string, data: Json | undefined): string {
  if (typeof data !== 'object' || data === null) return `${structure}@-`;
  let key = keys.get(data);
  if (key === undefined) {
    counter += 1;
    key = `${structure}@${counter}`;
    keys.set(data, key);
  }
  return key;
}

const vec3 = (value: unknown, fallback: CopyBuildingVec3): CopyBuildingVec3 =>
  Array.isArray(value) && value.length === 3 && value.every((v) => Number.isInteger(v))
    ? (value as CopyBuildingVec3)
    : fallback;

/** The building `id` of `elements` as the dialog takes it; `null` when it is not a building. */
export function placeBuildingOf(
  elements: readonly { id: string; kind: string; data?: Json }[],
  id: string,
): PlaceBuilding | null {
  const element = elements.find((entry) => entry.id === id && entry.kind === 'msm:building');
  if (element === undefined) return null;
  const data = (
    typeof element.data === 'object' && element.data !== null ? element.data : {}
  ) as Record<string, unknown>;
  const byId = new Map(elements.map((entry) => [entry.id, entry]));
  const listed = Array.isArray(data.pieces) ? data.pieces : [];
  const size = vec3(data.size, [1, 1, 1]);
  const pieces: { key: string; offset: CopyBuildingVec3 }[] = [];
  const entries: number[] = [];
  const contents = new Map<string, Json>();
  for (const piece of listed as { structure?: unknown; offset?: unknown }[]) {
    if (typeof piece?.structure !== 'string') continue;
    const template = byId.get(piece.structure)?.data;
    const key = keyOf(piece.structure, template);
    if (template !== undefined) contents.set(key, template);
    pieces.push({ key, offset: vec3(piece.offset, [0, 0, 0]) });
    const blocks = (template as { blocks?: unknown } | undefined)?.blocks;
    entries.push(Array.isArray(blocks) ? blocks.length : PIECE_ENTRIES_UNKNOWN);
  }
  return {
    id,
    name: id.slice(id.indexOf(':') + 1),
    size,
    origin: vec3(data.origin, [0, 0, 0]),
    what: { type: 'pieces', size, pieces },
    entries,
    pieceData: (key) => {
      const template = contents.get(key);
      return template === undefined
        ? undefined
        : new TextEncoder().encode(JSON.stringify(template));
    },
  };
}

export default function PutInWorldHost(props: {
  session: ProjectSession;
  bridge: { copyBuilding?: CopyBuildingPlatform; play?: PlayPlatform };
  buildingId: string;
  onClose(): void;
}) {
  const { session, bridge } = props;
  const project = session.snapshot.project;
  const building = useMemo(
    () =>
      project === null
        ? null
        : placeBuildingOf(
            project.namespaces.flatMap((namespace) => namespace.elements),
            props.buildingId,
          ),
    [project, props.buildingId],
  );
  const play = useMemo(() => playBridge(bridge.play), [bridge.play]);
  if (building === null || bridge.copyBuilding === undefined) return null;
  return (
    <PutInWorld
      platform={bridge.copyBuilding}
      play={play}
      targetId={session.target.id}
      entriesPerPart={session.target.placeTemplate?.entriesPerPart ?? 0}
      building={building}
      pack={async () => {
        const content = await session.buildMapContent();
        if (content.dataPack !== undefined) return content.dataPack;
        return {
          refused: content.needsJar
            ? 'This mod needs its mod file in the game: use Play, or Straight into the save.'
            : (content.report.problems.find((problem) => problem.severity === 'error')?.message ??
              'The data pack could not be made.'),
        };
      }}
      onClose={props.onClose}
    />
  );
}
