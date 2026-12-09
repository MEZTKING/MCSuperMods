/**
 * The live view of `msm:building` (ADR 0145 D2, D13, A8; B1128), registered in
 * `liveviews/registry.ts`: the whole building in block colours in the building view, following
 * every edit of a piece or of the building (an edited piece and its neighbours re-meshed in main),
 * with the spot marked. A function of its props: the mesh is shared with the Building Studio
 * (`building-mesh.ts`).
 *
 * @packageDocumentation
 */

import { lazy, Suspense, useMemo } from 'react';
import type { CopyBuildingVec3 } from '../../../../../shared/copy-building';
import type { LiveViewProps } from '../../../liveviews/registry';
import { useBuildingMesh } from './building-mesh';
import { readBuilding } from './model';

const BuildingView = lazy(() => import('../../../copybuilding/view/BuildingView'));

const n = (value: number) => value.toLocaleString('en-GB');

/** The spot as the view's yellow box. */
export const spotBox = (origin: CopyBuildingVec3) => ({
  from: origin,
  to: origin.map((v) => v + 1) as CopyBuildingVec3,
});

/** What the view says under the picture. */
export function MeshLines(props: { refused: readonly string[]; missing: number }) {
  return (
    <>
      {props.missing > 0 && (
        <p className="m-0 text-error text-sm">
          {n(props.missing)} of its pieces are not in your mod, so they are not drawn.
        </p>
      )}
      {props.refused.map((line) => (
        <p key={line} className="m-0 text-error text-sm">
          {line}
        </p>
      ))}
    </>
  );
}

export default function BuildingLiveView(props: LiveViewProps) {
  const { element, project } = props;
  const building = useMemo(() => readBuilding(element.data), [element.data]);
  const target = project.targets[0] ?? '';
  const mesh = useBuildingMesh(target, element.id, project, building);
  if (building === null) {
    return <p className="text-muted text-sm">This building has no size or pieces yet.</p>;
  }
  if (mesh === null) {
    return <p className="text-muted text-sm">The building is drawn in MCSuperMods’ window.</p>;
  }
  return (
    <div className="flex flex-col gap-1" data-testid="building-live-view">
      <Suspense fallback={<div className="h-72 rounded border border-border" />}>
        <BuildingView
          label={`${element.id}, drawn in block colours`}
          layers={[{ set: mesh.set }]}
          boxes={[spotBox(building.origin)]}
          coloured={mesh.coloured}
          progress={mesh.progress}
        />
      </Suspense>
      <p className="m-0 text-muted text-xs">
        {building.size.join(' × ')} blocks in {n(mesh.pieces.length)} piece
        {mesh.pieces.length === 1 ? '' : 's'}, drawn in block colours. Open a piece to see its
        textures.
      </p>
      <MeshLines
        refused={mesh.refused}
        missing={mesh.pieces.filter((piece) => piece.element === undefined).length}
      />
    </div>
  );
}
