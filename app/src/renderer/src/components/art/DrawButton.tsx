/**
 * The **Draw…** button of picture fields (ADR 0092 D10 (b)), beside **Make with AI**: it opens
 * the Draw dialog, which draws the picture on this machine with Blockloom (no key, no internet),
 * so it is shown without an AI host too. It reads "Draw it for me" (ADR 0130 D5). Since ADR 0141
 * (D3, D5) only a field Blockloom can draw ({@link drawable}: block faces, items, plants, worn
 * layers, masks, effect icons and particles since core 1.17.0, B950) gets the button; any other
 * field shows {@link BLOCKLOOM_CANT_DRAW} with the routes it still has ({@link CantDrawNote}).
 * The dialog and the drawing code load lazily on the first click, so the renderer's main chunk
 * does not carry them (ADR 0092 D17).
 *
 * Given `ai` (what Make with AI would make here), the **Draw it for me** dialog offers
 * **Make it with AI instead** when the chosen image service has a key (ADR 0093, 2026-11-22);
 * without a key nothing changes, so drawing stays the free route.
 *
 * @packageDocumentation
 */

import { loadArt } from '@msm/plugin-library';
import { Palette } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import type { AiPictureStyle } from '../../../../shared/ai-pictures';
import { aiPicturesReady, useAiPictures } from '../ai-pictures/ai-pictures-host';
import { MAKE_IT_WITH_AI } from '../ai-pictures/MakeWithAiButton';
import { MakeWithAiDialog } from '../ai-pictures/MakeWithAiDialog';
import type { AiPictureShape } from '../ai-pictures/shapes';
import { useMinecraftTextures } from '../mc-textures/host';
import { START_FROM_MINECRAFT } from '../mc-textures/StartFromMinecraftButton';
import { Button } from '../ui/Button';
import type { DrawPictureDialogProps } from './DrawPictureDialog';
import type { DrawnPicture } from './draw-model';
import { cantDrawWords, type DrawField, drawable } from './drawable';

export { BLOCKLOOM_CANT_DRAW, cantDrawWords, drawable } from './drawable';

/** The Draw dialog, loaded on first use (for callers that open it without the button). */
export const LazyDrawPictureDialog = lazy(() => loadDrawPictureDialog());

let dialogModule: Promise<typeof import('./DrawPictureDialog')> | null = null;

/**
 * The Draw dialog's module once loaded: rendered directly, without a Suspense boundary, so
 * React does not hold the dialog back (it throttles a boundary's reveal by about 300 ms).
 */
let loadedDialog: typeof import('./DrawPictureDialog') | null = null;

/**
 * Loads the Draw dialog's chunk and Blockloom's core (fetched on first use, B954) once. The
 * button starts both when the pointer or the focus reaches it, so the eight variants are drawn
 * at once on the click (ADR 0140 D13); a failed load is tried again on the next use.
 */
export function loadDrawPictureDialog(): Promise<typeof import('./DrawPictureDialog')> {
  if (dialogModule === null) {
    dialogModule = Promise.all([import('./DrawPictureDialog'), loadArt()]).then(
      ([module]) => {
        loadedDialog = module;
        return module;
      },
      (error: unknown) => {
        dialogModule = null;
        throw error;
      },
    );
  }
  return dialogModule;
}

const preloadDialog = (): void => {
  void loadDrawPictureDialog().catch(() => {});
};
const DrawPictureDialog = LazyDrawPictureDialog;

/** The button's words. */
export const DRAW_IT_FOR_ME_BUTTON = 'Draw it for me';
/**
 * The button's words on a field whose picture MSM drew (its PNG carries a drawing note, ADR
 * 0140 D7, D8; or an `msm-art` note, ADR 0141 D9).
 */
export const DRAW_AGAIN_BUTTON = 'Draw again with my style';
export const MAKE_IT_WITH_AI_INSTEAD = 'Make it with AI instead';
/** The words of the routes a field may still have when it cannot be drawn (ADR 0141 D3). */
export const CHOOSE_PICTURE_ROUTE = 'Choose picture…';
export const PICTURE_TO_TEXTURE_ROUTE = 'Picture to texture';

/** What Make with AI would make in place of a drawing (Very easy's offer). */
export interface DrawAiOffer {
  defaultPrompt: string;
  defaultStyle: AiPictureStyle;
  size: number;
  maxSize?: number;
  shape?: AiPictureShape;
  colour?: readonly [number, number, number];
  /** Writes the AI picture (one undo step). */
  onPick(bytes: Uint8Array): Promise<void> | void;
}

/**
 * What the Draw dialog draws for a texture at `name` (`ns:textures/block/ruby_ore.png` or a
 * bare path) of `width` by `height`: the picture kind from its folder (`block`, `item`,
 * `particle`, `mob_effect` an icon, `entity` worn and mob pictures); {@link drawable} says
 * whether Blockloom has a recipe of that kind and size.
 */
export function drawFieldForTexture(name: string, width: number, height: number): DrawField {
  const path = name.slice(name.indexOf(':') + 1);
  const folder = /(?:^|\/)textures\/([^/]+)\//.exec(path)?.[1];
  const base = { width, height, name: path };
  switch (folder) {
    case 'block':
      return { ...base, kinds: ['block', 'item'] };
    case 'item':
      return { ...base, kinds: ['item', 'block'] };
    case 'particle':
      return { ...base, kinds: ['particle'] };
    case 'mob_effect':
      return { ...base, kinds: ['icon'] };
    case 'entity':
      return { ...base, kinds: ['entity'] };
    default:
      return { ...base, kinds: ['block', 'item'] };
  }
}

/** Props of {@link DrawButton}. */
export interface DrawButtonProps {
  /** The button's test id (the dialog keeps its own). */
  testId: string;
  /** What the field wants drawn. */
  field: DrawField;
  /** What is being drawn, for the dialog's title. */
  target: string;
  /** Writes the picked picture (one undo step); rejects with a message when it cannot. */
  onPick(picture: DrawnPicture): Promise<void> | void;
  disabled?: boolean;
  /** A tooltip, for example why the button is disabled. */
  title?: string;
  className?: string;
  /** The offer of Make with AI in the Draw dialog, when a key is set. */
  ai?: DrawAiOffer;
  /**
   * The other ways to make this picture that sit beside the button ("Make it with AI",
   * "Choose picture…"), named in the sentence a field Blockloom cannot draw shows.
   */
  routes?: readonly string[];
  /**
   * The picture the field holds now (PNG bytes or a `data:` URL), when it has one: a picture
   * MSM drew (its PNG carries a drawing note) turns the button into **Draw again with my style**
   * (ADR 0140 D8), which opens the dialog on that picture's look, leaning towards My style.
   */
  current?: Uint8Array | string | undefined;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The `tEXt` keywords of a drawing's note (`blockloom`; `msm-art` of MSM's earlier drawer). */
const NOTE_KEYWORDS = new Set(['blockloom', 'msm-art']);

/** PNG bytes of a `data:` URL, or `undefined` for anything but a base64 PNG. */
function bytesOfDataUrl(url: string): Uint8Array | undefined {
  const match = /^data:image\/png;base64,(.*)$/s.exec(url);
  if (match === null) return undefined;
  try {
    return Uint8Array.from(atob(match[1] as string), (ch) => ch.charCodeAt(0));
  } catch {
    return undefined;
  }
}

/**
 * The field's picture when MSM drew it: PNG bytes with a `blockloom` or `msm-art` `tEXt` note
 * (only the chunk headers are read; the Draw dialog reads the note itself), else `undefined`.
 */
export function pictureDrawnByMsm(
  current: Uint8Array | string | undefined,
): Uint8Array | undefined {
  const png = typeof current === 'string' ? bytesOfDataUrl(current) : current;
  if (png === undefined || png.length < 8) return undefined;
  if (PNG_SIGNATURE.some((byte, i) => png[i] !== byte)) return undefined;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8;
  while (at + 12 <= png.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === 'IEND' || at + 12 + length > png.length) break;
    if (type === 'tEXt') {
      const data = png.subarray(at + 8, at + 8 + length);
      const nul = data.indexOf(0);
      if (nul > 0 && NOTE_KEYWORDS.has(String.fromCharCode(...data.subarray(0, nul)))) {
        return png;
      }
    }
    at += 12 + length;
  }
  return undefined;
}

/**
 * The routes a picture field still has, in words, for {@link CantDrawNote}: `choose` adds
 * "Choose picture…", `minecraft` "Start from a Minecraft texture…" when the app can read the
 * user's Minecraft textures, `ai` "Make it with AI" when the app has AI pictures (the buttons
 * beside the field are shown only then), and `extra` the field's own words (a painter's).
 */
export function usePictureRoutes(options: {
  choose?: boolean;
  minecraft?: boolean;
  ai?: boolean;
  extra?: readonly string[];
}): string[] {
  const ai = useAiPictures();
  const minecraft = useMinecraftTextures();
  return [
    ...(options.extra ?? []),
    ...(options.choose === true ? [CHOOSE_PICTURE_ROUTE] : []),
    ...(options.minecraft === true && minecraft !== null ? [START_FROM_MINECRAFT] : []),
    ...(options.ai === true && ai !== null ? [MAKE_IT_WITH_AI] : []),
  ];
}

/** Props of {@link CantDrawNote}. */
export interface CantDrawNoteProps {
  testId: string;
  /** The routes the field still has, in words. */
  routes?: readonly string[];
  className?: string;
}

/**
 * The sentence of a field Blockloom cannot draw (ADR 0141 D3): "Blockloom can't draw this yet."
 * and the routes that remain.
 */
export function CantDrawNote(props: CantDrawNoteProps) {
  return (
    <span
      className={`text-muted text-xs ${props.className ?? ''}`.trim()}
      data-testid={props.testId}
    >
      {cantDrawWords(props.routes ?? [])}
    </span>
  );
}

/**
 * **Draw it for me** on a field Blockloom draws; on any other field, {@link CantDrawNote} with
 * the test id `<testId>-cant`.
 */
export function DrawButton(props: DrawButtonProps) {
  const [open, setOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const host = useAiPictures();
  const offer = props.ai !== undefined && host !== null && aiPicturesReady(host.status);
  const again = useMemo(() => pictureDrawnByMsm(props.current), [props.current]);
  if (!drawable(props.field)) {
    return (
      <CantDrawNote
        testId={`${props.testId}-cant`}
        {...(props.routes === undefined ? {} : { routes: props.routes })}
        {...(props.className === undefined ? {} : { className: props.className })}
      />
    );
  }
  const dialogProps: DrawPictureDialogProps = {
    field: props.field,
    target: props.target,
    onPick: props.onPick,
    onClose: () => setOpen(false),
    ...(again === undefined ? {} : { again }),
    ...(offer
      ? {
          alternative: {
            label: MAKE_IT_WITH_AI_INSTEAD,
            testId: `${props.testId}-ai-instead`,
            onChoose: () => {
              setOpen(false);
              setAiOpen(true);
            },
          },
        }
      : {}),
  };
  return (
    <>
      <Button
        data-testid={props.testId}
        className={props.className}
        disabled={props.disabled}
        title={props.title ?? 'Let Blockloom draw this picture'}
        onPointerEnter={preloadDialog}
        onFocus={preloadDialog}
        onClick={() => setOpen(true)}
      >
        <Palette size={12} aria-hidden />
        {again === undefined ? DRAW_IT_FOR_ME_BUTTON : DRAW_AGAIN_BUTTON}
      </Button>
      {open &&
        (loadedDialog === null ? (
          <Suspense fallback={null}>
            <DrawPictureDialog {...dialogProps} />
          </Suspense>
        ) : (
          <loadedDialog.DrawPictureDialog {...dialogProps} />
        ))}
      {aiOpen && host !== null && props.ai !== undefined && (
        <MakeWithAiDialog
          host={host}
          target={props.target}
          defaultPrompt={props.ai.defaultPrompt}
          defaultStyle={props.ai.defaultStyle}
          size={props.ai.size}
          {...(props.ai.maxSize === undefined ? {} : { maxSize: props.ai.maxSize })}
          {...(props.ai.shape === undefined ? {} : { shape: props.ai.shape })}
          {...(props.ai.colour === undefined ? {} : { colour: props.ai.colour })}
          onPick={props.ai.onPick}
          onClose={() => setAiOpen(false)}
        />
      )}
    </>
  );
}
