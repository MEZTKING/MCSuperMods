/**
 * A changed picture's mark in the asset list (ADR 0150 D8, B1225): **Changes Minecraft**, which
 * opens the change's banner (Compare with Minecraft's, Put Minecraft's back) under the row. A
 * lazy chunk: `AssetList` mounts it only for a change.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { useState } from 'react';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
} from '../../../session/minecraft-changes';
import ChangeBanner from './ChangeBanner';

/** Props of {@link AssetChange}. */
export interface AssetChangeProps {
  readonly view: MinecraftChangesView;
  readonly record: MinecraftChangeRecord;
  /** The picture's name in words. */
  readonly name: string;
  /** The row's id (`minecraft:<path>`), for the test id. */
  readonly id: string;
  readonly project: Project;
}

/** The mark, and the banner under the row once opened. */
export default function AssetChange({ view, record, name, id, project }: AssetChangeProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="min-h-[28px] shrink-0 cursor-pointer rounded px-1 text-accent text-xs"
        title="This changes Minecraft's own picture"
        aria-expanded={open}
        data-testid={`asset-minecraft-change-${id}`}
        onClick={() => setOpen((shown) => !shown)}
      >
        Changes Minecraft
      </button>
      {open && (
        <div className="order-last basis-full">
          <ChangeBanner view={view} record={record} name={name} project={project} />
        </div>
      )}
    </>
  );
}
