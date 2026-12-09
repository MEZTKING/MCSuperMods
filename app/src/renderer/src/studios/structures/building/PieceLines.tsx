/**
 * The Structure Studio's two lines of Copy a building (ADR 0145 D1, D2; B1128), a lazy chunk:
 * **Part of a building** on a building's piece, with **Open the building**; and **Replace from…**,
 * which opens Copy a building: a copy of one piece replaces this structure (one undo step), a
 * larger one comes in as a building of its own.
 *
 * @packageDocumentation
 */

import type { ResourceLocation } from '@msm/plugin-api';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { useUiStore } from '../../../store/ui-store';
import { useBlocksItemsStudioHost } from '../../blocks-items/host';
import type { StudioProps } from '../../types';
import { windowPlatform } from './building-mesh';
import { buildingOfPiece, replaceTemplateItems } from './model';

const CopyAgain = lazy(() => import('./CopyAgain'));

export default function PieceLines(props: { studio: StudioProps }) {
  const { element, project, target } = props.studio;
  const owner = useMemo(() => buildingOfPiece(project, element.id), [project, element.id]);
  const apply = useBlocksItemsStudioHost()?.applyChanges;
  const [open, setOpen] = useState(false);
  const replaced = useRef(true);
  const select = (id: string) => useUiStore.getState().select(id as ResourceLocation);
  return (
    <div className="flex flex-col gap-1" data-testid="structure-copy-building">
      {owner !== undefined && (
        <p
          className="m-0 flex flex-wrap items-center gap-2 text-sm"
          data-testid="structure-part-of"
        >
          Part of a building: {owner.element.id.replace(/^.*[:/]/, '').replaceAll('_', ' ')}.
          <Button onClick={() => select(owner.element.id)}>Open the building</Button>
        </p>
      )}
      <div>
        <Button
          disabled={apply === undefined || windowPlatform() === undefined}
          onClick={() => setOpen(true)}
          data-testid="structure-replace-from"
        >
          Replace from…
        </Button>
      </div>
      {open && apply !== undefined && (
        <Suspense fallback={null}>
          <CopyAgain
            project={project}
            targetId={project.targets[0] ?? target.id}
            namespace={element.id.slice(0, element.id.indexOf(':'))}
            apply={async (items, label) => {
              const made = replaceTemplateItems(element, items);
              replaced.current = made.replaced;
              await apply(made.items, made.replaced ? `Replace ${element.id}` : label, []);
            }}
            onDone={(id, text) => {
              setOpen(false);
              select(replaced.current ? element.id : id);
              useUiStore.getState().setMessage({
                kind: 'info',
                text: replaced.current
                  ? 'Replaced this structure. Undo puts it back.'
                  : `It is larger than one structure, so it came in as a building. ${text}`,
              });
            }}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
