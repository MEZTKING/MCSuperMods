// @vitest-environment happy-dom
/**
 * The Draw dialog and its buttons outside the Studios (B495, ADR 0092 D9, D10; Blockloom only
 * since ADR 0141 D5, B963): the Blockloom tiles, colour, finish and detail, eight variants and
 * New looks, Use this picture, the plain view, Describe it on every recipe, the Creator's image
 * fields (Draw on a block field, the sentence on an item or skin field), the painter's one undo
 * step, and New texture from a drawn block picture; since B947 (ADR 0140 D2, D3, D6, D8) I like
 * this reaching My style, More like these, the labels of a style page, Match my picture and
 * Draw again with my style.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { artLookPng, blockloomDrawsFace, minecraftArt } from '@msm/plugin-library';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLOCKLOOM_CANT_DRAW,
  DRAW_AGAIN_BUTTON,
  DrawButton,
  pictureDrawnByMsm,
} from '../../../src/renderer/src/components/art/DrawButton';
import {
  DRAW_AGAIN_WITH_MY_STYLE,
  DRAW_IT_FOR_ME,
  DrawPictureDialog,
} from '../../../src/renderer/src/components/art/DrawPictureDialog';
import type { DrawnPicture } from '../../../src/renderer/src/components/art/draw-model';
import {
  createMyStyleStore,
  type MyStyleStore,
} from '../../../src/renderer/src/components/art/use-my-style';
import { CreatorImageField } from '../../../src/renderer/src/components/creator/CreatorImageField';
import { NewTextureDialog } from '../../../src/renderer/src/components/texture-editor/NewTextureDialog';
import { TextureEditorDialog } from '../../../src/renderer/src/components/texture-editor/TextureEditorDialog';
import type { ArtStylePlatform } from '../../../src/shared/platform';

// The painter's PNG codec needs a canvas: here a PNG is its RGBA bytes after 8 bytes of size.
vi.mock('../../../src/renderer/src/components/texture-editor/png-canvas', () => ({
  decodePicture: async (bytes: Uint8Array) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      width: view.getUint32(0),
      height: view.getUint32(4),
      data: new Uint8ClampedArray(bytes.slice(8)),
    };
  },
  encodePicture: (image: { width: number; height: number; data: Uint8ClampedArray }) => {
    const out = new Uint8Array(8 + image.data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, image.width);
    view.setUint32(4, image.height);
    out.set(image.data, 8);
    return out;
  },
  imageDataUrl: () => '',
}));

afterEach(() => {
  cleanup();
});

const RUBY = [196, 28, 52] as const;
const FROST = [0x8f, 0xd3, 0xff] as const;

const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const seeds = () =>
  [0, 1, 2, 3, 4, 5, 6, 7].map(
    (index) => screen.getByTestId(`draw-variation-${index}`).dataset.seed,
  );

describe('the Draw dialog', () => {
  it('offers the fitting recipes, eight variants, New looks, and hands over the pick', async () => {
    const onPick = vi.fn<(picture: DrawnPicture) => void>();
    const onClose = vi.fn();
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16, name: 'ruby_ore' }}
        target="demo:textures/block/ruby_ore.png"
        onPick={onPick}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole('heading').textContent).toBe(DRAW_IT_FOR_ME);
    expect(screen.getByText('What is it?')).toBeTruthy();
    // The guess comes first and is chosen; only Blockloom's block recipes are offered.
    const tiles = screen
      .getAllByRole('option')
      .filter((tile) => tile.dataset.testid?.startsWith('draw-option-'));
    expect(tiles[0]?.dataset.testid).toBe('draw-option-ore');
    expect(screen.getByTestId('draw-option-ore').getAttribute('aria-selected')).toBe('true');
    // Blockloom's block slots only: no item, and no lucky block (its placeholder stays, B950).
    expect(screen.queryByTestId('draw-option-sword')).toBeNull();
    expect(screen.queryByTestId('draw-option-lucky_block')).toBeNull();
    expect(screen.getByTestId('draw-option-door_bottom')).toBeTruthy();
    expect(screen.queryByTestId('draw-style-classic')).toBeNull();
    expect(screen.getByTestId('draw-option-bricks').textContent).toContain('Bricks');
    expect(seeds()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
    expect(screen.queryByTestId('draw-variation-8')).toBeNull();
    // My style off (no store): a plain page, without labels.
    expect(screen.queryByTestId('draw-role-0')).toBeNull();
    expect(screen.queryByTestId('draw-style-note')).toBeNull();
    expect(screen.getByTestId('draw-more-like-these')).toHaveProperty('disabled', true);
    expect(screen.getByTestId('draw-detail-normal')).toHaveProperty('checked', true);
    expect(screen.queryByTestId('draw-swatch-thing')).toBeNull();
    expect(screen.getByLabelText('Frost')).toBeTruthy();

    click('draw-option-bricks');
    click('draw-swatch-frost');
    click('draw-detail-rough');
    click('draw-new-looks');
    expect(seeds()).toEqual(['8', '9', '10', '11', '12', '13', '14', '15']);
    click('draw-variation-2');
    expect(screen.getByTestId('draw-variation-2').getAttribute('aria-selected')).toBe('true');
    click('draw-use');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onPick).toHaveBeenCalledTimes(1);
    const picture = onPick.mock.calls[0]?.[0] as DrawnPicture;
    expect(picture.pngs).toEqual([
      artLookPng({ recipe: 'bricks', colour: FROST, detail: 'rough', seed: 10 }),
    ]);
  });

  it('offers the finishes Blockloom draws (no rough storage block)', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16, name: 'ruby_block', colour: RUBY }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('draw-option-block').getAttribute('aria-selected')).toBe('true');
    const finish = screen.getByTestId('draw-finish') as HTMLSelectElement;
    expect([...finish.options].map((option) => option.textContent)).toEqual(['Gem', 'Metal']);
    expect(screen.getByTestId('draw-swatch-thing').textContent).toBe("The thing's colour");
    expect(screen.getByTestId('draw-description')).toBeTruthy();
    click('draw-option-bricks');
    expect(screen.queryByTestId('draw-finish')).toBeNull();
    expect(screen.queryByTestId('draw-accent')).toBeNull();
  });

  it('shows only Colour and the variations until More options is opened (ADR 0130)', () => {
    window.msmMoreOptionsOpen = false;
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16, name: 'ruby_ore' }}
        target="Ruby ore"
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading').textContent).toBe(DRAW_IT_FOR_ME);
    expect(screen.queryByText('What is it?')).toBeNull();
    expect(screen.queryByTestId('draw-detail-normal')).toBeNull();
    expect(screen.queryByTestId('draw-finish')).toBeNull();
    expect(screen.getByTestId('draw-colour')).toBeTruthy();
    expect(screen.getByTestId('draw-variation-7')).toBeTruthy();
    expect(screen.getByTestId('draw-match')).toBeTruthy();
    expect(screen.getByTestId('draw-like-7').textContent).toBe('I like this');
    expect(screen.getByTestId('draw-new-looks').textContent).toBe('New looks');
    fireEvent.click(screen.getByTestId('more-options-draw-picture'));
    expect(screen.getByText('What is it?')).toBeTruthy();
    window.msmMoreOptionsOpen = true;
  });

  it('describes a block in words, live (ADR 0135 D6)', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16, name: 'ruby_bricks', colour: RUBY }}
        target="demo:textures/block/ruby_bricks.png"
        onPick={vi.fn()}
        onClose={() => {}}
      />,
    );
    const first = () =>
      screen.getByTestId('draw-variation-0').querySelector('img')?.getAttribute('src');
    const plain = first();
    expect(plain).toBe(
      `data:image/png;base64,${Buffer.from(
        artLookPng({ recipe: 'bricks', colour: RUBY, detail: 'normal', seed: 0 }),
      ).toString('base64')}`,
    );
    fireEvent.change(screen.getByTestId('draw-description'), {
      target: { value: 'mossy netherrack with cyan crystals' },
    });
    const described = first();
    expect(described).not.toBe(plain);
    expect(described).toBe(
      `data:image/png;base64,${Buffer.from(
        artLookPng({
          recipe: 'bricks',
          colour: RUBY,
          detail: 'normal',
          seed: 0,
          description: 'mossy netherrack with cyan crystals',
        }),
      ).toString('base64')}`,
    );
    // No style choice under More options any more (ADR 0141 D5).
    if (screen.queryByText('What is it?') === null) click('more-options-draw-picture');
    expect(screen.queryByText('Block picture style')).toBeNull();
    expect(screen.queryByTestId('draw-style-blockloom')).toBeNull();
  });

  it('offers Describe it on every block face it shows', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16, name: 'oak_log' }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    if (screen.queryByText('What is it?') === null) click('more-options-draw-picture');
    const ids = screen
      .getAllByTestId(/^draw-option-/)
      .map((tile) => tile.dataset.testid?.slice('draw-option-'.length) as string);
    expect(ids[0]).toBe('bark');
    for (const id of ids) {
      click(`draw-option-${id}`);
      // The block faces take words; the plant sprites among the block slots do not (B950).
      expect(screen.queryByTestId('draw-description') !== null, id).toBe(blockloomDrawsFace(id));
    }
  });

  it('says Blockloom cannot draw a field it has no recipe for', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['entity'], width: 64, height: 64, name: 'golem' }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('draw-empty').textContent).toContain(BLOCKLOOM_CANT_DRAW);
    expect(screen.queryByTestId('draw-description')).toBeNull();
  });

  it('says when nothing can be drawn at the size', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 32, height: 32 }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('draw-empty').textContent).toContain(BLOCKLOOM_CANT_DRAW);
    expect(screen.getByTestId('draw-use')).toHaveProperty('disabled', true);
  });

  it('shows the error of a pick that cannot be written and stays open', async () => {
    const onClose = vi.fn();
    render(
      <DrawPictureDialog
        field={{ kinds: ['block'], width: 16, height: 16 }}
        target="t"
        onPick={() => {
          throw new Error('The project changed meanwhile.');
        }}
        onClose={onClose}
      />,
    );
    click('draw-use');
    expect((await screen.findByTestId('draw-error')).textContent).toBe(
      'The project changed meanwhile.',
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});

/** Main's style service over a file kept in memory, checking writes as main does. */
function fakeStyleMain(initial: string | null = null) {
  const file = { text: initial };
  const platform: ArtStylePlatform = {
    read: vi.fn(async () => ({ text: file.text, notice: null })),
    write: vi.fn(async (text: string) => {
      const parsed = minecraftArt.parseArtStyle(text);
      if (!parsed.ok) return { ok: false as const, problems: parsed.problems };
      file.text = minecraftArt.serialiseArtStyle(parsed.style);
      return { ok: true as const, text: file.text };
    }),
    forget: vi.fn(async () => {
      file.text = null;
    }),
  };
  return { file, platform };
}

function memoryStorage(use?: 'on' | 'off'): Pick<Storage, 'getItem' | 'setItem'> {
  const items = new Map<string, string>();
  if (use !== undefined) items.set('msm.my-style.v1', JSON.stringify({ use }));
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

function storeOf(main: ReturnType<typeof fakeStyleMain>, use?: 'on' | 'off'): MyStyleStore {
  return createMyStyleStore({ platform: main.platform, storage: memoryStorage(use) });
}

/** The fake codec's PNG (see the mock above): width and height, then the RGBA bytes. */
function fakePicture(width: number, height: number, rgba: readonly number[]): Uint8Array {
  const out = new Uint8Array(8 + rgba.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  out.set(rgba, 8);
  return out;
}

/** The distinct opaque colours of a variant's thumbnail. */
async function variantColours(index: number): Promise<Set<string>> {
  const src = screen.getByTestId(`draw-variation-${index}`).querySelector('img')?.src ?? '';
  const png = Buffer.from(src.slice('data:image/png;base64,'.length), 'base64');
  const { inflateSync } = await import('node:zlib');
  // A 16 by 16 RGBA PNG: the IDAT data inflated is 16 rows of a filter byte and 64 bytes.
  const chunks: Buffer[] = [];
  let at = 8;
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.subarray(at + 4, at + 8).toString('latin1');
    if (type === 'IDAT') chunks.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const colours = new Set<string>();
  const stride = 1 + 16 * 4;
  const prior = new Uint8Array(16 * 4);
  for (let y = 0; y < 16; y += 1) {
    const filter = raw[y * stride] ?? 0;
    const row = new Uint8Array(raw.subarray(y * stride + 1, (y + 1) * stride));
    for (let x = 0; x < row.length; x += 1) {
      const left = x >= 4 ? (row[x - 4] ?? 0) : 0;
      const up = prior[x] ?? 0;
      const upLeft = x >= 4 ? (prior[x - 4] ?? 0) : 0;
      const value = row[x] ?? 0;
      if (filter === 1) row[x] = (value + left) & 255;
      else if (filter === 2) row[x] = (value + up) & 255;
      else if (filter === 3) row[x] = (value + ((left + up) >> 1)) & 255;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        row[x] = (value + predictor) & 255;
      }
    }
    prior.set(row);
    for (let x = 0; x < 16; x += 1) {
      if ((row[x * 4 + 3] ?? 0) > 0)
        colours.add(`${row[x * 4]},${row[x * 4 + 1]},${row[x * 4 + 2]}`);
    }
  }
  return colours;
}

describe('picks, My style and Match my picture (ADR 0140)', () => {
  const field = { kinds: ['block'] as const, width: 16, height: 16, name: 'ruby_bricks' };

  it('records I like this in My style through its store, and More like these moves on', async () => {
    const main = fakeStyleMain();
    const store = storeOf(main);
    render(
      <DrawPictureDialog
        field={{ ...field, kinds: [...field.kinds] }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
        myStyle={store}
      />,
    );
    // My style is empty and so off: a plain page.
    await waitFor(() => expect(store.getState().status).toBe('ready'));
    expect(screen.queryByTestId('draw-role-0')).toBeNull();
    click('draw-like-1');
    expect(screen.getByTestId('draw-like-1').getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(main.platform.write).toHaveBeenCalledTimes(1));
    const stored = minecraftArt.parseArtStyle(main.file.text as string);
    if (!stored.ok) throw new Error('Not a style file.');
    expect(minecraftArt.pickCount(stored.style)).toBe(1);
    const [liked] = stored.style.picks.stone;
    expect(liked?.recipe).toBe('bricks');
    expect(liked?.knobs.seed).toBe(1);
    // Off again: the pick is taken back.
    click('draw-like-1');
    await waitFor(() => expect(main.platform.write).toHaveBeenCalledTimes(2));
    const after = minecraftArt.parseArtStyle(main.file.text as string);
    expect(after.ok && minecraftArt.pickCount(after.style)).toBe(0);
    click('draw-like-1');
    click('draw-like-4');
    click('draw-more-like-these');
    expect(screen.getByTestId('draw-variation-0').dataset.seed).toBe('8');
    expect(screen.getByTestId('draw-role-0').textContent).toBe('As described');
    expect(screen.getByTestId('draw-role-1').textContent).toBe('Near what you liked');
    expect(screen.getByTestId('draw-role-7').textContent).toBe('Something different');
    expect(screen.getByTestId('draw-style-note').textContent).toContain('you liked here');
  });

  it('leans towards My style when it is on, with the labels in words', async () => {
    let style = minecraftArt.emptyArtStyle();
    for (let seed = 0; seed < 3; seed += 1) {
      style = minecraftArt.addPick(style, {
        recipe: 'bricks',
        knobs: {
          engine: 'blockloom',
          seed,
          finish: 'rugged',
          grain: 80,
          contrast: 60,
          hue: 0,
          modifiers: [],
        },
      });
    }
    const store = storeOf(fakeStyleMain(minecraftArt.serialiseArtStyle(style)));
    render(
      <DrawPictureDialog
        field={{ ...field, kinds: [...field.kinds] }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
        myStyle={store}
      />,
    );
    expect(await screen.findByTestId('draw-role-0')).toBeTruthy();
    expect(
      [0, 1, 2, 3, 4, 5, 6, 7].map((index) => screen.getByTestId(`draw-role-${index}`).textContent),
    ).toEqual([
      'As described',
      'Near my style',
      'Near my style',
      'Near my style',
      'Near my style',
      'Something different',
      'Something different',
      'Something different',
    ]);
    expect(screen.getByTestId('draw-style-note').textContent).toContain('3 pictures');
    // Liking does not reshuffle the page.
    const before = screen.getByTestId('draw-variation-3').querySelector('img')?.src;
    click('draw-like-3');
    await waitFor(() => expect(store.getState().picks).toBe(4));
    expect(screen.getByTestId('draw-variation-3').querySelector('img')?.src).toBe(before);
  });

  it('matches a two-colour picture: a two-colour drawing, and keeps the colours on request', async () => {
    const main = fakeStyleMain();
    const store = storeOf(main);
    const two: number[] = [];
    for (let i = 0; i < 16; i += 1)
      two.push(...(i % 2 === 0 ? [20, 40, 160, 255] : [240, 220, 60, 255]));
    render(
      <DrawPictureDialog
        field={{ ...field, kinds: [...field.kinds] }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
        myStyle={store}
        pickPicture={async () => [{ name: 'mine.png', data: fakePicture(4, 4, two) }]}
      />,
    );
    click('draw-match-choose');
    expect((await screen.findByTestId('draw-match-swatch-0')).getAttribute('aria-label')).toBe(
      '#1428a0',
    );
    expect(screen.getByTestId('draw-match-swatch-1').getAttribute('aria-label')).toBe('#f0dc3c');
    expect(screen.queryByTestId('draw-match-swatch-2')).toBeNull();
    for (const index of [0, 5, 7]) {
      expect([...(await variantColours(index))].sort()).toEqual(['20,40,160', '240,220,60']);
    }
    click('draw-match-keep');
    expect(await screen.findByTestId('draw-match-kept')).toBeTruthy();
    const stored = minecraftArt.parseArtStyle(main.file.text as string);
    expect(stored.ok && stored.style.palettes).toEqual([['#1428a0', '#f0dc3c']]);
    click('draw-match-clear');
    expect(screen.queryByTestId('draw-match-swatch-0')).toBeNull();
    expect((await variantColours(0)).size).toBeGreaterThan(2);
  });

  it('says so when the picture has no colours', async () => {
    render(
      <DrawPictureDialog
        field={{ ...field, kinds: [...field.kinds] }}
        target="t"
        onPick={vi.fn()}
        onClose={vi.fn()}
        myStyle={null}
        pickPicture={async () => [{ name: 'clear.png', data: fakePicture(1, 1, [0, 0, 0, 0]) }]}
      />,
    );
    click('draw-match-choose');
    expect((await screen.findByTestId('draw-match-error')).textContent).toContain(
      'no colours to take',
    );
    expect(screen.queryByTestId('draw-match-keep')).toBeNull();
  });
});

describe('the Draw button', () => {
  it('reads "Draw again with my style" on a field holding a picture MSM drew', async () => {
    const drawn = artLookPng({ recipe: 'bricks', colour: RUBY, detail: 'normal', seed: 6 });
    expect(pictureDrawnByMsm(drawn)).toBe(drawn);
    expect(
      pictureDrawnByMsm(`data:image/png;base64,${Buffer.from(drawn).toString('base64')}`),
    ).toEqual(drawn);
    expect(pictureDrawnByMsm(new Uint8Array([1, 2, 3]))).toBeUndefined();
    expect(pictureDrawnByMsm(undefined)).toBeUndefined();
    render(
      <DrawButton
        testId="x-draw"
        field={{ kinds: ['block'], width: 16, height: 16, name: 'ruby_bricks', colour: RUBY }}
        target="t"
        current={drawn}
        onPick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('x-draw').textContent).toBe(DRAW_AGAIN_BUTTON);
    click('x-draw');
    const dialog = await screen.findByTestId('draw-dialog');
    expect(dialog.querySelector('h2')?.textContent).toBe(DRAW_AGAIN_WITH_MY_STYLE);
    expect(screen.getByTestId('draw-again-note').textContent).toContain(
      'leaning towards your style',
    );
    // The page starts at the picture's own seed, as described first.
    expect(screen.getByTestId('draw-variation-0').dataset.seed).toBe('6');
    expect(screen.getByTestId('draw-variation-0').dataset.role).toBe('described');
  });

  it('reads "Draw it for me" on a block field and opens the dialog lazily', async () => {
    render(
      <DrawButton
        testId="x-draw"
        field={{ kinds: ['block'], width: 16, height: 16 }}
        target="t"
        onPick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('x-draw').textContent).toBe('Draw it for me');
    click('x-draw');
    const dialog = await screen.findByTestId('draw-dialog');
    expect(dialog.textContent).toContain(DRAW_IT_FOR_ME);
  });

  it('is the sentence with the remaining routes on a field Blockloom cannot draw', () => {
    const kinds = [
      { kinds: ['entity'], width: 64, height: 32 },
      { kinds: ['entity'], width: 64, height: 64 },
      { kinds: ['icon'], width: 16, height: 16 },
      { kinds: ['particle'], width: 16, height: 16 },
      { kinds: ['block'], width: 32, height: 32 },
      { kinds: ['block'], width: 16, height: 16, name: 'ruby_block', finish: 'rough' },
    ] as const;
    for (const field of kinds) {
      const { unmount } = render(
        <DrawButton
          testId="x-draw"
          field={{ ...field, kinds: [...field.kinds] }}
          target="t"
          routes={['Make it with AI']}
          onPick={vi.fn()}
        />,
      );
      expect(screen.queryByTestId('x-draw')).toBeNull();
      expect(screen.getByTestId('x-draw-cant').textContent).toBe(
        `${BLOCKLOOM_CANT_DRAW} Use Make it with AI instead.`,
      );
      unmount();
    }
  });
});

const imageParameter = (
  id: string,
  label: string,
  extra: Partial<StarterParameter> = {},
): StarterParameter & { type: 'image' } =>
  ({ id, label, type: 'image', ...extra }) as StarterParameter & { type: 'image' };

describe('the Creator image field', () => {
  it('draws a block picture into the field without any AI host', async () => {
    const onChange = vi.fn();
    render(
      <CreatorImageField
        parameter={imageParameter('stone_picture', 'Stone picture')}
        value=""
        error={null}
        pickImage={async () => []}
        onChange={onChange}
        nameHint="Ruby Bricks"
        colourHint="#c41c34"
      />,
    );
    expect(screen.queryByTestId('param-stone_picture-ai')).toBeNull();
    click('param-stone_picture-draw');
    await screen.findByTestId('draw-dialog');
    expect(screen.getByTestId('draw-option-bricks').getAttribute('aria-selected')).toBe('true');
    click('draw-swatch-thing');
    click('draw-use');
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const url = onChange.mock.calls[0]?.[0] as string;
    const bytes = artLookPng({ recipe: 'bricks', colour: RUBY, detail: 'normal', seed: 0 });
    expect(url).toBe(`data:image/png;base64,${Buffer.from(bytes).toString('base64')}`);
  });

  it('draws an item field and a skin field (B955)', async () => {
    const sword = render(
      <CreatorImageField
        parameter={imageParameter('sword_picture', 'Sword picture')}
        value=""
        error={null}
        pickImage={async () => []}
        onChange={vi.fn()}
        nameHint="Ruby Sword"
      />,
    );
    // Blockloom draws items since core 1.17.0 (B950).
    expect(screen.getByTestId('param-sword_picture-draw').textContent).toBe('Draw it for me');
    sword.unmount();
    // A skin is painted by the core's `generateSkin`, on the humanoid unless told the model.
    const onChange = vi.fn();
    render(
      <CreatorImageField
        parameter={imageParameter('skin', 'Skin')}
        value=""
        error={null}
        pickImage={async () => []}
        onChange={onChange}
        nameHint="Ruby Pet"
      />,
    );
    expect(screen.queryByTestId('param-skin-draw-cant')).toBeNull();
    expect(screen.getByTestId('param-skin-draw').textContent).toBe('Draw it for me');
    click('param-skin-draw');
    await screen.findByTestId('draw-dialog');
    expect(screen.getByTestId('draw-option-mob_skin').getAttribute('aria-selected')).toBe('true');
    click('draw-use');
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0]?.[0] as string).toMatch(/^data:image\/png;base64,/);
  });
});

describe('the painter', () => {
  it('replaces the canvas with the drawn picture as one painter undo step', async () => {
    const onSave = vi.fn();
    render(
      <TextureEditorDialog
        name="demo:textures/block/ruby_ore.png"
        bytes={null}
        size={{ width: 16, height: 16 }}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );
    const undo = await screen.findByRole('button', { name: 'Undo' });
    expect(undo).toHaveProperty('disabled', true);
    click('texture-draw');
    await screen.findByTestId('draw-dialog');
    expect(screen.getByTestId('draw-option-ore').getAttribute('aria-selected')).toBe('true');
    click('draw-use');
    await waitFor(() => expect(screen.queryByTestId('draw-dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveProperty('disabled', false);
    click('texture-save');
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0]?.[0] as Uint8Array;
    const drawnPixels = saved.slice(8);
    expect(drawnPixels.some((value) => value !== 0)).toBe(true);
    expect([...drawnPixels.slice(3, 4)]).toEqual([255]);
  });

  it('has no Draw on a mob skin: the sentence instead', async () => {
    render(
      <TextureEditorDialog
        name="demo:textures/entity/golem.png"
        bytes={null}
        size={{ width: 64, height: 64 }}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect((await screen.findByTestId('texture-draw-cant')).textContent).toContain(
      BLOCKLOOM_CANT_DRAW,
    );
    expect(screen.queryByTestId('texture-draw')).toBeNull();
  });

  it('saves a new texture opened on a drawn picture without any change', async () => {
    render(
      <TextureEditorDialog
        name="demo:textures/item/ruby.png"
        bytes={new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 1, 2, 3, 255])}
        isNew
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByTestId('texture-save')).toHaveProperty('disabled', false);
  });
});

describe('New texture', () => {
  it('starts a block from a drawn picture: Draw… opens the dialog and the painter gets the bytes', async () => {
    const onPaint = vi.fn();
    render(<NewTextureDialog namespace="demo" existing={[]} onPaint={onPaint} onClose={vi.fn()} />);
    expect(screen.getByTestId('new-texture-start-blank')).toHaveProperty('checked', true);
    // An item starts from a drawing too since core 1.17.0 (B950); a mob skin cannot.
    expect(screen.getByTestId('new-texture-start-drawn')).toBeTruthy();
    fireEvent.change(screen.getByTestId('new-texture-kind'), { target: { value: 'skin' } });
    expect(screen.queryByTestId('new-texture-start-drawn')).toBeNull();
    expect(screen.getByTestId('new-texture-cant-draw').textContent).toContain(BLOCKLOOM_CANT_DRAW);
    fireEvent.change(screen.getByTestId('new-texture-kind'), { target: { value: 'block' } });
    expect(screen.queryByTestId('new-texture-cant-draw')).toBeNull();
    fireEvent.change(screen.getByTestId('new-texture-name'), { target: { value: 'ruby_planks' } });
    click('new-texture-start-drawn');
    const submit = screen.getByRole('button', { name: 'Draw…' });
    fireEvent.click(submit);
    await screen.findByTestId('draw-dialog');
    expect(screen.getByTestId('draw-option-planks').getAttribute('aria-selected')).toBe('true');
    click('draw-use');
    await waitFor(() => expect(onPaint).toHaveBeenCalledTimes(1));
    expect(onPaint).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'ruby_planks',
        path: 'textures/block/ruby_planks.png',
        bytes: artLookPng({ recipe: 'planks', colour: RUBY, detail: 'normal', seed: 0 }),
      }),
    );
  });

  it('keeps paintings blank', () => {
    render(<NewTextureDialog namespace="demo" existing={[]} onPaint={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByTestId('new-texture-kind'), { target: { value: 'painting' } });
    expect(screen.queryByTestId('new-texture-start-drawn')).toBeNull();
    expect(screen.getByTestId('new-texture-cant-draw').textContent).toBe(
      `${BLOCKLOOM_CANT_DRAW} Start blank and paint it.`,
    );
    expect(screen.getByRole('button', { name: 'Paint…' })).toBeTruthy();
  });
});
