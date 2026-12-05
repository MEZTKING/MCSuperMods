/**
 * The Modpack Studio's **Its own instance** (B751, ADR 0133 D2, D5): whether the modpack's own
 * launcher instance, `MCSuperMods Pack <name> (<mc>)`, is made yet, with **Show in folder** and
 * **Remove** (after a question, into the recycle bin) through the existing `instances` channels.
 * Test modpack makes it through the offer card (`test-modpack.ts`); this part only reads and
 * removes it. It finds only a thing of kind `pack` owned by this modpack, so nothing here can
 * reach the shared MCSuperMods Test instance, the Plain one, a map's or a server. The folder
 * shows only under More options (ADR 0130).
 *
 * Test ids: `modpack-instance`, `modpack-instance-state` (`data-state` `made`, `not-made`,
 * `loading` or `unknown`), `modpack-instance-show`, `modpack-instance-remove`,
 * `modpack-instance-remove-yes`, `modpack-instance-remove-no`, `modpack-instance-folder`,
 * `modpack-instance-notice`, `modpack-instance-error`.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useId, useState } from 'react';
import type { InstancesPlatform, ManagedThing } from '../../../shared/platform';
import { INSTANCE_WORDS } from '../components/instances/words';
import { Button } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import { modpackInstanceOf } from './test-modpack';

/** The words of Its own instance. */
export const MODPACK_INSTANCE_WORDS = {
  heading: 'Its own instance',
  loading: 'Looking for it…',
  made: (name: string): string =>
    `${name} is in your launcher. Test modpack puts this modpack's mods there each time; your other instances and the test instance stay as they are.`,
  notMade:
    "Not made yet. Test modpack makes the modpack's own instance in your launcher the first time, after showing you what it will make.",
  unknown: 'MCSuperMods cannot look for launcher instances here.',
  folder: (path: string): string => `Folder: ${path}`,
} as const;

/** Props of {@link ModpackInstance}. */
export interface ModpackInstanceProps {
  /** The instances service; `null` hides the buttons and says it cannot look. */
  instances: Pick<InstancesPlatform, 'list' | 'remove' | 'showInFolder'> | null;
  /** The modpack's name (the instance's owner). */
  modpackName: string;
  /** The modpack's Minecraft version (`TargetFacts.mcVersion`), or `null` when not known. */
  mcVersion: string | null;
  /** Goes up after a test, so the part looks again. */
  revision: number;
}

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/** Its own instance. */
export function ModpackInstance(props: ModpackInstanceProps) {
  const { instances, modpackName, mcVersion, revision } = props;
  const [thing, setThing] = useState<ManagedThing | null | 'loading'>('loading');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const headingId = useId();

  const look = useCallback(async (): Promise<ManagedThing | null> => {
    if (instances === null) return null;
    return modpackInstanceOf(await instances.list(), modpackName, mcVersion);
  }, [instances, modpackName, mcVersion]);

  useEffect(() => {
    // `revision` asks for a fresh look after a test.
    void revision;
    let live = true;
    setThing('loading');
    setAsking(false);
    look().then(
      (found) => {
        if (live) setThing(found);
      },
      (problem: unknown) => {
        if (!live) return;
        setThing(null);
        setError(errorText(problem));
      },
    );
    return () => {
      live = false;
    };
  }, [look, revision]);

  const showInFolder = async (made: ManagedThing): Promise<void> => {
    if (instances === null) return;
    setError(null);
    setNotice(null);
    try {
      const result = await instances.showInFolder(made.id);
      if (!result.ok) setError(result.message);
    } catch (problem) {
      setError(errorText(problem));
    }
  };

  const remove = async (made: ManagedThing): Promise<void> => {
    // Only the modpack's own instance; never the test instance or anything else MSM made.
    if (instances === null || made.kind !== 'pack' || made.owner !== modpackName) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await instances.remove(made.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setAsking(false);
      setNotice(INSTANCE_WORDS.removed(made.name));
      setThing(await look());
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setBusy(false);
    }
  };

  const state =
    instances === null
      ? 'unknown'
      : thing === 'loading'
        ? 'loading'
        : thing === null
          ? 'not-made'
          : 'made';
  const made = thing !== 'loading' && thing !== null ? thing : null;

  return (
    <section
      className="flex flex-col gap-1"
      aria-labelledby={headingId}
      data-testid="modpack-instance"
    >
      <h3 id={headingId} className="font-semibold text-sm">
        {MODPACK_INSTANCE_WORDS.heading}
      </h3>
      <p className="text-sm" data-testid="modpack-instance-state" data-state={state}>
        {state === 'unknown'
          ? MODPACK_INSTANCE_WORDS.unknown
          : state === 'loading'
            ? MODPACK_INSTANCE_WORDS.loading
            : made === null
              ? MODPACK_INSTANCE_WORDS.notMade
              : MODPACK_INSTANCE_WORDS.made(made.name)}
      </p>
      {made !== null && !asking && (
        <div className="flex flex-wrap gap-2">
          <Button
            data-testid="modpack-instance-show"
            disabled={busy}
            onClick={() => void showInFolder(made)}
          >
            {INSTANCE_WORDS.showInFolder}
          </Button>
          <Button
            data-testid="modpack-instance-remove"
            disabled={busy}
            onClick={() => {
              setNotice(null);
              setAsking(true);
            }}
          >
            {INSTANCE_WORDS.remove}
          </Button>
        </div>
      )}
      {made !== null && asking && (
        <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
          <legend className="mb-1 p-0 text-sm">{INSTANCE_WORDS.removeAsk(made.name)}</legend>
          <div className="flex flex-wrap gap-2">
            <Button
              data-testid="modpack-instance-remove-yes"
              disabled={busy}
              onClick={() => void remove(made)}
            >
              {INSTANCE_WORDS.removeYes}
            </Button>
            <Button
              data-testid="modpack-instance-remove-no"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              {INSTANCE_WORDS.removeNo}
            </Button>
          </div>
        </fieldset>
      )}
      {notice !== null && (
        <p className="text-sm" role="status" data-testid="modpack-instance-notice">
          {notice}
        </p>
      )}
      {error !== null && (
        <p className="text-error text-sm" role="alert" data-testid="modpack-instance-error">
          {error}
        </p>
      )}
      {made !== null && (
        <MoreOptions storageKey="modpack-instance">
          <p className="text-muted text-xs" data-testid="modpack-instance-folder">
            {MODPACK_INSTANCE_WORDS.folder(made.path)}
          </p>
        </MoreOptions>
      )}
    </section>
  );
}
