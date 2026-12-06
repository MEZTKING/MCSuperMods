// @vitest-environment happy-dom
/**
 * My style in the renderer (ADR 0140 D4, B946): the store over main's service and the dialogs,
 * and Settings > Pictures > **My style**. A pick shows at once and reaches the file; the switch
 * is on by itself from three picks and the user's on or off wins; Save my style as a file then
 * Use a style file gives the same bytes; a broken style file is reported, never thrown; Forget
 * my style asks first.
 */
import { minecraftArt } from '@msm/plugin-library';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyStyleSection, {
  myStyleCountText,
} from '../../src/renderer/src/components/art/MyStyleSection';
import {
  createMyStyleStore,
  isMyStyleActive,
  MY_STYLE_FILE_NAME,
  MY_STYLE_USE_KEY,
  type MyStyleDialogs,
  type MyStyleStore,
} from '../../src/renderer/src/components/art/use-my-style';
import type { ArtStylePlatform, PickedFile } from '../../src/shared/platform';

const { addPick, emptyArtStyle, parseArtStyle, serialiseArtStyle } = minecraftArt;

type ArtPick = minecraftArt.ArtPick;

const pick = (seed: number): ArtPick => ({
  recipe: 'oak_planks',
  knobs: {
    engine: 'blockloom',
    seed,
    finish: 'balanced',
    grain: 58,
    contrast: 55,
    hue: 0,
    modifiers: [],
  },
  palette: ['#3a2a1a', '#7a5a3a', '#b08a5a'],
});

/** Main's service over a file kept in memory, checking writes as main does. */
function fakeMain(initial: string | null = null, notice: string | null = null) {
  const file = { text: initial, notice };
  const platform: ArtStylePlatform = {
    read: vi.fn(async () => ({ text: file.text, notice: file.notice })),
    write: vi.fn(async (text: string) => {
      const parsed = parseArtStyle(text);
      if (!parsed.ok) return { ok: false as const, problems: parsed.problems };
      file.text = serialiseArtStyle(parsed.style);
      file.notice = null;
      return { ok: true as const, text: file.text };
    }),
    forget: vi.fn(async () => {
      file.text = null;
    }),
  };
  return { file, platform };
}

/** Dialogs that keep saved files in memory and pick the queued ones. */
function fakeDialogs() {
  const saved = new Map<string, Uint8Array>();
  const toPick: PickedFile[] = [];
  const dialogs: MyStyleDialogs = {
    saveFile: vi.fn(async (opts) => {
      const path = `/home/me/${opts.defaultName}`;
      saved.set(path, opts.data);
      return path;
    }),
    pickFiles: vi.fn(async () => toPick.splice(0, toPick.length)),
  };
  return { dialogs, saved, toPick };
}

/** In-memory storage for the switch. */
function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

async function loaded(store: MyStyleStore): Promise<void> {
  const unsubscribe = store.subscribe(() => {});
  await waitFor(() => expect(store.getState().status).toBe('ready'));
  unsubscribe();
}

afterEach(() => cleanup());

describe('the My style store (ADR 0140 D4)', () => {
  let storage: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it('starts empty and off, and turns on by itself at three picks', async () => {
    const { file, platform } = fakeMain();
    const store = createMyStyleStore({ platform, storage });
    await loaded(store);
    expect(store.getState()).toMatchObject({ picks: 0, active: false, use: 'auto', text: null });
    for (const seed of [0, 1]) {
      expect(await store.update((style) => addPick(style, pick(seed)))).toBe(true);
    }
    expect(store.getState()).toMatchObject({ picks: 2, active: false });
    const third = store.update((style) => addPick(style, pick(2)));
    // The pick shows at once, before main has answered.
    expect(store.getState().picks).toBe(3);
    expect(await third).toBe(true);
    expect(store.getState()).toMatchObject({ picks: 3, active: true });
    expect(file.text).toBe(store.getState().text);
    expect(platform.write).toHaveBeenCalledTimes(3);
  });

  it('keeps writes in the order made', async () => {
    const { file, platform } = fakeMain();
    const store = createMyStyleStore({ platform, storage });
    await Promise.all([0, 1, 2, 3].map((seed) => store.update((s) => addPick(s, pick(seed)))));
    const parsed = parseArtStyle(file.text ?? '');
    expect(parsed.ok && parsed.style.picks.wood.map((p) => p.knobs.seed)).toEqual([0, 1, 2, 3]);
  });

  it("lets the user's on or off win and remembers it on this computer", async () => {
    const { platform } = fakeMain(serialiseArtStyle(addPick(emptyArtStyle(), pick(0))));
    const store = createMyStyleStore({ platform, storage });
    await loaded(store);
    expect(store.getState().active).toBe(false);
    store.setActive(true);
    expect(store.getState()).toMatchObject({ use: 'on', active: true });
    expect(JSON.parse(storage.items.get(MY_STYLE_USE_KEY) ?? '{}')).toEqual({ use: 'on' });
    const again = createMyStyleStore({ platform, storage });
    await loaded(again);
    expect(again.getState()).toMatchObject({ use: 'on', active: true, picks: 1 });
    again.setActive(false);
    expect(again.getState().active).toBe(false);
    expect(isMyStyleActive('off', 50)).toBe(false);
    expect(isMyStyleActive('auto', 3)).toBe(true);
  });

  it('puts the stored style back when main refuses a change', async () => {
    const { platform } = fakeMain();
    const store = createMyStyleStore({ platform, storage });
    await loaded(store);
    vi.mocked(platform.write).mockResolvedValueOnce({ ok: false, problems: ['Disk full.'] });
    expect(await store.update((style) => addPick(style, pick(0)))).toBe(false);
    expect(store.getState()).toMatchObject({ picks: 0, problem: 'Disk full.' });
  });

  it('saves the style as a file and uses it again byte for byte', async () => {
    const { file, platform } = fakeMain();
    const { dialogs, saved, toPick } = fakeDialogs();
    const store = createMyStyleStore({ platform, dialogs, storage });
    for (const seed of [0, 1, 2, 3]) await store.update((s) => addPick(s, pick(seed)));
    const stored = file.text;
    const path = await store.saveAsFile();
    expect(path).toBe(`/home/me/${MY_STYLE_FILE_NAME}`);
    expect(MY_STYLE_FILE_NAME).toBe('my-style.msmstyle.json');
    const bytes = saved.get(path ?? '') ?? new Uint8Array();
    expect(new TextDecoder().decode(bytes)).toBe(stored);
    await store.forget();
    expect(store.getState()).toMatchObject({ picks: 0, text: null, use: 'auto' });
    toPick.push({ path: path ?? '', name: MY_STYLE_FILE_NAME, data: bytes });
    expect(await store.useFile()).toEqual({ ok: true, picks: 4 });
    expect(new TextEncoder().encode(file.text ?? '')).toEqual(bytes);
    expect(store.getState().text).toBe(stored);
  });

  it('has nothing to save with no style, and a cancelled pick changes nothing', async () => {
    const { platform } = fakeMain();
    const { dialogs } = fakeDialogs();
    const store = createMyStyleStore({ platform, dialogs, storage });
    expect(await store.saveAsFile()).toBeNull();
    expect(dialogs.saveFile).not.toHaveBeenCalled();
    expect(await store.useFile()).toBeNull();
    expect(platform.write).not.toHaveBeenCalled();
  });

  it('refuses a broken style file in plain sentences and keeps the style', async () => {
    const { platform } = fakeMain(serialiseArtStyle(addPick(emptyArtStyle(), pick(0))));
    const { dialogs, toPick } = fakeDialogs();
    const store = createMyStyleStore({ platform, dialogs, storage });
    await loaded(store);
    toPick.push({
      path: '/x/friend.msmstyle.json',
      name: 'friend.msmstyle.json',
      data: new TextEncoder().encode('{"schema": "msm.art-style", "version": 1, "picks": ['),
    });
    const result = await store.useFile();
    expect(result).toEqual({
      ok: false,
      problems: ['This file is not a style file: it is not JSON.'],
    });
    expect(store.getState()).toMatchObject({ picks: 1, problem: expect.stringContaining('JSON') });
    expect(platform.write).not.toHaveBeenCalled();
  });

  it("shows main's notice about a file it moved aside", async () => {
    const { platform } = fakeMain(null, 'Your style file could not be used.');
    const store = createMyStyleStore({ platform, storage });
    await loaded(store);
    expect(store.getState()).toMatchObject({
      picks: 0,
      notice: 'Your style file could not be used.',
    });
  });

  it('reports a failing read instead of throwing', async () => {
    const { platform } = fakeMain();
    vi.mocked(platform.read).mockRejectedValueOnce(new Error('EACCES'));
    const store = createMyStyleStore({ platform, storage });
    await loaded(store);
    expect(store.getState().problem).toBe('Your style could not be read: EACCES');
  });

  it('works when storage refuses', async () => {
    const { platform } = fakeMain();
    const store = createMyStyleStore({
      platform,
      storage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('denied');
        },
      },
    });
    store.setActive(true);
    expect(store.getState().active).toBe(true);
  });
});

describe('Settings > Pictures > My style (ADR 0140 D4)', () => {
  it('shows the count, turns on and off, and forgets after asking', async () => {
    const { platform } = fakeMain();
    const store = createMyStyleStore({ platform, storage: memoryStorage() });
    for (const seed of [0, 1, 2, 3, 4]) await store.update((s) => addPick(s, pick(seed)));
    render(<MyStyleSection store={store} />);
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-count').textContent).toBe(
        'Learned from 5 picks.',
      ),
    );
    const box = screen.getByRole('checkbox', { name: 'Use my style' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    const user = userEvent.setup();
    await user.click(box);
    expect(box.checked).toBe(false);
    expect(screen.getByTestId('settings-my-style-count').textContent).toBe(
      'Learned from 5 picks. Off: Draw shows its usual pictures.',
    );
    await user.click(screen.getByRole('button', { name: 'Forget my style' }));
    expect(screen.getByText('Forget all 5 picks?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(platform.forget).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Forget my style' }));
    await user.click(screen.getByRole('button', { name: 'Forget' }));
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-status').textContent).toBe(
        'Your style is forgotten.',
      ),
    );
    expect(platform.forget).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('settings-my-style-count').textContent).toBe(
      myStyleCountText(0, false),
    );
    expect(
      (screen.getByRole('button', { name: 'Save my style as a file…' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('saves and uses a style file, and shows a broken one as a problem', async () => {
    const { platform } = fakeMain(serialiseArtStyle(addPick(emptyArtStyle(), pick(0))));
    const { dialogs, toPick } = fakeDialogs();
    const store = createMyStyleStore({ platform, dialogs, storage: memoryStorage() });
    render(<MyStyleSection store={store} />);
    const user = userEvent.setup();
    const save = screen.getByRole('button', { name: 'Save my style as a file…' });
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
    await user.click(save);
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-status').textContent).toBe(
        `Saved as /home/me/${MY_STYLE_FILE_NAME}.`,
      ),
    );
    toPick.push({ path: '/x/a.json', name: 'a.json', data: new TextEncoder().encode('nope') });
    await user.click(screen.getByRole('button', { name: 'Use a style file…' }));
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-problem').textContent).toBe(
        'This file is not a style file: it is not JSON.',
      ),
    );
    const two = serialiseArtStyle(addPick(addPick(emptyArtStyle(), pick(1)), pick(2)));
    toPick.push({ path: '/x/b.json', name: 'b.json', data: new TextEncoder().encode(two) });
    await user.click(screen.getByRole('button', { name: 'Use a style file…' }));
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-status').textContent).toBe(
        'Now using that style, learned from 2 picks.',
      ),
    );
    expect(screen.queryByTestId('settings-my-style-problem')).toBeNull();
  });

  it("shows main's notice about a broken file", async () => {
    const { platform } = fakeMain(null, 'Your style file could not be used.\nIt is not text.');
    const store = createMyStyleStore({ platform, storage: memoryStorage() });
    render(<MyStyleSection store={store} />);
    await waitFor(() =>
      expect(screen.getByTestId('settings-my-style-notice').textContent).toContain(
        'It is not text.',
      ),
    );
    await act(async () => {});
  });
});
