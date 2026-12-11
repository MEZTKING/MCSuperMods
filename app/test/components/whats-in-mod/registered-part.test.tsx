// @vitest-environment happy-dom
/**
 * What it registers in the game (B1251; ADR 0151 D10), the page's part over a stand-in
 * `bringIn:registered`: the model in words, the mod's own namespaces only, the missing and
 * without-this-mod states with Play to read them, the long list cut to 100 with Show all, ids
 * only under More options, and a read again when the window comes back after a Play.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../../../fixtures/registered-json/golden.json?raw';
import { usePlayStore } from '../../../src/renderer/src/store/play-store';
import {
  categoryWords,
  idWords,
  numberWords,
  part,
  REGISTERED_PART,
  REGISTERED_SHOWN,
  RegisteredPart,
  registeredModel,
} from '../../../src/renderer/src/whats-in-mod/parts/registered.part';
import type { BringInRegistered, RegisteredFile } from '../../../src/shared/bring-in';

afterEach(cleanup);

/** Midday UTC, so the date reads the same in every time zone. */
const READ_AT = '2026-12-11T12:00:00.000Z';

/** MSM's own made-up mod, as the game would report it. */
const ANSWER: BringInRegistered = {
  readAt: READ_AT,
  file: {
    formatVersion: 1,
    mcVersion: 'msm-test-version',
    namespaces: {
      msm_made_up: {
        blocks: [
          { id: 'msm_made_up:glow_stone_brick', hardness: 1.5, resistance: 6, light: 12 },
          { id: 'msm_made_up:bedrockish', hardness: -1, resistance: 3600000, light: 0 },
        ],
        items: [
          { id: 'msm_made_up:ruby', maxStack: 64, maxDamage: 0, food: false },
          { id: 'msm_made_up:ruby_pick', maxStack: 1, maxDamage: 250, food: false },
          { id: 'msm_made_up:ruby_pie', maxStack: 16, maxDamage: 0, food: true },
        ],
        entities: [
          { id: 'msm_made_up:ruby_golem', category: 'creature', width: 1.4, height: 2.7 },
          { id: 'msm_made_up:spark', category: 'misc', width: 0.25, height: 0.25 },
        ],
        sounds: ['msm_made_up:ruby_golem.hurt'],
      },
      msm_someone_else: {
        blocks: [{ id: 'msm_someone_else:other', hardness: 1, resistance: 1, light: 0 }],
        items: [],
        entities: [],
        sounds: [],
      },
    },
  },
};

describe('registeredModel', () => {
  it('says a missing file is missing', () => {
    expect(registeredModel(null, ['msm_made_up'])).toEqual({ state: 'missing' });
  });

  it('says when the file does not have the mod', () => {
    expect(registeredModel(ANSWER, ['msm_not_played'])).toEqual({
      state: 'not-in-file',
      readAt: READ_AT,
    });
  });

  it('puts the mod own things in words, sorted by name, and leaves other mods out', () => {
    const model = registeredModel(ANSWER, ['msm_made_up']);
    if (model.state !== 'read') throw new Error(model.state);
    expect(model.namespaces).toEqual(['msm_made_up']);
    expect(
      model.sections.map((s) => [s.heading, s.lines.map((l) => `${l.name}: ${l.words}`)]),
    ).toEqual([
      [
        'Blocks',
        [
          'Bedrockish: cannot be broken, blast resistance 3,600,000',
          'Glow stone brick: hardness 1.5, blast resistance 6, gives light 12',
        ],
      ],
      [
        'Items',
        [
          'Ruby: stacks to 64',
          'Ruby pick: does not stack, lasts 250 uses',
          'Ruby pie: stacks to 16, can be eaten',
        ],
      ],
      [
        'Mobs and other things',
        [
          'Ruby golem: an animal, 1.4 blocks wide and 2.7 tall',
          'Spark: not a mob: a thing like an arrow or a boat, 0.25 blocks wide and 0.25 tall',
        ],
      ],
      ['Sounds', ['Ruby golem hurt: ']],
    ]);
  });

  it('takes names from the mod language files when the page has them', () => {
    const model = registeredModel(ANSWER, ['msm_made_up'], (key, id) =>
      key === 'blocks' && id === 'msm_made_up:bedrockish' ? 'Hard Rock' : undefined,
    );
    if (model.state !== 'read') throw new Error(model.state);
    expect(model.sections[0]?.lines.map((l) => l.name)).toEqual(['Glow stone brick', 'Hard Rock']);
  });

  it('leaves empty lists out', () => {
    const model = registeredModel(ANSWER, ['msm_someone_else']);
    if (model.state !== 'read') throw new Error(model.state);
    expect(model.sections.map((s) => s.key)).toEqual(['blocks']);
  });
});

describe('the runtime golden', () => {
  it('shows the file the runtime writes for MSM own made-up mods', () => {
    // B1240's reader takes this file whole (whats-in-mod-registered-file.test.ts).
    const file = JSON.parse(golden) as RegisteredFile;
    const model = registeredModel({ readAt: READ_AT, file }, ['msm_made_up_tools']);
    if (model.state !== 'read') throw new Error(model.state);
    expect(model.sections).toEqual([
      {
        key: 'items',
        heading: 'Items',
        lines: [
          {
            id: 'msm_made_up_tools:hammer',
            name: 'Hammer',
            words: 'does not stack, lasts 1,561 uses',
          },
        ],
      },
    ]);
  });
});

describe('words', () => {
  it('reads numbers, ids and categories plainly', () => {
    expect(numberWords(3)).toBe('3');
    expect(numberWords(0.30000001192092896)).toBe('0.3');
    expect(numberWords(1e9)).toBe('1,000,000,000');
    expect(idWords('msm_x:block.chime')).toBe('Block chime');
    expect(categoryWords('monster')).toBe('a monster');
    expect(categoryWords('made_up_kind')).toBe('of the kind made up kind');
  });
});

describe('RegisteredPart', () => {
  it('shows what the game read, with the date, and no ids in the plain view', async () => {
    const registered = vi.fn(async () => ANSWER);
    render(
      <RegisteredPart namespaces={['msm_made_up']} mcVersion="26.x" registered={registered} />,
    );
    expect((await screen.findByTestId('registered-read-at')).textContent).toContain(
      'Read from the game on 11 December 2026.',
    );
    expect(registered).toHaveBeenCalledWith({ mcVersion: '26.x' });
    expect(screen.getByRole('region', { name: REGISTERED_PART.title })).toBeTruthy();
    expect(screen.getByTestId('registered-blocks').textContent).toContain('Blocks (2)');
    expect(screen.getByTestId('registered-items').textContent).toContain(
      'Ruby pie: stacks to 16, can be eaten',
    );
    expect(screen.queryByText('msm_made_up:ruby')).toBeNull();
    expect(screen.queryByText(/Other/)).toBeNull();
  });

  it('shows the ids under More options', async () => {
    render(
      <RegisteredPart
        namespaces={['msm_made_up']}
        mcVersion="26.x"
        registered={async () => ANSWER}
      />,
    );
    await userEvent.click(await screen.findByTestId('more-options-registered-part-msm_made_up'));
    expect(screen.getByText('msm_made_up:ruby_pick')).toBeTruthy();
  });

  it('asks for a Play when there is no file, and plays on the press', async () => {
    const onPlay = vi.fn();
    render(
      <RegisteredPart
        namespaces={['msm_made_up']}
        mcVersion="26.x"
        registered={async () => null}
        onPlay={onPlay}
      />,
    );
    const part = await screen.findByTestId('registered-part');
    await waitFor(() => expect(part.dataset.state).toBe('missing'));
    expect(part.textContent).toContain(
      'Play once with this mod to see what it registers in the game',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Play to read them' }));
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('says the last Play did not have the mod', async () => {
    render(
      <RegisteredPart
        namespaces={['msm_not_played']}
        mcVersion="26.x"
        registered={async () => ANSWER}
        onPlay={() => {}}
      />,
    );
    const part = await screen.findByTestId('registered-part');
    await waitFor(() => expect(part.dataset.state).toBe('not-in-file'));
    expect(part.textContent).toContain(
      'The game last reported on 11 December 2026, without this mod.',
    );
    expect(screen.getByRole('button', { name: 'Play to read them' })).toBeTruthy();
  });

  it('treats a failed read and a missing bridge as no file', async () => {
    render(
      <RegisteredPart
        namespaces={['msm_made_up']}
        mcVersion="26.x"
        registered={async () => {
          throw new Error('gone');
        }}
      />,
    );
    const part = await screen.findByTestId('registered-part');
    await waitFor(() => expect(part.dataset.state).toBe('missing'));
    cleanup();
    render(<RegisteredPart namespaces={['msm_made_up']} mcVersion="26.x" registered={undefined} />);
    await waitFor(() =>
      expect(screen.getByTestId('registered-part').dataset.state).toBe('missing'),
    );
    expect(screen.queryByRole('button', { name: 'Play to read them' })).toBeNull();
  });

  it('cuts a long list to 100 lines until Show all', async () => {
    const blocks = Array.from({ length: 250 }, (_, i) => ({
      id: `msm_big:block_${String(i).padStart(3, '0')}`,
      hardness: 1,
      resistance: 1,
      light: 0,
    }));
    const big: BringInRegistered = {
      readAt: READ_AT,
      file: {
        formatVersion: 1,
        mcVersion: 'x',
        namespaces: { msm_big: { blocks, items: [], entities: [], sounds: [] } },
      },
    };
    render(<RegisteredPart namespaces={['msm_big']} mcVersion="x" registered={async () => big} />);
    const list = await screen.findByTestId('registered-blocks');
    expect(list.querySelectorAll('li')).toHaveLength(REGISTERED_SHOWN);
    await userEvent.click(screen.getByRole('button', { name: 'Show all 250' }));
    expect(list.querySelectorAll('li')).toHaveLength(250);
  });

  it('reads again when the window comes back after a Play', async () => {
    let answer: BringInRegistered | null = null;
    const registered = vi.fn(async () => answer);
    render(
      <RegisteredPart namespaces={['msm_made_up']} mcVersion="26.x" registered={registered} />,
    );
    const part = await screen.findByTestId('registered-part');
    await waitFor(() => expect(part.dataset.state).toBe('missing'));
    answer = ANSWER;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.getByTestId('registered-part').dataset.state).toBe('read'));
    expect(registered).toHaveBeenCalledTimes(2);
  });
});

describe('the part on the page', () => {
  /** The page's host, as far as the part reads it. */
  const host = {
    project: { namespaces: [{ name: 'minecraft' }, { name: 'msm_made_up' }] },
    target: { mcVersion: '26.x' },
  };

  it('is a part of the page after Kept as is, shown for a mod with a namespace of its own', () => {
    expect(part.id).toBe('registered');
    expect(part.order).toBeGreaterThan(70);
    expect(part.order).toBeLessThan(90);
    expect(part.title).toBe('What it registers in the game');
    expect(part.shows(null, host)).toBe(true);
    expect(part.shows(null, { ...host, project: { namespaces: [{ name: 'minecraft' }] } })).toBe(
      false,
    );
  });

  it('reads through the window bridge for the mod version and plays through Play', async () => {
    const registered = vi.fn(async () => null);
    const play = vi.fn(async () => {});
    const window = globalThis as { msm?: unknown };
    const before = usePlayStore.getState();
    window.msm = { bringIn: { registered } };
    usePlayStore.setState({ host: {} as never, play });
    try {
      render(<part.Part host={host} />);
      await userEvent.click(await screen.findByRole('button', { name: 'Play to read them' }));
      expect(registered).toHaveBeenCalledWith({ mcVersion: '26.x' });
      expect(play).toHaveBeenCalledTimes(1);
    } finally {
      delete window.msm;
      usePlayStore.setState({ host: before.host, play: before.play });
    }
  });

  it('offers no Play button while Play is not connected', async () => {
    render(<part.Part host={host} />);
    const section = await screen.findByTestId('registered-part');
    await waitFor(() => expect(section.dataset.state).toBe('missing'));
    expect(screen.queryByRole('button', { name: 'Play to read them' })).toBeNull();
  });
});
