/**
 * The add-on on **What this mod does** (ADR 0151 D11; B1252), found by the page's parts registry.
 *
 * - **Change this mod** (order 79), on a brought-in mod's page: makes an add-on beside the mod
 *   (`bring-in/add-on.ts`) and opens it; the mod itself is not changed.
 * - **Changes to <mod>** (order 15), on an add-on's page: what the add-on is (**This changes <mod>
 *   itself**), the mods the mod needs with **Find on Modrinth**, the add-on's changes with
 *   **Compare with <mod>'s** (ADR 0150's compare views, the mod's file read when asked) and **Put
 *   <mod>'s back** (one undo step), and the mod's files to pick from with **Change this in
 *   <mod>** (ADR 0150's catalogue and copy model over the mod's own files, read through main's
 *   bring-in process from the add-on's copy, one file on the user's pick; for a Modrinth-pinned
 *   base, from the pinned file fetched or taken from the download cache and checked by its SHA-512
 *   on a press of **List <mod>'s files from Modrinth** only, FX7). A change opens in its
 *   Studio, where the kind's live view follows every edit; this list follows the add-on's edits
 *   with the page.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BringInOpened,
  BringInPlatform,
  BringInSource,
  OnlinePacksPlatform,
} from '../../../../shared/bring-in';
import {
  ADD_ON_NEW_LAND_LINE,
  type AddOn,
  addOnLine,
  addOnOf,
  addOnWords,
  baseListingOf,
  CHANGE_THIS_MOD,
  makeAddOn,
  readBaseFile,
  requiredModsOf,
} from '../../bring-in/add-on';
import { resolveAddOnBase } from '../../bring-in/changed-jar-plan';
import { modrinthSearchLink, needLines } from '../../bring-in/loaders';
import { putBackTargetOf } from '../../components/minecraft-files/banner/ChangeBanner';
import { placesOf } from '../../components/minecraft-files/use-minecraft-files';
import { Button } from '../../components/ui/Button';
import {
  type MinecraftEntry,
  type MinecraftPlaces,
  minecraftCatalogue,
  soundEventsOf,
} from '../../minecraft-files/catalogue';
import { baseChangesOf, type MinecraftChangeRecord } from '../../minecraft-files/classify';
import { changeOf, putBack } from '../../minecraft-files/copy-model';
import { assetName, type MinecraftChangesView } from '../../session/minecraft-changes';
import { displayNameOf } from '../../session/plain-problems';
import { showWhatsInMod } from '../open';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';
import { modRecordOf } from './mod.part';

/** Compare, read when asked. */
const CompareView = lazy(() => import('../../components/minecraft-files/banner/CompareView'));

/** At most this many of the mod's files show at once; the search finds the rest. */
const SHOWN = 60;

const linkClass = 'text-accent text-sm underline-offset-2 hover:underline';

/** The window's bring-in service, or `undefined` without the bridge. */
function bridge(): BringInPlatform | undefined {
  return (globalThis as { msm?: { bringIn?: BringInPlatform } }).msm?.bringIn;
}

/** The window's Modrinth service, for a pinned base (FX7). */
function onlinePacksBridge(): OnlinePacksPlatform | undefined {
  return (globalThis as { msm?: { onlinePacks?: OnlinePacksPlatform } }).msm?.onlinePacks;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Change this mod -------------------------------------------------------------------------------

function ChangeThisMod({ host }: WhatsInModPartProps) {
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const record = modRecordOf(host.project);
  const bringIn = bridge();
  if (record === undefined) return null;
  const make = () => {
    if (bringIn === undefined || host.root === null) {
      setSaid('Save the mod first.');
      return;
    }
    setBusy(true);
    setSaid(null);
    void makeAddOn(
      { bringIn, open: (root) => host.session.openPath(root), show: showWhatsInMod },
      {
        root: host.root,
        mod: record,
        targetId: host.target.id,
        target: host.target,
        plugins: [...new Set(host.session.kindPlugins.values())],
        registry: host.session.registry,
      },
    )
      .then(setSaid, (error: unknown) => setSaid(messageOf(error)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="flex flex-col gap-2" data-testid="add-on-make">
      <p className="m-0 text-sm">
        Change {record.name}&apos;s pictures, recipes, tags and words without changing its file:
        MCSuperMods makes an add-on, a mod of your own beside this one, whose changes sit above{' '}
        {record.name} in the game.
      </p>
      <Button
        className="self-start"
        disabled={busy}
        data-testid="add-on-make-button"
        onClick={make}
      >
        {CHANGE_THIS_MOD}
      </Button>
      {said !== null && (
        <p role="status" className="m-0 text-sm" data-testid="add-on-make-said">
          {said}
        </p>
      )}
    </div>
  );
}

// The add-on's base ---------------------------------------------------------------------------

/** The mod an add-on changes, opened from the add-on's copy while the part shows. */
type Base =
  | { readonly state: 'reading' | 'no-copy' | 'downloading' }
  | { readonly state: 'pinned'; readonly list: () => void }
  | { readonly state: 'failed'; readonly reason: string }
  | { readonly state: 'not-had'; readonly said: string }
  | {
      readonly state: 'open';
      readonly handle: string;
      readonly opened: BringInOpened;
      readonly places: MinecraftPlaces;
      readonly entries: readonly MinecraftEntry[];
      readonly listed: ReadonlySet<string>;
    };

/** The button on an add-on whose base is a Modrinth pin (FX7, ADR 0151 F31). */
export function listFromModrinthWords(name: string): {
  readonly line: string;
  readonly button: string;
  readonly downloading: string;
  readonly failed: (why: string) => string;
  readonly notTheSame: string;
} {
  return {
    line: `Your add-on changes ${name} as it is on Modrinth. MCSuperMods downloads that file to list ${name}'s files here.`,
    button: `List ${name}'s files from Modrinth`,
    downloading: `Downloading ${name} from Modrinth…`,
    failed: (why) =>
      `${name} could not be downloaded from Modrinth, so its files are not listed. ${why}`,
    notTheSame:
      'The file downloaded from Modrinth is not the one your add-on changes, so its files are not listed.',
  };
}

/** What `useBase` opens: the add-on's copy at once, a pinned base only after the press. */
type Opening = { readonly source: BringInSource; readonly sha512?: string };

function useBase(host: WhatsInModHost, addOn: AddOn | undefined): Base {
  const [base, setBase] = useState<Base>({ state: 'reading' });
  const [fetched, setFetched] = useState<Opening | null>(null);
  const [fetching, setFetching] = useState<'idle' | 'downloading' | Base>('idle');
  const path =
    addOn === undefined || !('original' in addOn.base) || host.root === null
      ? undefined
      : `${host.root}/${addOn.base.original}`;
  const pinned = addOn !== undefined && 'modrinth' in addOn.base;
  const opening = useMemo<Opening | null>(
    () => (path !== undefined ? { source: { type: 'path', path } } : pinned ? fetched : null),
    [path, pinned, fetched],
  );
  const name = addOn?.name ?? '';
  const namespaces = addOn?.namespaces.join(' ') ?? '';
  // A pinned base: fetched (or taken from the download cache) and checked on the press only.
  const list = useCallback(() => {
    if (addOn === undefined) return;
    const words = listFromModrinthWords(addOn.name);
    setFetching('downloading');
    void resolveAddOnBase({ root: host.root ?? '', onlinePacks: onlinePacksBridge() }, addOn)
      .then((resolved) => {
        if ('failed' in resolved) {
          setFetching({
            state: 'not-had',
            said: resolved.failed === 'download' ? words.failed(resolved.why) : words.notTheSame,
          });
          return;
        }
        setFetching('idle');
        setBase({ state: 'reading' });
        setFetched({ source: resolved.source, sha512: resolved.sha512 });
      })
      .catch((error: unknown) => {
        setFetching({ state: 'not-had', said: words.failed(messageOf(error)) });
      });
  }, [addOn, host.root]);
  useEffect(() => {
    const bringIn = bridge();
    if (opening === null || bringIn === undefined) {
      setBase({ state: 'no-copy' });
      return;
    }
    const { source, sha512 } = opening;
    let live = true;
    let handle: string | undefined;
    setBase({ state: 'reading' });
    void (async () => {
      const answer = await bringIn.open({ source });
      if (!answer.ok) {
        if (live) setBase({ state: 'failed', reason: answer.reason });
        return;
      }
      handle = answer.opened.handle;
      if (!live) {
        void bringIn.close({ handle });
        return;
      }
      if (sha512 !== undefined && answer.opened.sha512?.toLowerCase() !== sha512) {
        void bringIn.close({ handle });
        handle = undefined;
        setBase({ state: 'not-had', said: listFromModrinthWords(name).notTheSame });
        return;
      }
      const names = namespaces.split(' ');
      const listing = baseListingOf(answer.opened, names, host.target.mcVersion);
      const places = await placesOf(host.session.registry.all(), host.target);
      // The mod's sound events, by namespace (names only).
      const soundEvents: Record<string, string[]> = {};
      for (const name of names) {
        const file = `assets/${name}/${places.resource.sounds_file}`;
        if (!listing.jar.some((entry) => entry.path === file)) continue;
        const bytes = await readBaseFile(bringIn, answer.opened.handle, file);
        try {
          soundEvents[name] = soundEventsOf(
            JSON.parse(new TextDecoder().decode(bytes ?? new Uint8Array())),
          );
        } catch {
          soundEvents[name] = [];
        }
      }
      const { entries } = minecraftCatalogue({
        listing,
        places,
        names: null,
        namespaces: names,
        soundEvents,
      });
      if (live) {
        setBase({
          state: 'open',
          handle: answer.opened.handle,
          opened: answer.opened,
          places,
          entries,
          listed: new Set(listing.jar.map((entry) => entry.path)),
        });
      }
    })().catch((error: unknown) => {
      if (live) setBase({ state: 'failed', reason: messageOf(error) });
    });
    return () => {
      live = false;
      if (handle !== undefined) void bringIn.close({ handle });
    };
  }, [opening, name, namespaces, host.target, host.session]);
  if (pinned && opening === null) {
    if (fetching === 'downloading') return { state: 'downloading' };
    if (fetching !== 'idle') return fetching;
    return { state: 'pinned', list };
  }
  return base;
}

// The add-on's part ---------------------------------------------------------------------------

/** A change's name in words. */
function changeName(project: Project, record: MinecraftChangeRecord): string {
  if (record.element === undefined) return assetName(record.asset ?? '');
  for (const namespace of project.namespaces) {
    const element = namespace.elements.find(
      (entry) =>
        entry.id === record.element && (record.kind === undefined || entry.kind === record.kind),
    );
    if (element !== undefined) return displayNameOf(element);
  }
  return record.element;
}

function ChangeRow(props: {
  readonly host: WhatsInModHost;
  readonly addOn: AddOn;
  readonly record: MinecraftChangeRecord;
  readonly view: MinecraftChangesView | null;
}) {
  const { host, addOn, record, view } = props;
  const [comparing, setComparing] = useState(false);
  const words = addOnWords(addOn.name);
  const name = changeName(host.project, record);
  const back = () => {
    const undo = putBack(host.project, putBackTargetOf(record), name, { base: addOn.name });
    if (undo.items.length === 0 && undo.removeAssets.length === 0) return;
    void host.session.applyChangeset(undo.items, undo.label, {
      writes: undo.writes,
      removes: undo.removeAssets,
    });
  };
  return (
    <li className="flex flex-col gap-1" data-testid="add-on-change">
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 text-sm">{name}</span>
        {record.element !== undefined && (
          <button
            type="button"
            className={`${linkClass} cursor-pointer border-0 bg-transparent p-0`}
            onClick={() => {
              const kind =
                record.kind ??
                host.project.namespaces
                  .flatMap((namespace) => namespace.elements)
                  .find((element) => element.id === record.element)?.kind;
              if (kind !== undefined) host.open({ id: record.element as string, kind });
            }}
          >
            Open
          </button>
        )}
        {view !== null && (
          <Button
            aria-expanded={comparing}
            data-testid="add-on-compare"
            onClick={() => setComparing((open) => !open)}
          >
            {words.compare}
          </Button>
        )}
        <Button data-testid="add-on-put-back" onClick={back}>
          {words.putBack}
        </Button>
      </span>
      {comparing && view !== null && (
        <Suspense fallback={null}>
          <CompareView view={view} record={record} project={host.project} base={addOn.name} />
        </Suspense>
      )}
    </li>
  );
}

function AddOnChanges({ host }: WhatsInModPartProps) {
  const addOn = useMemo(() => addOnOf(host.project), [host.project]);
  const base = useBase(host, addOn);
  const [query, setQuery] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  if (addOn === undefined) return null;
  const words = addOnWords(addOn.name);
  const open = base.state === 'open' ? base : null;
  const bringIn = bridge();
  const records =
    open === null ? [] : baseChangesOf(host.project, addOn.namespaces, open.listed, open.places);
  const viewOf = (record: MinecraftChangeRecord): MinecraftChangesView | null =>
    open === null || bringIn === undefined
      ? null
      : {
          mcVersion: host.target.mcVersion,
          records,
          listed: true,
          readMinecraft: (packPath) => readBaseFile(bringIn, open.handle, packPath),
          readAsset: (path) =>
            host.readAsset(record.namespace ?? addOn.namespaces[0] ?? '', path).catch(() => null),
          putBack: async () => undefined,
        };
  const needs =
    open === null
      ? []
      : needLines(requiredModsOf(open.opened.mod?.meta[0])).filter((line) => !line.platform);
  const wanted = query.trim().toLowerCase();
  const shown =
    open === null
      ? []
      : open.entries
          .filter(
            (entry) =>
              wanted === '' ||
              entry.name.toLowerCase().includes(wanted) ||
              entry.id.includes(wanted),
          )
          .slice(0, SHOWN);
  const change = async (entry: MinecraftEntry) => {
    if (open === null || bringIn === undefined) return;
    setSaid(null);
    try {
      const keyed = entry.role === 'language' || entry.how === 'by-key';
      const bytes = keyed ? null : await readBaseFile(bringIn, open.handle, entry.path);
      const sidecar =
        entry.sidecar === undefined
          ? null
          : await readBaseFile(bringIn, open.handle, entry.sidecar);
      const made = changeOf(entry, bytes, host.project, { sidecar, base: addOn.name });
      if (made.items.length > 0 || made.writes.length > 0) {
        await host.session.applyChangeset(made.items, made.label, { writes: made.writes });
      }
      if ('element' in made.opens) host.open({ id: made.opens.element, kind: made.opens.kind });
      else setSaid(`${entry.name} is in your add-on now: change it in the list of pictures.`);
    } catch (error) {
      setSaid(messageOf(error));
    }
  };
  return (
    <div className="flex flex-col gap-3" data-testid="add-on-part">
      <p className="m-0 text-sm">
        <b>{words.banner}.</b> {addOnLine(addOn)}
      </p>
      <p className="m-0 text-muted text-xs">{ADD_ON_NEW_LAND_LINE}</p>
      {needs.length > 0 && (
        <section aria-label="Mods it needs" className="flex flex-col gap-1">
          <p className="m-0 text-sm">
            {addOn.name} needs these mods too: add them to your game yourself.
          </p>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0" data-testid="add-on-needs">
            {needs.map((line) => (
              <li key={line.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span>{line.name}</span>
                <a
                  className={linkClass}
                  href={modrinthSearchLink(line.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Find on Modrinth
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {base.state === 'reading' && <p className="m-0 text-muted text-sm">Reading {addOn.name}…</p>}
      {base.state === 'no-copy' && (
        <p className="m-0 text-muted text-sm">
          Your add-on has no copy of {addOn.name}, so its files cannot be listed here.
        </p>
      )}
      {base.state === 'pinned' && (
        <div className="flex flex-col gap-1" data-testid="add-on-pinned">
          <p className="m-0 text-muted text-sm">{listFromModrinthWords(addOn.name).line}</p>
          <Button className="self-start" data-testid="add-on-list-pinned" onClick={base.list}>
            {listFromModrinthWords(addOn.name).button}
          </Button>
        </div>
      )}
      {base.state === 'downloading' && (
        <p className="m-0 text-muted text-sm" role="status">
          {listFromModrinthWords(addOn.name).downloading}
        </p>
      )}
      {base.state === 'not-had' && (
        <p className="m-0 text-sm" role="alert" data-testid="add-on-pinned-said">
          {base.said}
        </p>
      )}
      {base.state === 'failed' && (
        <p className="m-0 text-sm" role="alert">
          {addOn.name} could not be read: {base.reason}
        </p>
      )}
      {open !== null && (
        <>
          <section aria-label={words.group} className="flex flex-col gap-1">
            <h4 className="m-0 font-medium text-sm">{words.group}</h4>
            {records.length === 0 ? (
              <p className="m-0 text-muted text-sm" data-testid="add-on-no-changes">
                Nothing yet: pick one of {addOn.name}&apos;s files below.
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="add-on-changes">
                {records.map((record) => (
                  <ChangeRow
                    key={`${record.packPath} ${record.kind ?? ''}`}
                    host={host}
                    addOn={addOn}
                    record={record}
                    view={viewOf(record)}
                  />
                ))}
              </ul>
            )}
          </section>
          <section aria-label={`${addOn.name}'s files`} className="flex flex-col gap-1">
            <h4 className="m-0 font-medium text-sm">{addOn.name}&apos;s files</h4>
            <input
              type="search"
              aria-label={`Search ${addOn.name}'s files`}
              placeholder="Search"
              className="rounded border border-border bg-panel px-2 py-1 text-sm"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0" data-testid="add-on-files">
              {shown.map((entry) => (
                <li key={`${entry.path} ${entry.key ?? ''}`} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{entry.name}</span>
                  <Button data-testid="add-on-change-this" onClick={() => void change(entry)}>
                    {words.change}
                  </Button>
                </li>
              ))}
            </ul>
            {said !== null && (
              <p role="status" className="m-0 text-sm" data-testid="add-on-said">
                {said}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export const part: readonly WhatsInModPart[] = [
  {
    id: 'add-on',
    order: 15,
    title: 'Your add-on',
    shows: (_model, host) => addOnOf(host.project) !== undefined,
    Part: AddOnChanges,
  },
  {
    id: 'change-this-mod',
    order: 79,
    title: CHANGE_THIS_MOD,
    shows: (_model, host) =>
      modRecordOf(host.project) !== undefined && addOnOf(host.project) === undefined,
    Part: ChangeThisMod,
  },
];
