/**
 * The Sounds Studio (ADR 0150 D4; B1227) for `minecraft:sounds`, a chunk of its own.
 *
 * - **A change of Minecraft's sounds** (the `minecraft` namespace): each changed event in words
 *   (its subtitle, Play for Minecraft's and for yours), Minecraft's files from the user's own
 *   `sounds.json` each with **Play** and **Leave it out** or **Keep Minecraft's**, the user's own
 *   sounds, **Replace with my sound…**, **Add my sound…** and **Keep Minecraft's**, and the
 *   subtitle in words. The element holds only the changed events (`sound-change.ts`). An event the
 *   picker opened (its pointer) or the search found is shown before it is changed; the first edit
 *   writes it. **Change another of Minecraft's sounds** searches Minecraft's events.
 * - **The user's own sounds** (another namespace): each event in words with its subtitle and
 *   files, each with Play.
 *
 * Both have **Start from Minecraft's sound…** (the picker on Sounds, D3). Minecraft's sound files
 * are never copied: they are named and played in place (D4); the user's own come from files the
 * user picks, brought into the user's own namespace in the same undo step as the event's change.
 *
 * Test ids: `sounds-studio`, `sounds-not-set-up`, `sounds-event-<key>`, `sounds-mc-file-<key>-<n>`,
 * `sounds-keep-file-<key>-<n>`, `sounds-leave-file-<key>-<n>`, `sounds-own-<key>-<n>`,
 * `sounds-own-out-<key>-<n>`, `sounds-replace-<key>`, `sounds-add-<key>`, `sounds-keep-<key>`,
 * `sounds-play-minecraft-<key>`, `sounds-play-yours-<key>`, `sounds-subtitle-<key>`,
 * `sounds-find-search`, `sounds-find-<key>`, `sounds-start-from`, `sounds-error`.
 *
 * @packageDocumentation
 */

import { findElement, type Json, type Project, type ResourceLocation } from '@msm/core';
import { useEffect, useId, useMemo, useState } from 'react';
import { useSoundSources } from '../../audio/provider';
import { SoundPlayButton } from '../../audio/SoundPlayButton';
import { openMinecraftFiles } from '../../components/minecraft-files/open';
import { Button } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { inputClass } from '../../forms';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { useMinecraftLanguage } from '../lang/minecraft-language';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import {
  addOwn,
  bringInSound,
  eventData,
  eventModel,
  eventPointer,
  eventWords,
  findEvents,
  keepMinecraft,
  keyItem,
  MINECRAFT,
  minecraftEventNames,
  minecraftEventOf,
  ownNamespaceOf,
  replaceWith,
  type SoundEventModel,
  type SoundEventWish,
  setKept,
  withoutMinecraftSounds,
  withoutOwn,
} from './sound-change';

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The line shown when Minecraft's sounds cannot be read. */
export const SOUNDS_NOT_SET_UP_WORDS =
  "Minecraft's sounds come from your own Minecraft: set up the Minecraft folder first.";

/** The language whose lines give a subtitle its words. */
const SUBTITLE_LANGUAGE = 'en_us';

/** What the Studio reads of Minecraft's `sounds.json`. */
type VanillaState =
  | { readonly state: 'loading' }
  | { readonly state: 'not-set-up' }
  | { readonly state: 'ready'; readonly sounds: Json };

/** Minecraft's `sounds.json` from the user's own game (parsed once by the shared reader). */
function useMinecraftSounds(): VanillaState {
  const { sounds } = useSoundSources();
  const [state, setState] = useState<VanillaState>({ state: 'loading' });
  useEffect(() => {
    if (sounds === null) {
      setState({ state: 'not-set-up' });
      return;
    }
    let live = true;
    void sounds.soundsJson().then(
      (json) => {
        if (live)
          setState(json === null ? { state: 'not-set-up' } : { state: 'ready', sounds: json });
      },
      () => {
        if (live) setState({ state: 'not-set-up' });
      },
    );
    return () => {
      live = false;
    };
  }, [sounds]);
  return state;
}

/** The project's own lines of language `code` (every namespace's, the game merges them all). */
function projectLines(project: Project, code: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'minecraft:lang' || !element.id.endsWith(`:${code}`)) continue;
      if (!isObject(element.data)) continue;
      for (const [key, value] of Object.entries(element.data)) {
        if (typeof value === 'string') out[key] = value;
      }
    }
  }
  return out;
}

/** A picked `.ogg` file through the app's file dialog, or `undefined` when none was picked. */
async function pickSound(): Promise<{ name: string; data: Uint8Array } | undefined> {
  const dialogs = (
    globalThis as {
      msm?: {
        dialogs?: {
          pickFiles(opts: {
            title: string;
            filters?: { name: string; extensions: string[] }[];
          }): Promise<{ name: string; data: Uint8Array }[]>;
        };
      };
    }
  ).msm?.dialogs;
  if (dialogs === undefined) return undefined;
  const picked = await dialogs.pickFiles({
    title: 'Choose your sound',
    filters: [{ name: 'Ogg sounds', extensions: ['ogg'] }],
  });
  return picked[0];
}

/** The words of a sound file's name (`minecraft:mob/cow/say1` reads "Mob cow say1"). */
function fileWords(name: string): string {
  return eventWords(name.slice(name.indexOf(':') + 1));
}

/** What an event card needs beyond its model. */
interface CardContext {
  readonly project: Project;
  readonly element: StudioProps['element'];
  readonly vanillaReady: boolean;
  /** The subtitle's words of a language key, or `undefined`. */
  subtitleWords(key: string | undefined): string | undefined;
  /** Applies a wish to the event (one undo step). */
  apply(model: SoundEventModel, wish: SoundEventWish): void;
  /** Brings in a picked sound and applies the wish made with its name (one undo step). */
  bringIn(model: SoundEventModel, make: (name: string) => SoundEventWish, label: string): void;
  /** Sets the subtitle's words in the English change (one undo step), when the host can. */
  setSubtitleWords?: ((key: string, text: string) => void) | undefined;
}

/** One event of a change of Minecraft's sounds. */
function MinecraftEventCard({ model, context }: { model: SoundEventModel; context: CardContext }) {
  const { key } = model;
  const id = `${MINECRAFT}:${key}`;
  const subtitleKey = model.subtitle ?? stringOf(model.minecraft?.subtitle);
  const subtitle = context.subtitleWords(subtitleKey);
  const name = subtitle ?? eventWords(key);
  const minecraftProject = useMemo(
    () => withoutMinecraftSounds(context.project),
    [context.project],
  );
  const [subtitleText, setSubtitleText] = useState(subtitle ?? '');
  useEffect(() => setSubtitleText(subtitle ?? ''), [subtitle]);
  const subtitleId = useId();
  return (
    <li
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid={`sounds-event-${key}`}
      data-changed={model.changed ? 'true' : undefined}
      data-replaces={model.replaces ? 'true' : undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm">{name}</b>
        {!model.changed && <span className="text-muted text-xs">Not changed yet</span>}
        {model.minecraft === null && (
          <span className="text-muted text-xs">Minecraft has no sound by this name</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {model.minecraft !== null && (
          <SoundPlayButton
            event={id}
            project={minecraftProject}
            label="Play Minecraft's"
            testId={`sounds-play-minecraft-${key}`}
          />
        )}
        <SoundPlayButton
          event={id}
          project={context.project}
          label="Play yours"
          testId={`sounds-play-yours-${key}`}
        />
      </div>
      {model.minecraftFiles.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium">Minecraft&apos;s sounds</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {model.minecraftFiles.map((row, index) => (
              <li
                // Minecraft's files have no id; their place in the event is theirs.
                key={index}
                className="flex flex-wrap items-center gap-2 text-sm"
                data-testid={`sounds-mc-file-${key}-${index}`}
                data-kept={row.kept ? 'true' : 'false'}
              >
                <SoundPlayButton file={splitName(row.name)} compact project={null} />
                <span className={row.kept ? '' : 'text-muted line-through'}>
                  {fileWords(row.name)}
                </span>
                {row.kept ? (
                  <Button
                    data-testid={`sounds-leave-file-${key}-${index}`}
                    onClick={() => context.apply(model, setKept(model, index, false))}
                  >
                    Leave it out
                  </Button>
                ) : (
                  <Button
                    data-testid={`sounds-keep-file-${key}-${index}`}
                    onClick={() => context.apply(model, setKept(model, index, true))}
                  >
                    Keep Minecraft&apos;s
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {model.minecraft !== null && model.minecraftFiles.length === 0 && !context.vanillaReady && (
        <p className="text-muted text-xs">{SOUNDS_NOT_SET_UP_WORDS}</p>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium">Your sounds</span>
        {model.own.length === 0 ? (
          <p className="text-muted text-xs">None yet.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {model.own.map((row, index) => (
              <li
                key={`${row.name}-${row.index}`}
                className="flex flex-wrap items-center gap-2 text-sm"
                data-testid={`sounds-own-${key}-${index}`}
              >
                <SoundPlayButton file={splitName(row.name)} compact project={context.project} />
                <span>{fileWords(row.name)}</span>
                <Button
                  data-testid={`sounds-own-out-${key}-${index}`}
                  onClick={() => context.apply(model, withoutOwn(model, index))}
                >
                  Take it out
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          data-testid={`sounds-replace-${key}`}
          title="Minecraft's sounds of this event stop playing; yours plays instead."
          onClick={() =>
            context.bringIn(model, (sound) => replaceWith(model, sound), `Replace ${name}`)
          }
        >
          Replace with my sound…
        </Button>
        <Button
          data-testid={`sounds-add-${key}`}
          title="Your sound is added: the game picks one of Minecraft's or yours each time."
          onClick={() => context.bringIn(model, (sound) => addOwn(model, sound), `Add to ${name}`)}
        >
          Add my sound…
        </Button>
        {model.replaces && (
          <Button
            data-testid={`sounds-keep-${key}`}
            onClick={() => context.apply(model, keepMinecraft(model))}
          >
            Keep Minecraft&apos;s
          </Button>
        )}
      </div>
      {subtitleKey !== undefined && (
        <label htmlFor={subtitleId} className="flex flex-col gap-0.5 text-sm">
          <span>Subtitle</span>
          <input
            id={subtitleId}
            type="text"
            data-testid={`sounds-subtitle-${key}`}
            className={`${inputClass} max-w-120`}
            value={subtitleText}
            disabled={context.setSubtitleWords === undefined}
            onChange={(event) => setSubtitleText(event.target.value)}
            onBlur={() => {
              if (subtitleText !== (subtitle ?? '')) {
                context.setSubtitleWords?.(subtitleKey, subtitleText);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
            }}
          />
          <span className="text-muted text-xs">
            What players read when subtitles are on, in English. It changes Minecraft&apos;s words.
          </span>
        </label>
      )}
      <MoreOptions storageKey="sounds-event-ids" autoOpen={false}>
        <p className="font-mono text-muted text-xs [overflow-wrap:anywhere]">
          {id}
          {subtitleKey === undefined ? '' : `, subtitle ${subtitleKey}`}
        </p>
      </MoreOptions>
    </li>
  );
}

/** One event of the user's own sounds file. */
function OwnEventCard(props: {
  namespace: string;
  eventKey: string;
  data: Json;
  project: Project;
  subtitleWords(key: string | undefined): string | undefined;
}) {
  const { namespace, eventKey, data, project } = props;
  const id = `${namespace}:${eventKey}`;
  const model = eventModel(eventKey, null, data);
  const subtitle = props.subtitleWords(isObject(data) ? stringOf(data.subtitle) : undefined);
  return (
    <li
      className="flex flex-col gap-1 rounded border border-border p-2"
      data-testid={`sounds-event-${eventKey}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SoundPlayButton event={id} project={project} testId={`sounds-play-yours-${eventKey}`} />
        <b className="text-sm">{subtitle ?? eventWords(eventKey)}</b>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {model.own.map((row, index) => (
          <li
            key={`${row.name}-${row.index}`}
            className="flex flex-wrap items-center gap-2 text-sm"
            data-testid={`sounds-own-${eventKey}-${index}`}
          >
            <SoundPlayButton file={splitName(row.name)} compact project={project} />
            <span>
              {fileWords(row.name)}
              {row.name.startsWith(`${MINECRAFT}:`) ? ', one of Minecraft’s' : ''}
            </span>
          </li>
        ))}
        {model.own.length === 0 && <li className="text-muted text-xs">No sounds listed.</li>}
      </ul>
    </li>
  );
}

function stringOf(value: Json | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function splitName(name: string): { namespace: string; path: string } {
  const colon = name.indexOf(':');
  return colon < 0
    ? { namespace: MINECRAFT, path: name }
    : { namespace: name.slice(0, colon), path: name.slice(colon + 1) };
}

/** The event a focus pointer names (`/entity.cow.ambient/sounds/0` names `entity.cow.ambient`). */
export function eventOfPointer(pointer: string | null): string | null {
  if (pointer === null || !pointer.startsWith('/')) return null;
  const first = pointer.slice(1).split('/')[0] ?? '';
  const key = first.replaceAll('~1', '/').replaceAll('~0', '~');
  return key === '' ? null : key;
}

/** The Studio. */
export default function SoundsStudio(props: StudioProps) {
  const { project, element, onChange, focusPointer, onFocused } = props;
  const namespace = element.id.slice(0, element.id.indexOf(':'));
  const isChange = namespace === MINECRAFT;
  const vanilla = useMinecraftSounds();
  const english = useMinecraftLanguage(SUBTITLE_LANGUAGE);
  const host = useBlocksItemsStudioHost();
  const sources = useSoundSources();
  const [opened, setOpened] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const searchId = useId();

  // The event the picker opened (or a problem points into) shows first.
  useEffect(() => {
    if (focusPointer === null) return;
    const key = eventOfPointer(focusPointer);
    if (key !== null) setOpened(key);
    onFocused();
  }, [focusPointer, onFocused]);

  const data = isObject(element.data) ? element.data : {};
  const minecraftSounds = vanilla.state === 'ready' ? vanilla.sounds : null;
  const own = useMemo(() => projectLines(project, SUBTITLE_LANGUAGE), [project]);
  const subtitleWords = (key: string | undefined): string | undefined => {
    if (key === undefined) return undefined;
    return own[key] ?? (english.state === 'ready' ? english.lines[key] : undefined);
  };

  const apply = (model: SoundEventModel, wish: SoundEventWish) => {
    setError(null);
    const after = eventData(model, wish, data[model.key]);
    if (after === undefined && !(model.key in data)) return;
    onChange(eventPointer(model.key), after);
  };
  const bringIn = (
    model: SoundEventModel,
    make: (name: string) => SoundEventWish,
    label: string,
  ) => {
    setError(null);
    const ownNamespace = ownNamespaceOf(project);
    if (ownNamespace === null) {
      setError('Your sounds go in your own mod: make one first.');
      return;
    }
    if (host?.applyChanges === undefined) {
      setError('Sounds cannot be brought in here.');
      return;
    }
    const applyChanges = host.applyChanges;
    void (async () => {
      const picked = await pickSound();
      if (picked === undefined) return;
      const brought = bringInSound(project, ownNamespace, picked.name, picked.data);
      const after = eventData(model, make(brought.name), data[model.key]);
      const item = keyItem(element.id, element.kind, element.data, model.key, after);
      await applyChanges([...brought.items, item], label, brought.writes);
    })().catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : String(caught));
    });
  };
  const setSubtitleWords =
    host?.applyChanges === undefined
      ? undefined
      : (key: string, text: string) => {
          const id = `${MINECRAFT}:${SUBTITLE_LANGUAGE}` as ResourceLocation;
          const lang = findElement(project, id);
          const minecraftText = english.state === 'ready' ? english.lines[key] : undefined;
          const value = text === '' || text === minecraftText ? undefined : text;
          const before = lang?.data;
          if (value === undefined && !(isObject(before) && key in before)) return;
          const item = keyItem(id, 'minecraft:lang', before, key, value);
          void host.applyChanges?.([item], 'Change a subtitle', []).catch((caught: unknown) => {
            setError(caught instanceof Error ? caught.message : String(caught));
          });
        };

  const context: CardContext = {
    project,
    element,
    vanillaReady: vanilla.state === 'ready',
    subtitleWords,
    apply,
    bringIn,
    setSubtitleWords,
  };

  const changedKeys = Object.keys(data).sort();
  const shownKeys =
    opened !== null && !changedKeys.includes(opened) ? [opened, ...changedKeys] : changedKeys;
  const names = useMemo(() => minecraftEventNames(minecraftSounds), [minecraftSounds]);
  const found = useMemo(
    () =>
      findEvents(names, query, (key) =>
        subtitleWords(stringOf(minecraftEventOf(minecraftSounds, key)?.subtitle)),
      ),
    // `subtitleWords` reads `own` and `english`.
    [names, query, minecraftSounds, own, english],
  );

  const startFrom = (
    <Button
      data-testid="sounds-start-from"
      onClick={() => openMinecraftFiles({ group: 'sounds', way: 'start' })}
    >
      Start from Minecraft&apos;s sound…
    </Button>
  );

  return (
    <section aria-label="Sounds" data-testid="sounds-studio" className="flex flex-col gap-2 px-2">
      {vanilla.state === 'not-set-up' && isChange && (
        <div
          role="status"
          data-testid="sounds-not-set-up"
          className="flex flex-wrap items-center gap-2 rounded border border-warning px-3 py-2 text-sm"
        >
          <span>{SOUNDS_NOT_SET_UP_WORDS}</span>
          {sources.onSetup !== undefined && (
            <Button onClick={() => sources.onSetup?.()}>Set up Minecraft folder</Button>
          )}
        </div>
      )}
      {error !== null && (
        <p role="alert" data-testid="sounds-error" className="text-error text-sm">
          {error}
        </p>
      )}
      {isChange ? (
        <>
          <Section
            title="Your changes to Minecraft's sounds"
            testId="sounds-changes"
            why="Each of Minecraft's sounds you change, with Minecraft's files and yours. The game plays yours."
          >
            {shownKeys.length === 0 ? (
              <p className="text-muted text-sm">
                No sound changed yet. Find one of Minecraft&apos;s sounds below.
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {shownKeys.map((key) => (
                  <MinecraftEventCard
                    key={key}
                    model={eventModel(key, minecraftEventOf(minecraftSounds, key), data[key])}
                    context={context}
                  />
                ))}
              </ul>
            )}
          </Section>
          <Section
            title="Change another of Minecraft's sounds"
            testId="sounds-find"
            why="Find a sound by what it is or what its subtitle says."
          >
            <div className="flex flex-col gap-1">
              <label htmlFor={searchId} className="sr-only">
                Search Minecraft&apos;s sounds
              </label>
              <input
                id={searchId}
                type="search"
                data-testid="sounds-find-search"
                className={`${inputClass} max-w-120`}
                placeholder="Search: cow, door, music…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {found.map((key) => (
                  <li key={key}>
                    <button
                      type="button"
                      data-testid={`sounds-find-${key}`}
                      className="cursor-pointer rounded px-1 text-left text-sm hover:bg-bg"
                      onClick={() => {
                        setOpened(key);
                        setQuery('');
                      }}
                    >
                      {subtitleWords(stringOf(minecraftEventOf(minecraftSounds, key)?.subtitle)) ??
                        eventWords(key)}
                    </button>
                  </li>
                ))}
              </ul>
              <div>{startFrom}</div>
            </div>
          </Section>
        </>
      ) : (
        <Section
          title="Your sounds"
          testId="sounds-own"
          why="Each sound of your mod, with what it plays. Change them under Every setting."
        >
          {changedKeys.length === 0 ? (
            <p className="text-muted text-sm">No sounds yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {changedKeys.map((key) => (
                <OwnEventCard
                  key={key}
                  namespace={namespace}
                  eventKey={key}
                  data={data[key] as Json}
                  project={project}
                  subtitleWords={subtitleWords}
                />
              ))}
            </ul>
          )}
          <div>{startFrom}</div>
        </Section>
      )}
    </section>
  );
}
