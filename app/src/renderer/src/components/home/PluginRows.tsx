/**
 * The plugins' rows on Home (ADR 0137 D2 `homeRows`, D14; B849), a lazy chunk of its own: one
 * row a plugin, after the app's own rows, headed with the plugin's name; at most
 * {@link HOME_ROW_MAX_CARDS} cards, each opening one of the plugin's own starters, examples or
 * commands, with the plugin's own PNG or a drawn stand-in.
 *
 * - **What the host checks** ({@link homeRowsFrom}): one row a plugin (a second is left out), at
 *   most 12 cards (the rest are left out), each card with a title and an `opens` that names one
 *   of *its own plugin's* starters, examples or commands; a card that names anything else (the
 *   app's, another plugin's, something that does not exist) is refused. What is left out is a
 *   note on the plugin's card in Settings > Plugins, never an error on Home.
 * - **Pictures:** main reads the PNGs the plugin's data file names (at most 64 KB each, B849's
 *   addition to `plugins.read`); the host decodes the bytes itself ({@link checkPicture}: the
 *   PNG signature, the header chunk, a size of 1 to 512 pixels a side) before an `<img>` shows a
 *   `data:` URL (the page's CSP allows `img-src data:`). Anything else is a drawn stand-in.
 * - **Words:** titles, sentences, the row's heading and the plugin's name in the user's language
 *   from the plugin's own words (`plugins/text.ts`).
 * - **Opening:** {@link openPluginCard} runs the card through the search's actions (ADR 0124 D9):
 *   a starter is added to the open mod, or makes a new mod when none is open; an example opens
 *   its page; a command runs as from the palette (B846). The host is the app's search host.
 *
 * @packageDocumentation
 */

import type { SearchHit } from '@msm/search';
import { BookOpen, Play, Sparkles } from 'lucide-react';
import { NO_WORDS, type PluginWords, pluginLanguage, translate } from '../../plugins/text';
import type { SearchActionHost } from '../../search/actions';
import type { SearchActionDescriptor } from '../../search/sources/shared';
import {
  type PluginHomeCard,
  type PluginHomeNote,
  type PluginHomeOpens,
  type PluginHomeRow,
  setPluginHomeRows,
} from './plugin-rows-store';

/** The most cards one plugin's row shows (ADR 0137 D2). */
export const HOME_ROW_MAX_CARDS = 12;
/** The largest picture, in bytes. */
export const HOME_PICTURE_MAX_BYTES = 64 * 1024;
/** The largest side of a picture, in pixels. */
export const HOME_PICTURE_MAX_SIDE = 512;
/** The longest title and sentence shown. */
const TITLE_MAX = 80;
const SENTENCE_MAX = 200;

/** What {@link homeRowsFrom} reads of the plugin registry. */
export interface PluginHomeSource {
  appPoints(point: 'homeRows' | 'commands'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
  readonly states: readonly { id: string; name: string }[];
  /** The facades: a starter or example counts only for its own plugin. */
  readonly plugins: readonly {
    id: string;
    contributes: {
      projectStarters?: readonly { id: string }[];
      examples?: readonly { id: string }[];
    };
  }[];
  /** A plugin's own words (`PluginRegistry.words`). */
  words?(pluginId: string): PluginWords;
  /** A plugin's pictures, base64 by path (`PluginRegistry.pictures`). */
  pictures?(pluginId: string): Readonly<Record<string, string>>;
}

/** The checked rows and what was left out. */
export interface PluginHomeRows {
  readonly rows: PluginHomeRow[];
  readonly notes: PluginHomeNote[];
}

/** Decodes base64 to bytes, or `null` when it is not base64. */
function fromBase64(text: string): Uint8Array | null {
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Checks a plugin's PNG (base64) in the host: at most 64 KB, the PNG signature, an `IHDR`
 * header first with 1 to {@link HOME_PICTURE_MAX_SIDE} pixels a side. Returns its `data:` URL,
 * or `null` (a stand-in is drawn).
 */
export function checkPicture(base64: string | undefined): string | null {
  if (typeof base64 !== 'string' || base64 === '') return null;
  const bytes = fromBase64(base64);
  if (bytes === null || bytes.byteLength > HOME_PICTURE_MAX_BYTES || bytes.byteLength < 33) {
    return null;
  }
  if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunk = String.fromCharCode(bytes[12] ?? 0, bytes[13] ?? 0, bytes[14] ?? 0, bytes[15] ?? 0);
  if (view.getUint32(8) !== 13 || chunk !== 'IHDR') return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width < 1 || height < 1 || width > HOME_PICTURE_MAX_SIDE || height > HOME_PICTURE_MAX_SIDE) {
    return null;
  }
  return `data:image/png;base64,${base64}`;
}

const OPEN_TYPES = new Set(['starter', 'example', 'command']);

/**
 * The rows of the running plugins, checked (see the module comment), in the user's language.
 *
 * @param language - The language of the plugins' words (default the system's).
 */
export function homeRowsFrom(
  source: PluginHomeSource,
  language: string = pluginLanguage(),
): PluginHomeRows {
  const names = new Map(source.states.map((state) => [state.id, state.name]));
  const own = new Map<string, { starters: Set<string>; examples: Set<string> }>();
  for (const plugin of source.plugins) {
    own.set(plugin.id, {
      starters: new Set((plugin.contributes.projectStarters ?? []).map((entry) => entry.id)),
      examples: new Set((plugin.contributes.examples ?? []).map((entry) => entry.id)),
    });
  }
  const commands = new Map<string, Set<string>>();
  for (const { pluginId, entry } of source.appPoints('commands')) {
    const id = entry.data.id;
    if (typeof id !== 'string') continue;
    const set = commands.get(pluginId) ?? new Set<string>();
    set.add(id);
    commands.set(pluginId, set);
  }
  const rows: PluginHomeRow[] = [];
  const notes: PluginHomeNote[] = [];
  const done = new Set<string>();
  for (const { pluginId, entry } of source.appPoints('homeRows')) {
    const words = source.words?.(pluginId) ?? NO_WORDS;
    const say = (text: string) => translate(words, language, text);
    const pluginName = say(names.get(pluginId) ?? pluginId);
    const note = (text: string) => notes.push({ pluginId, text });
    if (done.has(pluginId)) {
      note('Only its first row is shown on Home; a plugin has one row.');
      continue;
    }
    done.add(pluginId);
    const data = entry.data;
    const list = Array.isArray(data.cards) ? (data.cards as unknown[]) : [];
    if (list.length > HOME_ROW_MAX_CARDS) {
      note(`Its row has ${list.length} cards; Home shows the first ${HOME_ROW_MAX_CARDS} of them.`);
    }
    const pictures = source.pictures?.(pluginId) ?? {};
    const mine = own.get(pluginId);
    const cards: PluginHomeCard[] = [];
    for (const raw of list.slice(0, HOME_ROW_MAX_CARDS)) {
      const card = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
      const title = typeof card.title === 'string' ? card.title.trim() : '';
      if (title === '') {
        note('A card without a title is left out.');
        continue;
      }
      const opens = card.opens as Partial<PluginHomeOpens> | undefined;
      if (
        typeof opens !== 'object' ||
        opens === null ||
        typeof opens.type !== 'string' ||
        !OPEN_TYPES.has(opens.type) ||
        typeof opens.id !== 'string'
      ) {
        note(`The card "${title}" does not say what it opens, so it is left out.`);
        continue;
      }
      const isOwn =
        opens.type === 'starter'
          ? mine?.starters.has(opens.id) === true
          : opens.type === 'example'
            ? mine?.examples.has(opens.id) === true
            : commands.get(pluginId)?.has(opens.id) === true;
      if (!isOwn) {
        note(
          `The card "${title}" opens ${opens.id}, which is not one of this plugin's own ${opens.type}s, so it is left out.`,
        );
        continue;
      }
      const picture =
        typeof card.picture === 'string' ? checkPicture(pictures[card.picture]) : null;
      if (typeof card.picture === 'string' && picture === null) {
        note(`The picture of "${title}" could not be shown; a drawn one is used.`);
      }
      const sentence =
        typeof card.sentence === 'string' && card.sentence.trim() !== ''
          ? say(card.sentence).slice(0, SENTENCE_MAX)
          : undefined;
      cards.push({
        pluginId,
        pluginName,
        title: say(title).slice(0, TITLE_MAX),
        ...(sentence === undefined ? {} : { sentence }),
        opens: { type: opens.type, id: opens.id },
        ...(picture === null ? {} : { picture }),
      });
    }
    if (cards.length === 0) continue;
    const heading = typeof data.title === 'string' ? say(data.title.trim()) : '';
    rows.push({
      pluginId,
      pluginName,
      ...(heading === '' || heading === pluginName ? {} : { title: heading.slice(0, TITLE_MAX) }),
      cards,
    });
  }
  return { rows, notes };
}

/** What {@link connectPluginHome} follows. */
export interface PluginHomeRegistry extends PluginHomeSource {
  subscribe(listener: () => void): () => void;
}

/** Follows the plugin registry: Home's rows are rebuilt whenever its plugins change. */
export function connectPluginHome(
  source: PluginHomeRegistry,
  language: () => string = () => pluginLanguage(),
): () => void {
  const update = () => {
    const { rows, notes } = homeRowsFrom(source, language());
    setPluginHomeRows(rows, notes);
  };
  update();
  const stop = source.subscribe(update);
  return () => {
    stop();
    setPluginHomeRows(null);
  };
}

/** The search result a card stands for, so the search's actions run it. */
export function cardHit(card: PluginHomeCard): SearchHit {
  const action: SearchActionDescriptor =
    card.opens.type === 'starter'
      ? { type: 'starter', starter: card.opens.id }
      : card.opens.type === 'example'
        ? { type: 'example', example: card.opens.id }
        : { type: 'command', command: card.opens.id };
  return {
    entry: {
      id: `plugin-home:${card.pluginId}:${card.opens.type}:${card.opens.id}`,
      source: card.opens.type,
      title: card.title,
      available: true,
      plugin: card.pluginId,
      action,
      preview: { type: 'text' },
    },
    score: 1,
    why: [],
  };
}

/**
 * Opens a card through the app's search host: a starter added to the mod (or a new mod made
 * from it), an example's page, or the plugin's command. Never throws.
 */
export async function openPluginCard(host: SearchActionHost, card: PluginHomeCard): Promise<void> {
  const { runSearchAction } = await import('../../search/run-action');
  const which = card.opens.type === 'example' ? 'see-example' : 'add';
  await runSearchAction(host, cardHit(card), which);
}

/** The stand-in picture of a card without a PNG. */
function StandIn({ card }: { card: PluginHomeCard }) {
  const Icon =
    card.opens.type === 'starter' ? Sparkles : card.opens.type === 'example' ? BookOpen : Play;
  return (
    <span
      aria-hidden
      data-testid="plugin-home-card-stand-in"
      className="flex size-12 shrink-0 items-center justify-center rounded border border-border bg-bg text-accent"
    >
      <Icon size={28} />
    </span>
  );
}

/** Props of {@link PluginRows}. */
export interface PluginRowsProps {
  rows: readonly PluginHomeRow[];
  /** Opens a card; absent: the cards cannot be used here. */
  onOpen?: ((card: PluginHomeCard) => void) | undefined;
}

/** The plugins' rows. */
export function PluginRows({ rows, onOpen }: PluginRowsProps) {
  return (
    <div className="flex flex-col gap-4" data-testid="home-plugin-rows">
      {rows.map((row) => (
        <section
          key={row.pluginId}
          aria-label={row.title ?? row.pluginName}
          data-testid={`home-plugin-row-${row.pluginId}`}
          className="flex flex-col gap-2"
        >
          <h2 className="flex flex-wrap items-baseline gap-2 font-semibold text-base">
            <span>{row.title ?? row.pluginName}</span>
            {row.title !== undefined && (
              <span className="font-normal text-muted text-xs">From {row.pluginName}</span>
            )}
          </h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2 p-0">
            {row.cards.map((card) => (
              <li key={`${card.opens.type}:${card.opens.id}`}>
                <button
                  type="button"
                  data-testid={`home-plugin-card-${card.opens.id}`}
                  disabled={onOpen === undefined}
                  title={`From ${card.pluginName}`}
                  className="flex size-full cursor-pointer items-center gap-2 rounded-md border border-border bg-panel p-2 text-left hover:border-accent focus-visible:border-accent disabled:cursor-default disabled:opacity-60"
                  onClick={() => onOpen?.(card)}
                >
                  {card.picture === undefined ? (
                    <StandIn card={card} />
                  ) : (
                    <img
                      src={card.picture}
                      alt=""
                      data-testid="plugin-home-card-picture"
                      className="size-12 shrink-0 rounded object-contain [image-rendering:pixelated]"
                    />
                  )}
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium text-sm">{card.title}</span>
                    {card.sentence !== undefined && (
                      <span className="text-muted text-xs">{card.sentence}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default PluginRows;
