/**
 * **Changes Minecraft's** and **Changes for other mods** (ADR 0151 D4, D8; B1248). Minecraft's:
 * every element and file in `minecraft`, how it changes Minecraft's (ADR 0150's classification),
 * with **Compare with Minecraft's** when the user's own Minecraft has been read (the banner's
 * Compare, a chunk of its own). Other mods': the files in another mod's namespace, by mod. A
 * block state or world generation change says how the game takes it (B1247: variant by variant;
 * a new world or the next start).
 *
 * @packageDocumentation
 */

import { lazy, Suspense, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { LineList } from '../lines';
import type { ModLine } from '../model';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The banner's Compare, read when asked. */
const CompareView = lazy(() => import('../../components/minecraft-files/banner/CompareView'));

/** Compare with Minecraft's for one line, open on a press. */
function Compare({ line, host }: { line: ModLine; host: WhatsInModHost }) {
  const [open, setOpen] = useState(false);
  const view = host.minecraftChanges;
  if (view === undefined || !view.listed || line.change === undefined) return null;
  const record = line.change;
  return (
    <>
      <Button
        data-testid="whats-in-mod-compare"
        aria-expanded={open}
        onClick={() => setOpen((before) => !before)}
      >
        Compare with Minecraft&apos;s
      </Button>
      {open && (
        <div className="w-full" data-testid="whats-in-mod-compare-view">
          <Suspense fallback={<p className="text-muted text-xs">Reading Minecraft&apos;s…</p>}>
            <CompareView view={view} record={record} project={host.project} />
          </Suspense>
        </div>
      )}
    </>
  );
}

function ChangesMinecraft({ model, host }: WhatsInModPartProps) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        Every world that uses this mod gets these in place of Minecraft&apos;s own.
        {!model.minecraftListed &&
          ' Set up your Minecraft folder in Settings to compare them with Minecraft’s.'}
      </p>
      <LineList
        lines={model.changesMinecraft}
        host={host}
        testId="whats-in-mod-changes-minecraft"
        extra={(line) => <Compare line={line} host={host} />}
      />
    </div>
  );
}

function ChangesOtherMods({ model, host }: WhatsInModPartProps) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        These change things another mod adds: they work when that mod is in the game too.
      </p>
      {model.otherMods.map((group) => (
        <section key={group.key} aria-label={group.label} className="flex flex-col gap-1">
          <h4 className="font-medium text-sm">{group.label}</h4>
          <LineList lines={group.lines} host={host} testId={`whats-in-mod-other-${group.key}`} />
        </section>
      ))}
    </div>
  );
}

export const part: readonly WhatsInModPart[] = [
  {
    id: 'changes-minecraft',
    order: 20,
    title: 'Changes Minecraft’s',
    shows: (model) => model.changesMinecraft.length > 0,
    Part: ChangesMinecraft,
  },
  {
    id: 'changes-other-mods',
    order: 25,
    title: 'Changes for other mods',
    shows: (model) => model.otherMods.length > 0,
    Part: ChangesOtherMods,
  },
];
