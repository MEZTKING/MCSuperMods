// @vitest-environment happy-dom
/**
 * The Draw dialog and its buttons outside the Studios (B495, ADR 0092 D9, D10; Blockloom only
 * since ADR 0141 D5, B963): the Blockloom tiles, colour, finish and detail, six variations and
 * New looks, Use this picture, the plain view, Describe it on every recipe, the Creator's image
 * fields (Draw on a block field, the sentence on an item or skin field), the painter's one undo
 * step, and New texture from a drawn block picture.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { artLookPng } from '@msm/plugin-library';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLOCKLOOM_CANT_DRAW,
  DrawButton,
} from '../../../src/renderer/src/components/art/DrawButton';
import {
  DRAW_IT_FOR_ME,
  DrawPictureDialog,
} from '../../../src/renderer/src/components/art/DrawPictureDialog';
import type { DrawnPicture } from '../../../src/renderer/src/components/art/draw-model';
import { CreatorImageField } from '../../../src/renderer/src/components/creator/CreatorImageField';
import { NewTextureDialog } from '../../../src/renderer/src/components/texture-editor/NewTextureDialog';
import { TextureEditorDialog } from '../../../src/renderer/src/components/texture-editor/TextureEditorDialog';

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
  [0, 1, 2, 3, 4, 5].map((index) => screen.getByTestId(`draw-variation-${index}`).dataset.seed);

describe('the Draw dialog', () => {
  it('offers the fitting recipes, six variations, New looks, and hands over the pick', async () => {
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
    expect(screen.queryByTestId('draw-option-sword')).toBeNull();
    expect(screen.queryByTestId('draw-option-door_bottom')).toBeNull();
    expect(screen.queryByTestId('draw-option-polished')).toBeNull();
    expect(screen.queryByTestId('draw-style-classic')).toBeNull();
    expect(screen.getByTestId('draw-option-bricks').textContent).toContain('Bricks');
    expect(seeds()).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(screen.getByTestId('draw-detail-normal')).toHaveProperty('checked', true);
    expect(screen.queryByTestId('draw-swatch-thing')).toBeNull();
    expect(screen.getByLabelText('Frost')).toBeTruthy();

    click('draw-option-bricks');
    click('draw-swatch-frost');
    click('draw-detail-rough');
    click('draw-new-looks');
    expect(seeds()).toEqual(['6', '7', '8', '9', '10', '11']);
    click('draw-variation-2');
    expect(screen.getByTestId('draw-variation-2').getAttribute('aria-selected')).toBe('true');
    click('draw-use');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onPick).toHaveBeenCalledTimes(1);
    const picture = onPick.mock.calls[0]?.[0] as DrawnPicture;
    expect(picture.pngs).toEqual([
      artLookPng({ recipe: 'bricks', colour: FROST, detail: 'rough', seed: 8 }),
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
    expect(screen.getByTestId('draw-variation-5')).toBeTruthy();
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

  it('offers Describe it on every recipe it shows', () => {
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
      expect(screen.getByTestId('draw-description')).toBeTruthy();
    }
  });

  it('says Blockloom cannot draw a field it has no recipe for', () => {
    render(
      <DrawPictureDialog
        field={{ kinds: ['item'], width: 16, height: 16, name: 'ruby_sword' }}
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

describe('the Draw button', () => {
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
      { kinds: ['item'], width: 16, height: 16 },
      { kinds: ['entity'], width: 64, height: 32 },
      { kinds: ['entity'], width: 64, height: 64 },
      { kinds: ['icon'], width: 18, height: 18 },
      { kinds: ['particle'], width: 8, height: 8 },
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

  it('has no Draw on an item or a skin field: the sentence and Choose picture instead', () => {
    for (const parameter of [
      imageParameter('sword_picture', 'Sword picture'),
      imageParameter('skin', 'Skin'),
    ]) {
      const { unmount } = render(
        <CreatorImageField
          parameter={parameter}
          value=""
          error={null}
          pickImage={async () => []}
          onChange={vi.fn()}
          nameHint="Ruby Sword"
        />,
      );
      expect(screen.queryByTestId(`param-${parameter.id}-draw`)).toBeNull();
      expect(screen.getByTestId(`param-${parameter.id}-draw-cant`).textContent).toBe(
        `${BLOCKLOOM_CANT_DRAW} Use Choose picture… instead.`,
      );
      expect(screen.getByTestId(`param-${parameter.id}`).textContent).toBe('Choose picture…');
      unmount();
    }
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

  it('has no Draw on an item picture: the sentence instead', async () => {
    render(
      <TextureEditorDialog
        name="demo:textures/item/ruby.png"
        bytes={null}
        size={{ width: 16, height: 16 }}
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
    // An item cannot start from a drawing.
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
