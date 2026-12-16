/**
 * **About this mod** and **Its blocks, items and mobs**, parts of the page **What this mod does**
 * (ADR 0151 D10; B1250), found by the page's parts registry (`parts/index.ts`'s glob, B1248).
 *
 * The card: a brought-in mod's own description of itself (its name, version, authors, licence,
 * links, where it runs, what it needs, works with or does not work with, each mod with **Find on
 * Modrinth**), read from the copy of the original in the mod's `original/` folder by main's
 * bring-in process (B1240: the jar opened, its description and Mixin names read, never its
 * code), and the line of a Quilt, Forge or NeoForge mod. The things: the blocks, items and mobs
 * its files name with what each file says and what is set in its code (`bring-in/mod-things.ts`),
 * each fact opening its element in its Studio, where the element's live view follows each edit;
 * the list follows the mod's edits with the page (rebuilt 300 ms after one).
 *
 * The jar's reading ({@link readModFile}) is shared with `code.part.tsx`: one opening a copy.
 *
 * @packageDocumentation
 */

import type { ElementRef, Project } from '@msm/core';
import type { ModMeta } from '@msm/interop';
import { useEffect, useMemo, useState } from 'react';
import type { BringInOpenAnswer, BringInPlatform } from '../../../../shared/bring-in';
import { sourceRecordsOf } from '../../bring-in/add-to-mod';
import {
  loaderLine,
  loaderWords,
  modrinthSearchLink,
  type NeedLine,
  needLines,
} from '../../bring-in/loaders';
import {
  type ModFileInfo,
  type ModThing,
  type ModThings,
  modFileInfo,
  modThingCount,
  modThings,
} from '../../bring-in/mod-things';
import { originalCopyPath, type SourceRecord } from '../../bring-in/source-record';
import { LicenceLine } from '../../components/bring-in/LicenceLine';
import { secondaryButtonClass } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The parts' places on the page (B1248's table: 80 to 89). */
export const MOD_CARD_PART = Object.freeze({ id: 'mod-card', title: 'About this mod', order: 80 });
export const MOD_THINGS_PART = Object.freeze({
  id: 'mod-things',
  title: 'Its blocks, items and mobs',
  order: 82,
});

/** At most this many things of one kind show until **Show all** is pressed. */
export const MOD_THINGS_SHOWN = 100;

const headingClass = 'm-0 font-semibold text-sm';
const linkClass = 'text-accent text-sm underline-offset-2 hover:underline';

// The mod's jar --------------------------------------------------------------------------------

/** The record of a mod brought in whole (a Fabric, Quilt, Forge or NeoForge jar), or `undefined`. */
export function modRecordOf(project: Pick<Project, 'settings'>): SourceRecord | undefined {
  return sourceRecordsOf(project.settings).find(
    (record) => record.base === undefined && record.kind.endsWith('-mod'),
  );
}

/** What reading the jar found. */
export type ModFileState =
  /** Not a brought-in mod. */
  | { readonly state: 'none' }
  | { readonly state: 'reading'; readonly record: SourceRecord }
  /** No copy of the original was kept (over 256 MB), or the mod is not saved. */
  | { readonly state: 'no-copy'; readonly record: SourceRecord }
  | { readonly state: 'unreadable'; readonly record: SourceRecord; readonly reason: string }
  | { readonly state: 'read'; readonly record: SourceRecord; readonly info: ModFileInfo };

/** Opens a pack or mod by its path through main (`bringIn.open`), and closes it. */
export interface ModFileOpener {
  open(path: string): Promise<BringInOpenAnswer>;
  close(handle: string): Promise<void>;
}

/** The window's opener, or `undefined` without the bridge (tests, the browser). */
function windowOpener(): ModFileOpener | undefined {
  const bringIn = (globalThis as { msm?: { bringIn?: Pick<BringInPlatform, 'open' | 'close'> } })
    .msm?.bringIn;
  if (bringIn === undefined) return undefined;
  return {
    open: (path) => bringIn.open({ source: { type: 'path', path } }),
    close: (handle) => bringIn.close({ handle }),
  };
}

type ReadAnswer = { ok: true; info: ModFileInfo } | { ok: false; reason: string };

/** Readings by the copy's path and hash: both parts, and every rebuild, share one opening. */
const readings = new Map<string, Promise<ReadAnswer>>();

/** Forgets every reading (tests). */
export function forgetModFileReadings(): void {
  readings.clear();
}

/**
 * Reads the copy of a mod's original jar once for its description, Mixin names and file list
 * (B1240's process does the reading; nothing of the jar's code is read).
 */
export function readModFile(
  path: string,
  sha512: string,
  opener: ModFileOpener,
): Promise<ReadAnswer> {
  const key = `${sha512} ${path}`;
  const known = readings.get(key);
  if (known !== undefined) return known;
  const reading = (async (): Promise<ReadAnswer> => {
    const answer = await opener.open(path);
    if (!answer.ok) return { ok: false, reason: answer.reason };
    try {
      const info = modFileInfo(answer.opened);
      return info === null
        ? { ok: false, reason: 'The copy of the original is not a mod.' }
        : { ok: true, info };
    } finally {
      await opener.close(answer.opened.handle);
    }
  })().catch(
    (error: unknown): ReadAnswer => ({
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  readings.set(key, reading);
  // A failed reading is tried again next time.
  void reading.then((answer) => {
    if (!answer.ok) readings.delete(key);
  });
  return reading;
}

/** What the parts read of the page's host. */
export type ModHost = Pick<WhatsInModHost, 'project' | 'root'>;

/** The state of the mod's jar for a part, read when the part mounts or the mod changes. */
export function useModFile(host: ModHost, opener?: ModFileOpener): ModFileState {
  const record = useMemo(() => modRecordOf(host.project), [host.project]);
  const [answer, setAnswer] = useState<{ key: string; read: ReadAnswer } | null>(null);
  const [own] = useState(windowOpener);
  const using = opener ?? own;
  const copy = record === undefined ? undefined : originalCopyPath(record.fileName);
  const path = copy === undefined || host.root === null ? undefined : `${host.root}/${copy}`;
  const sha512 = record?.sha512;
  const key = sha512 === undefined || path === undefined ? '' : `${sha512} ${path}`;
  // Keyed by the copy's hash and path, never the record object: an edit to the mod makes a new
  // project (and record) without changing the jar.
  useEffect(() => {
    if (sha512 === undefined || path === undefined || using === undefined) return;
    let live = true;
    void readModFile(path, sha512, using).then((read) => {
      if (live) setAnswer({ key: `${sha512} ${path}`, read });
    });
    return () => {
      live = false;
    };
  }, [sha512, path, using]);
  if (record === undefined) return { state: 'none' };
  if (path === undefined || using === undefined) return { state: 'no-copy', record };
  if (answer === null || answer.key !== key) return { state: 'reading', record };
  return answer.read.ok
    ? { state: 'read', record, info: answer.read.info }
    : { state: 'unreadable', record, reason: answer.read.reason };
}

// The card -------------------------------------------------------------------------------------

/** A contact link's words, by its key in the mod's description. */
function contactWords(key: string): string {
  switch (key) {
    case 'homepage':
      return 'Its home page';
    case 'sources':
      return 'Its source code';
    case 'issues':
      return 'Report a problem';
    case 'discord':
    case 'irc':
    case 'email':
      return 'Talk to its makers';
    default:
      return `Its ${key.replace(/[-_]+/g, ' ')} page`;
  }
}

/** A link a mod names, when it is a web address (`http:` or `https:`), else `null`. */
export function webLink(value: string | undefined): string | null {
  if (value === undefined) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Where a mod runs, in words, or `undefined` for both sides. */
export function environmentWords(environment: string | null): string | undefined {
  if (environment === 'client') return 'Runs on players’ computers only, not on servers.';
  if (environment === 'server') return 'Runs on servers only.';
  return undefined;
}

function Needs(props: { title: string; lines: readonly NeedLine[]; testId: string }) {
  if (props.lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-1" data-testid={props.testId}>
      <h4 className={headingClass}>{props.title}</h4>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
        {props.lines.map((line) => (
          <li
            key={line.id}
            className="flex flex-wrap items-baseline gap-x-2"
            data-testid="mod-need"
          >
            <span>
              <span className="font-medium">{line.name}</span>
              {line.versions === '' ? null : <span className="text-muted"> {line.versions}</span>}
            </span>
            {line.platform ? null : (
              <a
                href={modrinthSearchLink(line.id)}
                target="_blank"
                rel="noreferrer"
                className={`${linkClass} text-xs`}
                data-testid="mod-need-find"
              >
                Find on Modrinth
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The version the card's loader line reads (a NeoForge mod plays where NeoForge has a build). */
type CardTarget = Pick<WhatsInModHost['target'], 'mcVersion' | 'neoforge'>;

function MetaCard(props: { meta: ModMeta; author: string | null; target?: CardTarget }) {
  const { meta } = props;
  const loader = loaderLine(meta.loader, props.target);
  const runs = environmentWords(meta.environment);
  const links = Object.entries(meta.contact).flatMap(([key, value]) => {
    const link = webLink(value);
    return link === null ? [] : [{ key, link }];
  });
  return (
    <li
      className="flex flex-col gap-2 rounded border border-border bg-panel px-2 py-1.5"
      data-testid="mod-card-meta"
    >
      <span className="text-sm">
        <span className="font-medium">{meta.name ?? meta.id}</span>
        {meta.version === null ? null : <span className="text-muted"> {meta.version}</span>}
        {meta.authors.length > 0 ? <> by {meta.authors.join(', ')}</> : null}
      </span>
      {meta.description === null || meta.description.trim() === '' ? null : (
        <p className="m-0 text-sm">{meta.description.trim()}</p>
      )}
      <span className="text-muted text-xs">A {loaderWords(meta.loader)} mod.</span>
      {loader === undefined ? null : (
        <p className="m-0 text-sm" data-testid="mod-card-loader">
          {loader}
        </p>
      )}
      {runs === undefined ? null : <p className="m-0 text-sm">{runs}</p>}
      <LicenceLine
        licenceId={meta.licences[0] ?? null}
        author={props.author}
        testId="mod-card-licence"
      />
      {links.length === 0 ? null : (
        <span className="flex flex-wrap gap-x-3">
          {links.map(({ key, link }) => (
            <a key={key} href={link} target="_blank" rel="noreferrer" className={linkClass}>
              {contactWords(key)}
            </a>
          ))}
        </span>
      )}
      <Needs title="It needs" lines={needLines(meta.depends)} testId="mod-card-needs" />
      <Needs
        title="It works best with"
        lines={needLines(meta.recommends)}
        testId="mod-card-recommends"
      />
      <Needs title="It works with" lines={needLines(meta.suggests)} testId="mod-card-suggests" />
      <Needs
        title="It does not work with"
        lines={needLines(meta.breaks)}
        testId="mod-card-breaks"
      />
    </li>
  );
}

/** The card for a mod's jar state (exported for the tests). */
export function ModCard(props: { readonly file: ModFileState; readonly target?: CardTarget }) {
  const { file } = props;
  if (file.state === 'none') return null;
  const { record } = file;
  return (
    <section
      aria-label={MOD_CARD_PART.title}
      className="flex flex-col gap-2"
      data-testid="mod-card"
      data-state={file.state}
    >
      {file.state === 'reading' ? (
        <p className="m-0 text-muted text-sm">Reading the mod’s own description…</p>
      ) : file.state === 'read' ? (
        <>
          {file.info.mod.meta.length === 0 ? (
            <p className="m-0 text-sm">The mod does not describe itself.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {file.info.mod.meta.map((meta) => (
                <MetaCard
                  key={meta.id}
                  meta={meta}
                  author={record.authors[0] ?? null}
                  {...(props.target === undefined ? {} : { target: props.target })}
                />
              ))}
            </ul>
          )}
          {file.info.mod.problems.map((problem) => (
            <p key={problem} className="m-0 text-muted text-sm">
              {problem}
            </p>
          ))}
        </>
      ) : (
        <>
          <p className="m-0 text-sm">
            <span className="font-medium">{record.name}</span>
            {record.version === undefined ? null : (
              <span className="text-muted"> {record.version}</span>
            )}
            {record.authors.length > 0 ? <> by {record.authors.join(', ')}</> : null}
          </p>
          <p className="m-0 text-muted text-sm" data-testid="mod-card-unread">
            {file.state === 'no-copy'
              ? 'No copy of the original was kept, so its own description cannot be shown.'
              : `Its own description could not be read. ${file.reason}`}
          </p>
        </>
      )}
    </section>
  );
}

function ModCardOnPage(props: WhatsInModPartProps) {
  const file = useModFile(props.host);
  return <ModCard file={file} target={props.host.target} />;
}

// The things -----------------------------------------------------------------------------------

/** The mod's own namespaces (Minecraft's is never a mod's own). */
export function ownNamespaces(project: Pick<Project, 'namespaces'>): string[] {
  return project.namespaces.map((ns) => ns.name).filter((name) => name !== 'minecraft');
}

/** The things of each saved project, worked out once (the part's `shows` and the part share it). */
const thingsOf = new WeakMap<Project, ModThings>();

/** The blocks, items and mobs the mod's files name. */
export function projectThings(project: Project): ModThings {
  let things = thingsOf.get(project);
  if (things === undefined) {
    things = modThings(project, ownNamespaces(project));
    thingsOf.set(project, things);
  }
  return things;
}

function ThingList(props: {
  heading: string;
  kind: string;
  things: readonly ModThing[];
  onOpen: (ref: ElementRef) => void;
}) {
  const [all, setAll] = useState(false);
  if (props.things.length === 0) return null;
  const shown = all ? props.things : props.things.slice(0, MOD_THINGS_SHOWN);
  return (
    <div className="flex flex-col gap-1" data-testid={`mod-things-${props.kind}`}>
      <h4 className={headingClass}>
        {props.heading} ({props.things.length})
      </h4>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {shown.map((thing) => (
          <li key={thing.key} className="flex flex-col gap-0.5 text-sm" data-testid="mod-thing">
            <span className="font-medium">{thing.name}</span>
            {thing.facts.map((fact) => (
              <span key={fact.sentence} className="flex flex-wrap items-baseline gap-x-2">
                <span>{fact.sentence}</span>
                {fact.open.length === 0 ? null : (
                  <button
                    type="button"
                    className={`${linkClass} cursor-pointer border-0 bg-transparent p-0 text-xs`}
                    onClick={() => props.onOpen(fact.open[0] as ElementRef)}
                    data-testid="mod-thing-open"
                  >
                    Open
                  </button>
                )}
              </span>
            ))}
            <span className="text-muted text-xs">{thing.inCode}</span>
          </li>
        ))}
      </ul>
      {all || props.things.length <= MOD_THINGS_SHOWN ? null : (
        <button
          type="button"
          className={`${secondaryButtonClass} self-start`}
          onClick={() => setAll(true)}
        >
          Show all {props.things.length}
        </button>
      )}
    </div>
  );
}

/** The things list (exported for the tests). */
export function ModThingsList(props: {
  readonly things: ModThings;
  readonly onOpen: (ref: ElementRef) => void;
}) {
  const { things } = props;
  return (
    <section
      aria-label={MOD_THINGS_PART.title}
      className="flex flex-col gap-3"
      data-testid="mod-things"
    >
      <p className="m-0 text-muted text-sm">
        A mod makes its blocks, items and mobs in its code; these are the ones its files name, with
        what each file says. Play once to see the game’s own numbers for them.
      </p>
      <ThingList heading="Blocks" kind="blocks" things={things.blocks} onOpen={props.onOpen} />
      <ThingList heading="Items" kind="items" things={things.items} onOpen={props.onOpen} />
      <ThingList heading="Mobs" kind="mobs" things={things.mobs} onOpen={props.onOpen} />
      <MoreOptions storageKey="mod-things" autoOpen={false}>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 font-mono text-muted text-xs">
          {[...things.blocks, ...things.items, ...things.mobs].map((thing) => (
            <li key={thing.key} className="break-all">
              {thing.id}
            </li>
          ))}
        </ul>
      </MoreOptions>
    </section>
  );
}

function ModThingsOnPage(props: WhatsInModPartProps) {
  const { host } = props;
  const things = projectThings(host.project);
  return <ModThingsList things={things} onOpen={(ref) => host.open(ref)} />;
}

export const part: readonly WhatsInModPart[] = [
  {
    ...MOD_CARD_PART,
    shows: (_model, host) => modRecordOf(host.project) !== undefined,
    Part: ModCardOnPage,
  },
  {
    ...MOD_THINGS_PART,
    shows: (_model, host) =>
      modRecordOf(host.project) !== undefined && modThingCount(projectThings(host.project)) > 0,
    Part: ModThingsOnPage,
  },
];
