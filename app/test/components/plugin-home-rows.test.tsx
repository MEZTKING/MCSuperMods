// @vitest-environment happy-dom
/**
 * The plugins' rows on Home (ADR 0137 D2 `homeRows`, D14; B849): one row a plugin after the
 * app's own rows, headed with its name, at most 12 cards, each opening one of the plugin's own
 * starters, examples or commands (anything else refused), the plugin's checked PNG or a drawn
 * stand-in, and its own words in the user's language.
 */

import type { Project } from '@msm/core';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Home, type HomeProps } from '../../src/renderer/src/components/home/Home';
import {
  cardHit,
  checkPicture,
  connectPluginHome,
  HOME_ROW_MAX_CARDS,
  homeRowsFrom,
  openPluginCard,
  type PluginHomeSource,
  PluginRows,
} from '../../src/renderer/src/components/home/PluginRows';
import {
  type PluginHomeCard,
  pluginHomeNotes,
  pluginHomeRows,
  setPluginHomeRows,
} from '../../src/renderer/src/components/home/plugin-rows-store';
import type { SearchActionHost } from '../../src/renderer/src/search/actions';
import { expectPlain } from './plain-sweep';

afterEach(() => {
  cleanup();
  setPluginHomeRows(null);
});

/** A PNG of `width` by `height` (signature and header; enough for the host's check). */
function png(width: number, height: number, extra = 0): string {
  const bytes = new Uint8Array(33 + extra);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes.set([8, 6, 0, 0, 0], 24);
  return Buffer.from(bytes).toString('base64');
}

type Card = Record<string, unknown>;

/** A registry stand-in: two plugins, their starters, examples and commands. */
function source(rows: { pluginId: string; data: Record<string, unknown> }[]): PluginHomeSource {
  return {
    appPoints: (point) =>
      point === 'homeRows'
        ? rows.map((row) => ({ pluginId: row.pluginId, entry: { data: row.data } }))
        : [
            { pluginId: 'notes.board', entry: { data: { id: 'notes.count', title: 'Count' } } },
            { pluginId: 'other.tools', entry: { data: { id: 'other.clean', title: 'Clean' } } },
          ],
    states: [
      { id: 'notes.board', name: 'Notes board' },
      { id: 'other.tools', name: 'Other tools' },
    ],
    plugins: [
      {
        id: 'notes.board',
        contributes: {
          projectStarters: [{ id: 'notes.starter' }],
          examples: [{ id: 'notes.example' }],
        },
      },
      {
        id: 'other.tools',
        contributes: { projectStarters: [{ id: 'other.starter' }] },
      },
    ],
    words: (pluginId) =>
      pluginId === 'notes.board'
        ? {
            de: {
              'Notes board': 'Notizbrett',
              'A board of notes': 'Ein Brett voller Notizen',
              'Write it down': 'Schreib es auf',
            },
          }
        : {},
    pictures: (pluginId) =>
      pluginId === 'notes.board'
        ? {
            'pictures/board.png': png(16, 16),
            'pictures/huge.png': png(16, 16, 70 * 1024),
            'pictures/wide.png': png(4096, 16),
          }
        : {},
  };
}

const card = (title: string, opens: Card['opens'], extra: Card = {}): Card => ({
  title,
  opens,
  ...extra,
});

describe('homeRowsFrom: the row limits', () => {
  it('keeps one row a plugin and at most 12 cards, saying what was left out', () => {
    const cards = Array.from({ length: 15 }, (_, index) =>
      card(`Card ${index + 1}`, { type: 'starter', id: 'notes.starter' }),
    );
    const { rows, notes } = homeRowsFrom(
      source([
        { pluginId: 'notes.board', data: { cards } },
        { pluginId: 'notes.board', data: { title: 'Again', cards: cards.slice(0, 1) } },
      ]),
      'en-GB',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.cards).toHaveLength(HOME_ROW_MAX_CARDS);
    expect(rows[0]?.cards.map((entry) => entry.title).at(-1)).toBe('Card 12');
    expect(rows[0]?.pluginName).toBe('Notes board');
    expect(notes.map((note) => note.text)).toEqual([
      'Its row has 15 cards; Home shows the first 12 of them.',
      'Only its first row is shown on Home; a plugin has one row.',
    ]);
  });

  it('heads the row with the plugin name, and its own title beside it', () => {
    const { rows } = homeRowsFrom(
      source([
        {
          pluginId: 'notes.board',
          data: {
            title: 'A board of notes',
            cards: [card('Board', { type: 'example', id: 'notes.example' })],
          },
        },
      ]),
      'en',
    );
    expect(rows[0]).toMatchObject({ pluginName: 'Notes board', title: 'A board of notes' });
  });

  it('leaves out a plugin whose row has no card that can be shown', () => {
    const { rows } = homeRowsFrom(source([{ pluginId: 'notes.board', data: { cards: [] } }]));
    expect(rows).toEqual([]);
  });
});

describe('homeRowsFrom: a card opens only what is its own plugin', () => {
  it('keeps its own starter, example and command', () => {
    const { rows, notes } = homeRowsFrom(
      source([
        {
          pluginId: 'notes.board',
          data: {
            cards: [
              card('Start', { type: 'starter', id: 'notes.starter' }),
              card('See', { type: 'example', id: 'notes.example' }),
              card('Count', { type: 'command', id: 'notes.count' }),
            ],
          },
        },
      ]),
    );
    expect(rows[0]?.cards.map((entry) => entry.opens)).toEqual([
      { type: 'starter', id: 'notes.starter' },
      { type: 'example', id: 'notes.example' },
      { type: 'command', id: 'notes.count' },
    ]);
    expect(notes).toEqual([]);
  });

  it("refuses a card that names another plugin's, the app's or nobody's thing", () => {
    const { rows, notes } = homeRowsFrom(
      source([
        {
          pluginId: 'notes.board',
          data: {
            cards: [
              card('Theirs', { type: 'starter', id: 'other.starter' }),
              card('Their command', { type: 'command', id: 'other.clean' }),
              card('The app', { type: 'command', id: 'file.new' }),
              card('Built in', { type: 'starter', id: 'msm-library:ruby' }),
              card('Nothing', { type: 'example', id: 'notes.nothing' }),
              card('Odd', { type: 'element', id: 'notes.starter' }),
              card('', { type: 'starter', id: 'notes.starter' }),
              card('Mine', { type: 'starter', id: 'notes.starter' }),
            ],
          },
        },
      ]),
    );
    expect(rows[0]?.cards.map((entry) => entry.title)).toEqual(['Mine']);
    expect(notes.map((note) => note.text)).toEqual([
      'The card "Theirs" opens other.starter, which is not one of this plugin\'s own starters, so it is left out.',
      'The card "Their command" opens other.clean, which is not one of this plugin\'s own commands, so it is left out.',
      'The card "The app" opens file.new, which is not one of this plugin\'s own commands, so it is left out.',
      'The card "Built in" opens msm-library:ruby, which is not one of this plugin\'s own starters, so it is left out.',
      'The card "Nothing" opens notes.nothing, which is not one of this plugin\'s own examples, so it is left out.',
      'The card "Odd" does not say what it opens, so it is left out.',
      'A card without a title is left out.',
    ]);
  });
});

describe('Home pictures: decoded by the host', () => {
  it('shows a PNG of at most 64 KB and 512 pixels a side, else a drawn stand-in', () => {
    expect(checkPicture(png(16, 16))).toMatch(/^data:image\/png;base64,/);
    expect(checkPicture(png(16, 16, 70 * 1024))).toBeNull();
    expect(checkPicture(png(4096, 16))).toBeNull();
    expect(
      checkPicture(Buffer.from('<svg onload="x()"></svg>'.padEnd(40)).toString('base64')),
    ).toBeNull();
    expect(checkPicture('not base64!')).toBeNull();
    expect(checkPicture(undefined)).toBeNull();
    const { rows, notes } = homeRowsFrom(
      source([
        {
          pluginId: 'notes.board',
          data: {
            cards: [
              card(
                'Good',
                { type: 'starter', id: 'notes.starter' },
                { picture: 'pictures/board.png' },
              ),
              card(
                'Huge',
                { type: 'starter', id: 'notes.starter' },
                { picture: 'pictures/huge.png' },
              ),
              card(
                'Wide',
                { type: 'starter', id: 'notes.starter' },
                { picture: 'pictures/wide.png' },
              ),
              card('Missing', { type: 'starter', id: 'notes.starter' }, { picture: 'gone.png' }),
              card('None', { type: 'starter', id: 'notes.starter' }),
            ],
          },
        },
      ]),
    );
    expect(rows[0]?.cards.map((entry) => entry.picture !== undefined)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(notes).toHaveLength(3);
    render(<PluginRows rows={rows} />);
    expect(screen.getAllByTestId('plugin-home-card-picture')).toHaveLength(1);
    expect(screen.getAllByTestId('plugin-home-card-stand-in')).toHaveLength(4);
  });
});

describe('Home rows: the plugin’s own words', () => {
  it('shows the titles, sentences and the plugin name in a second language', () => {
    const { rows } = homeRowsFrom(
      source([
        {
          pluginId: 'notes.board',
          data: {
            cards: [
              card(
                'Write it down',
                { type: 'starter', id: 'notes.starter' },
                { sentence: 'A board of notes' },
              ),
            ],
          },
        },
      ]),
      'de-AT',
    );
    expect(rows[0]).toMatchObject({ pluginName: 'Notizbrett' });
    expect(rows[0]?.cards[0]).toMatchObject({
      title: 'Schreib es auf',
      sentence: 'Ein Brett voller Notizen',
    });
    render(<PluginRows rows={rows} />);
    expect(screen.getByRole('heading', { name: 'Notizbrett' })).toBeTruthy();
    expect(screen.getByTestId('home-plugin-card-notes.starter').textContent).toContain(
      'Schreib es auf',
    );
  });

  it("does not let one plugin's words change another plugin's", () => {
    const { rows } = homeRowsFrom(
      source([
        {
          pluginId: 'other.tools',
          data: { cards: [card('Write it down', { type: 'starter', id: 'other.starter' })] },
        },
      ]),
      'de',
    );
    expect(rows[0]?.cards[0]?.title).toBe('Write it down');
    expect(rows[0]?.pluginName).toBe('Other tools');
  });
});

describe('Home: the plugins’ rows after the app’s own', () => {
  const project = {
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements: [], assets: [] }],
  } as unknown as Project;
  const props = (overrides: Partial<HomeProps> = {}): HomeProps => ({
    project,
    tiles: [],
    onTile: vi.fn(),
    cards: [],
    texturesFolder: 'textures',
    onOpenThing: vi.fn(),
    onRenameThing: vi.fn(),
    onDuplicateThing: vi.fn(),
    onDeleteThing: vi.fn(),
    onNewProject: vi.fn(),
    onOpenProject: vi.fn(),
    ...overrides,
  });

  it('shows nothing without plugins, and the rows last once they are connected', async () => {
    const onPluginCard = vi.fn();
    render(<Home {...props({ onPluginCard })} />);
    expect(screen.queryByTestId('home-plugin-rows')).toBeNull();
    let updates: (() => void) | undefined;
    const rows = [
      {
        pluginId: 'notes.board',
        data: { cards: [card('Write it down', { type: 'starter', id: 'notes.starter' })] },
      },
    ];
    const base = source(rows);
    const stop = connectPluginHome(
      {
        ...base,
        subscribe: (listener) => {
          updates = listener;
          return () => undefined;
        },
      },
      () => 'en',
    );
    const shown = await screen.findByTestId('home-plugin-rows');
    const home = screen.getByTestId('home');
    // After the app's own rows: the last thing on Home.
    expect(home.lastElementChild?.contains(shown)).toBe(true);
    expect(screen.getByRole('heading', { name: 'Notes board' })).toBeTruthy();
    expectPlain(shown);
    await userEvent.setup().click(screen.getByTestId('home-plugin-card-notes.starter'));
    expect(onPluginCard).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginId: 'notes.board',
        opens: { type: 'starter', id: 'notes.starter' },
      }),
    );
    // The plugin stops: its row goes.
    rows.length = 0;
    act(() => updates?.());
    await waitFor(() => expect(screen.queryByTestId('home-plugin-rows')).toBeNull());
    stop();
    expect(pluginHomeRows()).toEqual([]);
    expect(pluginHomeNotes()).toEqual([]);
  });

  it('shows the rows without a mod too, under the gallery', async () => {
    setPluginHomeRows(
      homeRowsFrom(
        source([
          {
            pluginId: 'notes.board',
            data: { cards: [card('Board', { type: 'example', id: 'notes.example' })] },
          },
        ]),
        'en',
      ).rows,
    );
    render(<Home {...props({ project: null })} />);
    expect(await screen.findByTestId('home-plugin-row-notes.board')).toBeTruthy();
  });
});

describe('openPluginCard: through the search actions', () => {
  const host = (overrides: Partial<SearchActionHost> = {}) =>
    ({
      session: { snapshot: { project: null }, library: { starters: [], examples: [] } },
      rememberChoice: vi.fn(),
      notify: vi.fn(),
      seeExample: vi.fn(),
      runCommand: vi.fn(),
      startMod: vi.fn(async () => false),
      ...overrides,
    }) as unknown as SearchActionHost;
  const of = (opens: PluginHomeCard['opens']): PluginHomeCard => ({
    pluginId: 'notes.board',
    pluginName: 'Notes board',
    title: 'Board',
    opens,
  });

  it('runs a command card as the palette does, and opens an example card', async () => {
    const one = host();
    await openPluginCard(one, of({ type: 'command', id: 'notes.count' }));
    expect(one.runCommand).toHaveBeenCalledWith('notes.count');
    const examples = host({
      session: {
        snapshot: { project: null },
        library: { starters: [], examples: [{ id: 'notes.example', title: 'Board' }] },
      } as never,
    });
    await openPluginCard(examples, of({ type: 'example', id: 'notes.example' }));
    expect(examples.seeExample).toHaveBeenCalledWith('notes.example');
  });

  it('describes a card as a search result of its plugin', () => {
    expect(cardHit(of({ type: 'starter', id: 'notes.starter' })).entry).toMatchObject({
      source: 'starter',
      plugin: 'notes.board',
      action: { type: 'starter', starter: 'notes.starter' },
    });
  });
});
