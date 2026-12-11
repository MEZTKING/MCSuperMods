/**
 * Tag Studio: edits a tag file (`{ replace?, values: (id | { id, required })[] }`). Its common
 * section (ADR 0148 D1, B1194) lists the members by name with their pictures, to reorder,
 * remove and add from the ThingPicker; its More options hold the `replace` switch and the
 * ordered entry list by id with `#tag` suggestions and each entry's Optional. Presentational:
 * props and callbacks only. With {@link TagStudioProps.live} it shows **Everything in it**
 * beside the editor (B612): the live view of the tag resolved as the game loads it, again
 * 150 ms after each edit (`liveviews/data/tag/TagMembers.tsx`, loaded when first shown).
 *
 * A change of one of Minecraft's own tags (ADR 0150 D3, B1228; `tag/minecraft-tag.ts`) shows
 * Minecraft's entries from the user's game, each to keep or take out, and the user's additions:
 * the change writes only the additions while every entry of Minecraft's stays, and the whole list
 * with `replace` once one is taken out, with the sentence that other mods' entries go too.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { lazy, Suspense, useContext, useMemo, useState } from 'react';
import {
  ThingIcon,
  ThingPicker,
  type ThingPicture,
  type ThingPictures,
  type ThingSort,
  thingSections,
  vanillaPicturePaths,
} from '../components/thing-picker/ThingPicker';
import { Button, buttonClass, iconButtonClass } from '../components/ui/Button';
import {
  type ChangeOptions,
  type FormProblem,
  IdDraftInput,
  IdInput,
  idSuggestions,
  isWithin,
  ProblemList,
  type SuggestIds,
} from '../forms';
import { createVanillaDataReader, NOT_SET_UP_VANILLA_DATA } from '../liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../liveviews/view-prefs';
import { useUiStore } from '../store/ui-store';
import { useBlocksItemsStudioHost } from './blocks-items/host';
import { type PlainThings, PlainThingsContext, plainIdWords, registrySort } from './plain-things';
import {
  changeData,
  type MinecraftTag,
  TAG_ADDS_WORDS,
  TAG_REPLACES_WORDS,
  tagChangeParts,
  useMinecraftTag,
} from './tag/minecraft-tag';
import { Section } from './worldgen/parts';

const TagMembersView = lazy(() =>
  import('../liveviews/data/tag/TagMembers').then((module) => ({ default: module.TagMembersView })),
);

type JsonObject = { [key: string]: Json };

/** One tag entry as the Studio shows it. */
export interface TagEntry {
  id: string;
  /** `false` only for the `{ id, required: false }` form. */
  required: boolean;
}

/** Reads a tag value entry (a string, or `{ id, required }`); `undefined` when malformed. */
export function readTagEntry(value: Json | undefined): TagEntry | undefined {
  if (typeof value === 'string') return { id: value, required: true };
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const id = value.id;
    if (typeof id !== 'string') return undefined;
    return { id, required: value.required !== false };
  }
  return undefined;
}

/** Writes an entry back: a plain string unless it is optional. */
export function writeTagEntry(entry: TagEntry): Json {
  return entry.required ? entry.id : { id: entry.id, required: false };
}

/** What the Tag Studio needs to show the tag live beside the editor (B612). */
export interface TagStudioLive {
  readonly project: Project;
  readonly element: Element;
  /** The project's Minecraft version (vanilla's tags are read for it), or `null`. */
  readonly mcVersion: string | null;
  /** Every id of the tag's registry (the session's registry index), or `null` while loading. */
  readonly registryIds: readonly string[] | null;
}

/** The words shown when the Minecraft folder is asked for from the Studio. */
export const TAG_SET_UP_WORDS =
  'Open Settings and choose your Minecraft folder to see Minecraft’s own tags here.';

/** Splits a jar path `assets/<ns>/<rest>` for the host's project asset reader. */
function projectAssetPath(path: string): { namespace: string; rest: string } | null {
  const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
  return match === null ? null : { namespace: match[1] as string, rest: match[2] as string };
}

/** The live view beside the editor. */
function TagLive({ live }: { live: TagStudioLive }) {
  const host = useBlocksItemsStudioHost();
  const vanillaAssets = host?.modelPreview?.vanilla ?? null;
  const readAsset = host?.modelPreview?.readProjectAsset;
  const { mcVersion } = live;
  const cacheReady = vanillaAssets !== null;
  const vanilla = useMemo(
    () =>
      cacheReady && mcVersion !== null
        ? createVanillaDataReader({ mcVersion })
        : NOT_SET_UP_VANILLA_DATA,
    [cacheReady, mcVersion],
  );
  const readProject = useMemo(
    () =>
      readAsset === undefined
        ? undefined
        : (path: string) => {
            const parts = projectAssetPath(path);
            return parts === null
              ? Promise.resolve(null)
              : readAsset(parts.namespace, parts.rest).catch(() => null);
          },
    [readAsset],
  );
  return (
    <aside
      aria-label="Everything in it"
      data-testid="tag-studio-live"
      className="min-w-72 flex-1 rounded border border-border p-2"
    >
      <Suspense fallback={<p className="text-sm text-muted">Loading view…</p>}>
        <TagMembersView
          project={live.project}
          element={live.element}
          vanilla={vanilla}
          vanillaAssets={vanillaAssets}
          registryIds={live.registryIds}
          {...(readProject === undefined ? {} : { readProject })}
          preferences={DEFAULT_PREFS}
          onPreferences={() => {}}
          onSetup={() => useUiStore.getState().setMessage({ kind: 'info', text: TAG_SET_UP_WORDS })}
        />
      </Suspense>
    </aside>
  );
}

export interface TagStudioProps {
  data: Json;
  /** The registry the tag lists (`item`, `block`, ...); `#` entries are `tag/<registry>` ids. */
  registry: string;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
  /** Registry ids starting with a prefix, e.g. `suggest('item', 'minecraft:st')`. */
  suggest?: SuggestIds;
  problems?: readonly FormProblem[];
  /** Shows the tag live beside the editor; without it, the editor alone. */
  live?: TagStudioLive;
}

export function TagStudio(props: TagStudioProps) {
  const minecraftTag = useMinecraftTag(props.live?.element);
  const editor = <TagEditor {...props} minecraftTag={minecraftTag} />;
  if (props.live === undefined) return editor;
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-72 flex-1">{editor}</div>
      <TagLive live={props.live} />
    </div>
  );
}

/** A registry in words: `worldgen/biome` reads "biome", `entity_type` "entity type". */
export function registryWords(registry: string): string {
  const last = registry.split('/').pop() ?? registry;
  return last.replace(/_/g, ' ');
}

/** Where a member's picture may come from: a project texture, else vanilla's; `null` for a tag. */
export function memberPicture(
  things: PlainThings | null,
  id: string,
  sort: ThingSort | undefined,
): ThingPicture | null {
  if (sort === undefined || id.startsWith('#') || !id.includes(':')) return null;
  const at = id.indexOf(':');
  const namespace = id.slice(0, at);
  const path = id.slice(at + 1);
  const folder = things?.texturesFolder ?? 'textures';
  if (namespace !== 'minecraft') {
    const assets =
      things?.project.namespaces.find((entry) => entry.name === namespace)?.assets ?? [];
    const found = ['item', 'block']
      .map((kind) => `${folder}/${kind}/${path}.png`)
      .find((candidate) => assets.some((asset) => asset.path === candidate));
    return found === undefined
      ? null
      : { from: 'project', assetPath: `assets/${namespace}/${found}` };
  }
  return { from: 'vanilla', paths: vanillaPicturePaths(id, sort, folder) };
}

/** The members by name, each with its picture; Add through the ThingPicker where it has a sort. */
function MemberList({
  values,
  registry,
  onChange,
  problems,
}: {
  values: readonly Json[];
  registry: string;
  onChange: TagStudioProps['onChange'];
  problems: readonly FormProblem[];
}) {
  const things = useContext(PlainThingsContext);
  const host = useBlocksItemsStudioHost();
  const [open, setOpen] = useState(false);
  const sort = registrySort(registry);
  const vanilla = host?.modelPreview?.vanilla ?? null;
  const pictures = useMemo<ThingPictures | null>(
    () =>
      host === null
        ? null
        : {
            project: host.thumbnail,
            revision: host.revision,
            ...(vanilla === null
              ? {}
              : { vanilla: (path: string) => vanilla.readAsset(path).catch(() => null) }),
          },
    [host, vanilla],
  );
  const sections = useMemo(
    () =>
      open && things !== null && sort !== undefined
        ? thingSections({
            project: things.project,
            registries: things.registries,
            sort,
            texturesFolder: things.texturesFolder,
          })
        : [],
    [open, things, sort],
  );
  const move = (from: number, to: number) => {
    const next = [...values];
    const [entry] = next.splice(from, 1);
    if (entry === undefined) return;
    next.splice(to, 0, entry);
    onChange('/values', next);
  };
  const add = (id: string) => {
    if (values.some((value) => readTagEntry(value)?.id === id)) return;
    if (values.length > 0) onChange('/values/-', id);
    else onChange('/values', [id]);
  };
  const own = (pointer: string) => problems.filter((problem) => isWithin(problem.path, pointer));
  return (
    <div className="flex flex-col gap-1">
      {values.length === 0 && <p className="text-muted text-sm">Nothing in it yet.</p>}
      <ol aria-label="What is in it" className="m-0 flex list-none flex-col gap-1 p-0">
        {values.map((value, index) => {
          const entry = readTagEntry(value);
          const pointer = `/values/${index}`;
          const words =
            entry === undefined
              ? `Entry ${index + 1} (written oddly)`
              : plainIdWords(
                  things?.project,
                  entry.id,
                  entry.id.startsWith('#') ? undefined : sort,
                );
          return (
            <li
              key={index}
              data-testid={`tag-studio-member-${index}`}
              className="flex flex-col gap-0.5"
            >
              <div className="flex items-center gap-1.5">
                <span className="flex size-6 shrink-0 items-center justify-center">
                  {sort !== undefined && entry !== undefined && (
                    <ThingIcon
                      sort={sort}
                      picture={memberPicture(things, entry.id, sort)}
                      pictures={pictures}
                      size={24}
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{words}</span>
                <button
                  type="button"
                  aria-label={`Move ${words} up`}
                  className={iconButtonClass}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${words} down`}
                  className={iconButtonClass}
                  disabled={index === values.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${words}`}
                  className={iconButtonClass}
                  onClick={() => onChange(pointer, undefined)}
                >
                  <X size={12} aria-hidden />
                </button>
              </div>
              <ProblemList problems={own(pointer)} />
            </li>
          );
        })}
      </ol>
      {sort !== undefined && things !== null ? (
        <div>
          <button
            type="button"
            className={buttonClass}
            data-testid="tag-studio-member-add"
            onClick={() => setOpen(true)}
          >
            <Plus size={12} aria-hidden />
            Add
          </button>
        </div>
      ) : (
        <p className="text-muted text-xs">Add more under More options.</p>
      )}
      {open && sort !== undefined && (
        <ThingPicker
          title={`Add to this ${registryWords(registry)} group`}
          sort={sort}
          sections={sections}
          pictures={pictures}
          onCancel={() => setOpen(false)}
          onPick={(id) => {
            setOpen(false);
            if (id !== null) add(id);
          }}
        />
      )}
    </div>
  );
}

/** `list` with one edit of the member list's (`/values`, `/values/-`, `/values/<n>`) applied. */
export function editList(list: readonly Json[], pointer: string, value: Json | undefined): Json[] {
  if (pointer === '/values') return Array.isArray(value) ? [...value] : [];
  const next = [...list];
  const at = pointer.slice('/values/'.length);
  if (at === '-') {
    if (value !== undefined) next.push(value);
  } else if (value === undefined) {
    next.splice(Number(at), 1);
  } else {
    next[Number(at)] = value;
  }
  return next;
}

/** A change of Minecraft's tag: Minecraft's entries to keep or take out, and the user's own. */
function ChangeMembers({
  minecraftValues,
  data,
  registry,
  onChange,
  problems,
}: {
  minecraftValues: readonly Json[];
  data: Json;
  registry: string;
  onChange: TagStudioProps['onChange'];
  problems: readonly FormProblem[];
}) {
  const things = useContext(PlainThingsContext);
  const parts = tagChangeParts(minecraftValues, data);
  const kept = new Set(parts.minecraft.filter((member) => member.kept).map((member) => member.id));
  const sort = registrySort(registry);
  const write = (nextKept: ReadonlySet<string>, added: readonly Json[]) =>
    onChange('', changeData(minecraftValues, nextKept, added));
  const toggle = (id: string) => {
    const next = new Set(kept);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    write(next, parts.added);
  };
  return (
    <div className="flex flex-col gap-2" data-testid="tag-change">
      <h4 className="font-medium text-sm">Minecraft&apos;s entries</h4>
      <ul aria-label="Minecraft's entries" className="m-0 flex list-none flex-col gap-1 p-0">
        {parts.minecraft.map((member) => {
          const words = plainIdWords(
            things?.project,
            member.id,
            member.id.startsWith('#') ? undefined : sort,
          );
          return (
            <li
              key={member.id}
              data-testid="tag-minecraft-entry"
              data-kept={member.kept}
              className="flex items-center gap-1.5 text-sm"
            >
              <span
                className={`min-w-0 flex-1 truncate ${member.kept ? '' : 'text-muted line-through'}`}
              >
                {words}
              </span>
              <button
                type="button"
                className={buttonClass}
                aria-label={member.kept ? `Take ${words} out` : `Put ${words} back`}
                onClick={() => toggle(member.id)}
              >
                {member.kept ? 'Take out' : 'Put back'}
              </button>
            </li>
          );
        })}
      </ul>
      <h4 className="font-medium text-sm">Added by you</h4>
      <MemberList
        values={parts.added}
        registry={registry}
        onChange={(pointer, value) => write(kept, editList(parts.added, pointer, value))}
        problems={problems}
      />
      <p
        className="text-muted text-xs"
        data-testid="tag-change-line"
        data-replaces={parts.replaces}
      >
        {parts.replaces ? TAG_REPLACES_WORDS : TAG_ADDS_WORDS}
      </p>
    </div>
  );
}

function TagEditor({
  data,
  registry,
  onChange,
  suggest,
  problems,
  minecraftTag,
}: TagStudioProps & { minecraftTag?: MinecraftTag }) {
  const tag: JsonObject =
    typeof data === 'object' && data !== null && !Array.isArray(data) ? data : {};
  const values: Json[] = Array.isArray(tag.values) ? tag.values : [];
  const [draft, setDraft] = useState('');
  const suggestions = (text: string) => idSuggestions(suggest, registry, text);

  const setValues = (next: Json[]) => onChange('/values', next);
  const add = () => {
    const id = draft.trim();
    if (id === '') return;
    if (Array.isArray(tag.values)) onChange('/values/-', id);
    else setValues([id]);
    setDraft('');
  };
  const move = (from: number, to: number) => {
    const next = [...values];
    const [entry] = next.splice(from, 1);
    if (entry === undefined) return;
    next.splice(to, 0, entry);
    setValues(next);
  };
  const own = (pointer: string) =>
    (problems ?? []).filter((problem) => isWithin(problem.path, pointer));

  return (
    <section
      aria-label={`${registryWords(registry)} group`}
      data-testid="tag-studio"
      className="flex flex-col gap-2 px-2"
    >
      <Section
        title="What is in it"
        testId="tag-studio-members"
        why="The things this group stands for, wherever the game asks for one of them."
        more={
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                data-testid="tag-replace"
                checked={tag.replace === true}
                onChange={(event) => onChange('/replace', event.target.checked)}
              />
              Replace entries from lower-priority packs
            </label>
            <ProblemList problems={own('/replace')} />
            <ol aria-label="Entries" className="flex flex-col gap-1">
              {values.map((value, index) => {
                const entry = readTagEntry(value);
                const pointer = `/values/${index}`;
                const name = `Entry ${index + 1}`;
                return (
                  <li
                    key={index}
                    data-testid={`tag-entry-${index}`}
                    className="flex flex-col gap-0.5"
                  >
                    <div className="flex items-center gap-1">
                      {entry === undefined ? (
                        <code className="text-error text-xs">{JSON.stringify(value)}</code>
                      ) : (
                        <>
                          <IdInput
                            value={entry.id}
                            onCommit={(text) =>
                              onChange(pointer, writeTagEntry({ ...entry, id: text.trim() }))
                            }
                            suggestions={suggestions}
                            label={name}
                            invalid={own(pointer).some((problem) => problem.severity === 'error')}
                            className="max-w-80 font-mono"
                          />
                          <label className="flex shrink-0 items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              aria-label={`${name} optional`}
                              checked={!entry.required}
                              onChange={(event) =>
                                onChange(
                                  pointer,
                                  writeTagEntry({ ...entry, required: !event.target.checked }),
                                )
                              }
                            />
                            Optional
                          </label>
                        </>
                      )}
                      <button
                        type="button"
                        aria-label={`Move ${name} up`}
                        className={iconButtonClass}
                        disabled={index === 0}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUp size={12} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${name} down`}
                        className={iconButtonClass}
                        disabled={index === values.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDown size={12} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        className={iconButtonClass}
                        onClick={() => onChange(pointer, undefined)}
                      >
                        <X size={12} aria-hidden />
                      </button>
                    </div>
                    <ProblemList problems={own(pointer)} />
                  </li>
                );
              })}
            </ol>
            {values.length === 0 && <p className="text-muted text-sm">No entries yet.</p>}
            <div className="flex items-center gap-1">
              <IdDraftInput
                value={draft}
                onChange={setDraft}
                onSubmit={add}
                suggestions={suggestions}
                label="New entry"
                testId="tag-new-entry"
                placeholder={`minecraft:... or #minecraft:...`}
                className="max-w-80 font-mono"
              />
              <Button
                className="text-xs"
                data-testid="tag-add"
                onClick={add}
                disabled={draft.trim() === ''}
              >
                <Plus size={12} aria-hidden />
                Add
              </Button>
            </div>
          </div>
        }
      >
        {minecraftTag?.state === 'ready' ? (
          <ChangeMembers
            minecraftValues={minecraftTag.values}
            data={data}
            registry={registry}
            onChange={onChange}
            problems={[]}
          />
        ) : (
          <MemberList
            values={values}
            registry={registry}
            onChange={onChange}
            problems={problems ?? []}
          />
        )}
      </Section>
      <ProblemList
        problems={(problems ?? []).filter(
          (problem) => problem.path === '' || problem.path === '/values',
        )}
      />
    </section>
  );
}
