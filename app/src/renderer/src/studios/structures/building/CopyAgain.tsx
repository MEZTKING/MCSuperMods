/**
 * Copy a building's dialog opened from a Studio (B1128): the Building Studio's **Make it again**
 * and the Structure Studio's **Replace from…**. The dialog is B1125's; this wrapper starts it at
 * a source when that source is in this version, and hands what it makes to the Studio, which
 * turns it into its own one undo step (`remakeItems`, `replaceTemplateItems`). Its own lazy chunk.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import type { ChangeItem } from '../../../changeset/changeset';
import CopyBuildingDialog, {
  type CopyBuildingStart,
} from '../../../copybuilding/CopyBuildingDialog';
import { SOURCES } from '../../../copybuilding/sources';
import { windowPlatform } from './building-mesh';
import { projectContext } from './model';

export interface CopyAgainProps {
  project: Project;
  targetId: string;
  namespace: string;
  start?: CopyBuildingStart;
  /** Applies what the dialog made as one undo step; rejects when the project changed meanwhile. */
  apply(items: ChangeItem[], label: string): Promise<void>;
  onDone(id: string, message: string): void;
  onClose(): void;
}

export default function CopyAgain(props: CopyAgainProps) {
  const platform = windowPlatform();
  if (platform === undefined) return null;
  const card = SOURCES.find((entry) => entry.id === props.start?.source);
  return (
    <CopyBuildingDialog
      platform={platform}
      targetId={props.targetId}
      namespace={props.namespace}
      ids={props.project.namespaces.flatMap((entry) => entry.elements.map((one) => one.id))}
      context={projectContext(props.project)}
      {...(props.start === undefined || card?.load == null ? {} : { start: props.start })}
      add={async (items, label) => {
        await props.apply(items, label);
        return { applied: items.map((one) => one.itemId), skipped: [] };
      }}
      onAdded={props.onDone}
      onClose={props.onClose}
    />
  );
}
