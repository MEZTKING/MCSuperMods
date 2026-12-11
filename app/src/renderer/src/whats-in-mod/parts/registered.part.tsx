/**
 * **What it registers in the game**, a part of the page **What this mod does** (ADR 0151 D10;
 * B1251), found by the page's parts registry (`parts/index.ts`'s glob of `*.part.tsx`, B1248):
 * after one Play with the mod, the runtime's dev mode writes what each namespace registered
 * (`<gameDir>/msm-dev/registered.json`, `DevRegistered`), main reads it (B1240's
 * `bringIn:registered`, of the target's version only) and this part shows the mod's own: its
 * blocks with hardness, blast resistance and light, its items with stack size, uses and food, its
 * mobs and other things with their kind and size, and its sounds, with "Read from the game on
 * <date>". With no file, a file of another version, or one without the mod's namespaces, it says
 * so with **Play to read them**. These are the game's own answers, never a reading of a mod's
 * code. Ids stay under More options (ADR 0130 D2).
 *
 * The model ({@link registeredModel}) is pure; the component reads the file when it mounts, when
 * the mod or version changes and when the window comes back into focus (after a Play). The page
 * shows the part under its title ({@link part}); the part itself has no heading of its own.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useState } from 'react';
import type {
  BringInPlatform,
  BringInRegistered,
  BringInRegisteredRequest,
  RegisteredFile,
} from '../../../../shared/bring-in';
import { primaryButtonClass, secondaryButtonClass } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { usePlayStore } from '../../store/play-store';

/** The part's place on the page (B1248's table: 80 to 89, after Kept as is). */
export const REGISTERED_PART = Object.freeze({
  id: 'registered',
  title: 'What it registers in the game',
  order: 88,
});

/** At most this many lines of one list show until **Show all** is pressed. */
export const REGISTERED_SHOWN = 100;

/** What each mob category is, in words (the game's own names; others are their words). */
const CATEGORY_WORDS: Readonly<Record<string, string>> = Object.freeze({
  monster: 'a monster',
  creature: 'an animal',
  ambient: 'an ambient creature, like a bat',
  axolotls: 'a creature like an axolotl',
  underground_water_creature: 'an underground water creature, like a glow squid',
  water_creature: 'a water creature, like a squid',
  water_ambient: 'a fish',
  misc: 'not a mob: a thing like an arrow or a boat',
});

/** One line of a list: the thing's name and its numbers in words; the id for More options. */
export interface RegisteredLine {
  id: string;
  name: string;
  words: string;
}

/** One list of the part. */
export interface RegisteredSection {
  key: 'blocks' | 'items' | 'entities' | 'sounds';
  heading: string;
  lines: RegisteredLine[];
}

/** What the part shows. */
export type RegisteredModel =
  /** No file of the target's version (no Play yet, another version, or unreadable). */
  | { state: 'missing' }
  /** A file, but the mod's namespaces are not in it (the last Play did not have the mod). */
  | { state: 'not-in-file'; readAt: string }
  | { state: 'read'; readAt: string; namespaces: string[]; sections: RegisteredSection[] };

/** The name of a thing: from `nameOf` (the mod's language files), else its id's words. */
export type NameOf = (key: RegisteredSection['key'], id: string) => string | undefined;

/** A number as words: at most two decimals, no trailing zeros, thousands separated. */
export function numberWords(value: number): string {
  return value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}

/** An id's path as words: `msm_x:ruby_golem.hurt` is "Ruby golem hurt". */
export function idWords(id: string): string {
  const path = id.slice(id.indexOf(':') + 1);
  const words = path
    .split(/[_./-]+/)
    .filter((word) => word !== '')
    .join(' ');
  return words === '' ? id : words.charAt(0).toUpperCase() + words.slice(1);
}

/** A mob category in words. */
export function categoryWords(category: string): string {
  return CATEGORY_WORDS[category] ?? `of the kind ${category.replaceAll('_', ' ')}`;
}

/** The date the game wrote the file, in words ("11 December 2026"). */
export function readDateWords(readAt: string): string {
  const date = new Date(readAt);
  return Number.isNaN(date.getTime())
    ? 'an unknown date'
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * The part's model for the mod's `namespaces` from `answer` (`bringIn:registered`'s, or `null`).
 * Pure; lines sorted by name within each list, empty lists left out.
 */
export function registeredModel(
  answer: BringInRegistered | null,
  namespaces: readonly string[],
  nameOf?: NameOf,
): RegisteredModel {
  if (answer === null) return { state: 'missing' };
  const file: RegisteredFile = answer.file;
  const present = [...new Set(namespaces)].filter((ns) => file.namespaces[ns] !== undefined).sort();
  if (present.length === 0) return { state: 'not-in-file', readAt: answer.readAt };
  const name = (key: RegisteredSection['key'], id: string): string =>
    nameOf?.(key, id) ?? idWords(id);
  const blocks: RegisteredLine[] = [];
  const items: RegisteredLine[] = [];
  const entities: RegisteredLine[] = [];
  const sounds: RegisteredLine[] = [];
  for (const ns of present) {
    const one = file.namespaces[ns];
    if (one === undefined) continue;
    for (const block of one.blocks) {
      const parts = [
        block.hardness < 0 ? 'cannot be broken' : `hardness ${numberWords(block.hardness)}`,
        `blast resistance ${numberWords(block.resistance)}`,
      ];
      if (block.light > 0) parts.push(`gives light ${block.light}`);
      blocks.push({ id: block.id, name: name('blocks', block.id), words: parts.join(', ') });
    }
    for (const item of one.items) {
      const parts = [item.maxStack === 1 ? 'does not stack' : `stacks to ${item.maxStack}`];
      if (item.maxDamage > 0) parts.push(`lasts ${numberWords(item.maxDamage)} uses`);
      if (item.food) parts.push('can be eaten');
      items.push({ id: item.id, name: name('items', item.id), words: parts.join(', ') });
    }
    for (const entity of one.entities) {
      entities.push({
        id: entity.id,
        name: name('entities', entity.id),
        words: `${categoryWords(entity.category)}, ${numberWords(entity.width)} blocks wide and ${numberWords(entity.height)} tall`,
      });
    }
    for (const sound of one.sounds) {
      sounds.push({ id: sound, name: name('sounds', sound), words: '' });
    }
  }
  const byName = (a: RegisteredLine, b: RegisteredLine): number =>
    a.name.localeCompare(b.name, 'en-GB') || a.id.localeCompare(b.id);
  const sections: RegisteredSection[] = [
    { key: 'blocks' as const, heading: 'Blocks', lines: blocks.sort(byName) },
    { key: 'items' as const, heading: 'Items', lines: items.sort(byName) },
    { key: 'entities' as const, heading: 'Mobs and other things', lines: entities.sort(byName) },
    { key: 'sounds' as const, heading: 'Sounds', lines: sounds.sort(byName) },
  ].filter((section) => section.lines.length > 0);
  return { state: 'read', readAt: answer.readAt, namespaces: present, sections };
}

/** Props of {@link RegisteredPart}. */
export interface RegisteredPartProps {
  /** The mod's namespaces (its own; Minecraft's is never in the file). */
  namespaces: readonly string[];
  /** The mod's Minecraft version (its target's `mcVersion`). */
  mcVersion: string;
  /** B1240's read (`bridge.bringIn.registered`); `undefined` where the bridge has none. */
  registered:
    | ((request: BringInRegisteredRequest) => Promise<BringInRegistered | null>)
    | undefined;
  /** Plays the open mod (the toolbar's Play); `undefined` where Play cannot run. */
  onPlay?: (() => void) | undefined;
  /** Names from the mod's language files, when the page has them. */
  nameOf?: NameOf | undefined;
}

const headingClass = 'm-0 font-semibold text-sm';

/** The part: what the mod registered, as the game last reported it. */
export function RegisteredPart(props: RegisteredPartProps) {
  const { namespaces, mcVersion, registered, onPlay, nameOf } = props;
  const [answer, setAnswer] = useState<BringInRegistered | null | 'reading'>('reading');
  const [showAll, setShowAll] = useState<ReadonlySet<string>>(new Set());
  const read = useCallback(async (): Promise<BringInRegistered | null> => {
    if (registered === undefined || mcVersion === '') return null;
    try {
      return await registered({ mcVersion });
    } catch {
      return null;
    }
  }, [registered, mcVersion]);
  useEffect(() => {
    let live = true;
    const refresh = (): void => {
      void read().then((next) => {
        if (live) setAnswer(next);
      });
    };
    refresh();
    // A Play happens in the game's own window: read again when MSM's window comes back.
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
    };
  }, [read]);
  const key = namespaces.join(' ');
  if (answer === 'reading') {
    return (
      <section aria-label={REGISTERED_PART.title} data-testid="registered-part">
        <p className="m-0 text-muted text-sm">Reading what the game last reported…</p>
      </section>
    );
  }
  const model = registeredModel(answer, namespaces, nameOf);
  const playButton =
    onPlay === undefined ? null : (
      <button
        type="button"
        className={primaryButtonClass}
        onClick={onPlay}
        data-testid="registered-play"
      >
        Play to read them
      </button>
    );
  return (
    <section
      aria-label={REGISTERED_PART.title}
      className="flex flex-col gap-2"
      data-testid="registered-part"
      data-state={model.state}
    >
      {model.state === 'missing' ? (
        <>
          <p className="m-0 text-sm">
            Play once with this mod to see what it registers in the game: how hard its blocks are to
            break, how its items stack, how big its mobs are and which sounds it adds.
          </p>
          {playButton}
        </>
      ) : model.state === 'not-in-file' ? (
        <>
          <p className="m-0 text-sm">
            The game last reported on {readDateWords(model.readAt)}, without this mod. Play with
            this mod to see what it registers.
          </p>
          {playButton}
        </>
      ) : (
        <>
          <p className="m-0 text-muted text-sm" data-testid="registered-read-at">
            Read from the game on {readDateWords(model.readAt)}. These are the game's own numbers
            from your last Play.
          </p>
          {model.sections.map((section) => {
            const all = showAll.has(section.key) || section.lines.length <= REGISTERED_SHOWN;
            const lines = all ? section.lines : section.lines.slice(0, REGISTERED_SHOWN);
            return (
              <div
                key={section.key}
                className="flex flex-col gap-1"
                data-testid={`registered-${section.key}`}
              >
                <h4 className={headingClass}>
                  {section.heading} ({section.lines.length})
                </h4>
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
                  {lines.map((line) => (
                    <li key={line.id}>
                      <span className="font-medium">{line.name}</span>
                      {line.words === '' ? null : (
                        <span className="text-muted">: {line.words}</span>
                      )}
                    </li>
                  ))}
                </ul>
                {all ? null : (
                  <button
                    type="button"
                    className={`${secondaryButtonClass} self-start`}
                    onClick={() => setShowAll(new Set([...showAll, section.key]))}
                  >
                    Show all {section.lines.length}
                  </button>
                )}
              </div>
            );
          })}
          <MoreOptions storageKey={`registered-part-${key}`} autoOpen={false}>
            <p className="m-0 text-muted text-sm">
              Namespaces read: {model.namespaces.join(', ')}. The game writes these numbers each
              time Play starts it.
            </p>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 font-mono text-muted text-xs">
              {model.sections.flatMap((section) =>
                section.lines.map((line) => (
                  <li key={`${section.key}:${line.id}`} className="break-all">
                    {line.id}
                  </li>
                )),
              )}
            </ul>
          </MoreOptions>
        </>
      )}
    </section>
  );
}

/**
 * What the part reads of the page's host (B1248's `WhatsInModHost`, structurally: the part
 * names only the members it uses, so it needs no import from the page).
 */
export interface RegisteredPartHost {
  readonly project: { readonly namespaces: readonly { readonly name: string }[] };
  readonly target: { readonly mcVersion: string };
}

/** The mod's own namespaces (Minecraft's is never in the file). */
export function modNamespaces(host: RegisteredPartHost): string[] {
  return host.project.namespaces.map((ns) => ns.name).filter((name) => name !== 'minecraft');
}

/** B1240's read from the window's bridge, or `undefined` without one (tests, the browser). */
function windowRegistered(): RegisteredPartProps['registered'] {
  const bringIn = (
    globalThis as {
      msm?: { bringIn?: Pick<BringInPlatform, 'registered'> };
    }
  ).msm?.bringIn;
  return bringIn === undefined ? undefined : (request) => bringIn.registered(request);
}

/** The part on the page: the host's mod and version, the window's bridge and Play. */
function RegisteredOnPage(props: { readonly host: RegisteredPartHost }) {
  const { host } = props;
  const canPlay = usePlayStore((state) => state.host !== null);
  const [registered] = useState(windowRegistered);
  const onPlay = useCallback(() => void usePlayStore.getState().play(), []);
  return (
    <RegisteredPart
      namespaces={modNamespaces(host)}
      mcVersion={host.target.mcVersion}
      registered={registered}
      onPlay={canPlay ? onPlay : undefined}
    />
  );
}

/**
 * The part for the page's registry (`parts/index.ts` collects every module's `part`): shown for a
 * mod with a namespace of its own.
 */
export const part = Object.freeze({
  ...REGISTERED_PART,
  shows: (_model: unknown, host: RegisteredPartHost): boolean => modNamespaces(host).length > 0,
  Part: RegisteredOnPage,
});
