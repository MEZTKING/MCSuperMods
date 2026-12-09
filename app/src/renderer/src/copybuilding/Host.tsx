/**
 * Copy a building as `App.tsx` mounts it (B1125): the dialog over the open project, which it
 * reads from the session itself, so the window's first paint carries one lazy line; also the
 * chunk Import Structure… loads for its route (`take`). Adds through
 * `applyChangeset` (one undo step).
 *
 * @packageDocumentation
 */

import type { ResourceLocation } from '@msm/plugin-api';
import type { CopyBuildingPlatform } from '../../../shared/copy-building';
import type { ProjectSession } from '../session/project-session';
import { useUiStore } from '../store/ui-store';
import CopyBuildingDialog, { type CopyBuildingStart } from './CopyBuildingDialog';

import { take as route } from './import-route';

export { withBuildingFilters } from './import-route';

/** Import Structure…'s route, saying in the window what happened to the other files. */
export const take = (
  files: Parameters<typeof route>[0],
  session: Parameters<typeof route>[1],
  namespace: string,
) =>
  route(files, session, namespace, (text) =>
    useUiStore.getState().setMessage({ kind: 'info', text }),
  );

export default function CopyBuildingHost(props: {
  session: ProjectSession;
  platform: CopyBuildingPlatform;
  start?: CopyBuildingStart | undefined;
  onClose(): void;
}) {
  const { session } = props;
  const namespaces = session.snapshot.project?.namespaces ?? [];
  const namespace = namespaces.find((entry) => entry.name !== 'minecraft')?.name;
  if (namespace === undefined) return null;
  return (
    <CopyBuildingDialog
      platform={props.platform}
      targetId={session.target.id}
      namespace={namespace}
      ids={namespaces.flatMap((entry) => entry.elements.map((element) => element.id))}
      {...(props.start === undefined ? {} : { start: props.start })}
      add={(items, label) => session.applyChangeset(items, label)}
      onAdded={(id, text) => {
        props.onClose();
        const store = useUiStore.getState();
        store.select(id as ResourceLocation);
        store.setMessage({ kind: 'info', text });
      }}
      onClose={props.onClose}
    />
  );
}
