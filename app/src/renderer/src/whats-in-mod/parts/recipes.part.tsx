/**
 * **Recipes and drops** (ADR 0151 D8; B1248): each recipe and loot table in a sentence ("4 Amber
 * planks from 1 Amber log, at a crafting table."; "A zombie drops 0 to 2 Rotten flesh."), with
 * **See it**: the kind's own live view (B1228b's recipe picture; the loot views' Roll it and The
 * odds) through `BundleLiveView`, a chunk of its own, never drawn again here.
 *
 * @packageDocumentation
 */

import { findElement, type ResourceLocation } from '@msm/core';
import { lazy, Suspense, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { LineList } from '../lines';
import type { ModLine } from '../model';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The live views' one-element host, read when asked. */
const BundleLiveView = lazy(() => import('../../liveviews/BundleLiveView'));

/** **See it** for one recipe or loot table, open on a press. */
function SeeIt({ line, host }: { line: ModLine; host: WhatsInModHost }) {
  const [open, setOpen] = useState(false);
  const ref = line.open[0];
  if (ref === undefined || line.madeBy !== undefined) return null;
  const element = findElement(host.project, ref.id as ResourceLocation, ref.kind);
  if (element === undefined) return null;
  return (
    <>
      <Button
        data-testid="whats-in-mod-see-it"
        aria-expanded={open}
        onClick={() => setOpen((before) => !before)}
      >
        {open ? 'Hide it' : 'See it'}
      </Button>
      {open && (
        <div className="w-full" data-testid="whats-in-mod-live-view">
          <Suspense fallback={<p className="text-muted text-xs">Drawing it…</p>}>
            <BundleLiveView
              project={host.project}
              element={element}
              vanillaAssets={host.vanillaAssets}
              mcVersion={host.target.mcVersion}
              projectRoot={host.root}
              {...(host.readProject === undefined ? {} : { readProject: host.readProject })}
              onSetup={host.onSetUp}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}

function RecipesAndDrops({ model, host }: WhatsInModPartProps) {
  const extra = (line: ModLine) => <SeeIt line={line} host={host} />;
  return (
    <div className="flex flex-col gap-3">
      {model.recipes.length > 0 && (
        <section aria-label="Recipes" className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">Recipes</h4>
          <LineList lines={model.recipes} host={host} testId="whats-in-mod-recipes" extra={extra} />
        </section>
      )}
      {model.drops.length > 0 && (
        <section aria-label="Drops" className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">Drops</h4>
          <LineList lines={model.drops} host={host} testId="whats-in-mod-drops" extra={extra} />
        </section>
      )}
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'recipes',
  order: 40,
  title: 'Recipes and drops',
  shows: (model) => model.recipes.length > 0 || model.drops.length > 0,
  Part: RecipesAndDrops,
};
