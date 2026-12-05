/**
 * Home's **Your modpacks** (B750, PLAN-game-studio D14): the remembered modpacks as cards under
 * Your mods, drawn as Your mods draws a mod (a monogram, the name), with **Open** opening the
 * Modpack Studio on that modpack and **All modpacks** opening the Studio. Without modpacks it
 * offers **Make a modpack** (shown only when there are mods to put in one). Presentational: the
 * host reads the list (`modpacks.list`) and opens the Studio. Modpacks stay files of their own
 * (ADR 0046).
 *
 * Test ids: `home-your-modpacks`, `home-modpack-card-<n>`, `home-modpack-<n>` (Open),
 * `home-modpack-missing-<n>`, `home-modpacks-all`, `home-modpack-new`.
 *
 * @packageDocumentation
 */

import { FolderOpen, Layers } from 'lucide-react';
import { useId } from 'react';
import type { ModpackListEntry } from '../../../../shared/platform';
import { Button } from '../ui/Button';
import { ModPicture, YOUR_MODS_SHOWN } from './YourMods';

/** The words of Your modpacks. */
export const YOUR_MODPACKS_WORDS = {
  heading: 'Your modpacks',
  empty:
    'Put several of your mods together, then test them all in one game or share them as one file.',
  make: 'Make a modpack',
  all: 'All modpacks',
  open: 'Open',
  kind: 'Modpack',
  moved: 'A modpack that was moved',
  gone: "This modpack's folder is not there any more.",
} as const;

/** Props of {@link YourModpacks}. */
export interface YourModpacksProps {
  /** The remembered modpacks, as `modpacks.list` gives them. */
  readonly modpacks: readonly ModpackListEntry[];
  /** Whether to offer Make a modpack when there are none (there are mods to put in one). */
  readonly offerNew: boolean;
  /** Opens the Modpack Studio, on the modpack in `root` when given. */
  readonly onOpen: (root: string | null) => void;
}

/** Your modpacks; nothing when there are none and none is offered. */
export function YourModpacks(props: YourModpacksProps) {
  const headingId = useId();
  if (props.modpacks.length === 0 && !props.offerNew) return null;
  const shown = props.modpacks.slice(0, YOUR_MODS_SHOWN);
  return (
    <section
      aria-labelledby={headingId}
      className="flex w-full max-w-5xl flex-col gap-2"
      data-testid="home-your-modpacks"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={headingId} className="font-semibold text-base">
          {YOUR_MODPACKS_WORDS.heading}
        </h2>
        {props.modpacks.length > 0 && (
          <Button data-testid="home-modpacks-all" onClick={() => props.onOpen(null)}>
            <Layers size={14} aria-hidden />
            {props.modpacks.length > YOUR_MODS_SHOWN
              ? `${YOUR_MODPACKS_WORDS.all} (${props.modpacks.length})`
              : YOUR_MODPACKS_WORDS.all}
          </Button>
        )}
      </div>
      {props.modpacks.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-muted text-sm">{YOUR_MODPACKS_WORDS.empty}</p>
          <Button data-testid="home-modpack-new" onClick={() => props.onOpen(null)}>
            <Layers size={14} aria-hidden />
            {YOUR_MODPACKS_WORDS.make}
          </Button>
        </div>
      ) : (
        <ul
          aria-label={YOUR_MODPACKS_WORDS.heading}
          className="m-0 flex list-none flex-wrap gap-2 p-0"
        >
          {shown.map((entry, index) => {
            const name = entry.name ?? YOUR_MODPACKS_WORDS.moved;
            return (
              <li
                key={entry.root}
                className="flex w-72 flex-col gap-2 rounded-md border border-border bg-panel p-2"
                data-testid={`home-modpack-card-${index}`}
              >
                <div className="flex gap-2">
                  <ModPicture
                    name={name}
                    picture={null}
                    index={index}
                    testId={`home-modpack-picture-${index}`}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <h3 className="truncate font-semibold text-sm" title={name}>
                      {name}
                    </h3>
                    {entry.found ? (
                      <p className="text-muted text-xs">{YOUR_MODPACKS_WORDS.kind}</p>
                    ) : (
                      <p
                        className="text-error text-xs"
                        data-testid={`home-modpack-missing-${index}`}
                      >
                        {YOUR_MODPACKS_WORDS.gone}
                      </p>
                    )}
                  </div>
                </div>
                {entry.found && (
                  <div className="mt-auto flex items-center gap-1.5">
                    <Button
                      className="border-accent"
                      aria-label={`${YOUR_MODPACKS_WORDS.open} ${name}`}
                      data-testid={`home-modpack-${index}`}
                      onClick={() => props.onOpen(entry.root)}
                    >
                      <FolderOpen size={14} aria-hidden />
                      {YOUR_MODPACKS_WORDS.open}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
