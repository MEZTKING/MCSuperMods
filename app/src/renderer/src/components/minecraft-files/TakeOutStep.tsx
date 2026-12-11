/**
 * The picker's **Take it out of the game** step (ADR 0150 D3, B1228; `take-out.ts`): what taking
 * the selected recipe, advancement or loot table out does in the game, what goes with it (a
 * recipe's advancements, an advancement's tree after it, the project's own change of it), where it
 * works, then **Take it out** as one undo step. **Put it back in the game** is the way back for a
 * file the project takes out.
 *
 * Test ids: `mc-files-take-out-step` (with `data-state`), `mc-files-take-out-words`,
 * `mc-files-take-out-with`, `mc-files-take-out-after`, `mc-files-take-out-change`,
 * `mc-files-take-out-routes`, `mc-files-take-out-confirm`, `mc-files-take-out-back`.
 *
 * @packageDocumentation
 */

import { findElement, type ResourceLocation } from '@msm/core';
import { useEffect, useState } from 'react';
import type { MinecraftEntry } from '../../minecraft-files/catalogue';
import { Button, primaryButtonClass } from '../ui/Button';
import {
  filterChange,
  planTakeOut,
  TAKE_OUT_ROUTES,
  type TakeOutPlan,
  takeOutWords,
} from './take-out';
import type { MinecraftFilesHost } from './use-minecraft-files';

/** The plans worked out this run, by version and pack path (Minecraft's facts only). */
const plans = new Map<string, Promise<TakeOutPlan | null>>();

/** Forgets the plans (tests). */
export function forgetTakeOutPlans(): void {
  plans.clear();
}

/** What taking `entry` out involves, worked out once a run. */
export function takeOutPlanOf(
  host: MinecraftFilesHost,
  entry: MinecraftEntry,
): Promise<TakeOutPlan | null> {
  const key = `${host.mcVersion ?? ''}\u0000${entry.packPath}`;
  let plan = plans.get(key);
  if (plan === undefined) {
    const target = host.target;
    plan =
      target === null
        ? Promise.resolve(null)
        : host.listFiles().then((listing) =>
            planTakeOut(
              entry,
              target,
              (listing?.jar ?? []).map((file) => file.path),
              async (paths) => {
                const out = new Map<string, Uint8Array | null>();
                for (const answer of await host.readFiles(paths)) {
                  out.set(answer.path, answer.ok ? answer.bytes : null);
                }
                return out;
              },
            ),
          );
    plan.catch(() => plans.delete(key));
    plans.set(key, plan);
  }
  return plan;
}

/** The project's own change of `entry`, when it has one. */
function changeOf(host: MinecraftFilesHost, entry: MinecraftEntry) {
  if (host.project === null || entry.kindId === undefined) return undefined;
  return findElement(host.project, entry.id as ResourceLocation, entry.kindId);
}

/** Takes `entry` out of the game, or puts it back in, as one undo step. */
export async function takeOut(
  host: MinecraftFilesHost,
  entry: MinecraftEntry,
  add: boolean,
): Promise<void> {
  const project = host.project;
  const plan = await takeOutPlanOf(host, entry);
  if (project === null || plan === null) return;
  const change = changeOf(host, entry);
  const items = filterChange(
    project,
    plan.packPaths,
    add,
    change === undefined ? undefined : { id: change.id, kind: change.kind },
  );
  await host.apply(
    {
      items,
      writes: [],
      // Nothing opens: the file is gone from the game (or back in it).
      opens: { asset: { namespace: '', path: '' } },
      label: add ? `Take ${entry.name} out of the game` : `Put ${entry.name} back in the game`,
    },
    add
      ? `${entry.name} is taken out of the game. Undo puts it back.`
      : `${entry.name} is back in the game.`,
  );
}

/** Props of {@link TakeOutStep}. */
export interface TakeOutStepProps {
  readonly host: MinecraftFilesHost;
  readonly entry: MinecraftEntry;
  /** A thing's name by its id (the catalogue's names), for the advancements named. */
  nameOf(id: string): string;
  readonly busy: boolean;
  onTakeOut(action: () => Promise<void>): void;
  onBack(): void;
}

/** The step: what goes, where it works, and Take it out. */
export function TakeOutStep({ host, entry, nameOf, busy, onTakeOut, onBack }: TakeOutStepProps) {
  const [plan, setPlan] = useState<TakeOutPlan | null | 'loading'>('loading');
  useEffect(() => {
    let live = true;
    setPlan('loading');
    takeOutPlanOf(host, entry).then(
      (found) => {
        if (live) setPlan(found);
      },
      () => {
        if (live) setPlan(null);
      },
    );
    return () => {
      live = false;
    };
  }, [host, entry]);
  const changed = changeOf(host, entry) !== undefined;
  const names = (ids: readonly string[]) => ids.map(nameOf).join(', ');
  return (
    <section
      aria-label="Take it out of the game"
      data-testid="mc-files-take-out-step"
      data-state={plan === 'loading' ? 'loading' : plan === null ? 'failed' : 'ready'}
      className="flex flex-col gap-2 rounded border border-warning px-2 py-1.5 text-sm"
    >
      {plan === 'loading' && <p className="text-muted">Working out what goes with it…</p>}
      {plan === null && (
        <p role="alert" className="text-error">
          What goes with it could not be read from your Minecraft.
        </p>
      )}
      {plan !== 'loading' && plan !== null && (
        <>
          <p data-testid="mc-files-take-out-words">{takeOutWords(plan)}</p>
          {plan.withIt.length > 0 && (
            <p data-testid="mc-files-take-out-with">Goes with it: {names(plan.withIt)}.</p>
          )}
          {plan.after.length > 0 && (
            <p data-testid="mc-files-take-out-after">
              Leaves the tree with it: {names(plan.after)}.
            </p>
          )}
          {changed && (
            <p data-testid="mc-files-take-out-change">
              Your change of it goes too. Undo brings it back.
            </p>
          )}
          <p className="text-muted text-xs" data-testid="mc-files-take-out-routes">
            {TAKE_OUT_ROUTES}
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="mc-files-take-out-confirm"
          className={primaryButtonClass}
          disabled={busy || plan === 'loading' || plan === null}
          onClick={() => onTakeOut(() => takeOut(host, entry, true))}
        >
          Take it out
        </button>
        <Button data-testid="mc-files-take-out-back" onClick={onBack}>
          Back
        </Button>
      </div>
    </section>
  );
}
