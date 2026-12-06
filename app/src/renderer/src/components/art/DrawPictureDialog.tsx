/**
 * The Draw dialog (ADR 0092 D9, ADR 0140 D2, D3, D6, D8): **What is it?** (tiles of the recipes
 * that fit the field, in words with a thumbnail), **Colour** (a colour well, the ten Surprise me
 * theme colours and "The thing's colour" when the field knows it), **Second colour** where the
 * recipe takes one, **Finish**, **Detail** (Smooth, Normal, Rough) and **eight** variants a page,
 * each with **I like this**; **New looks** for eight more, **More like these** for eight around
 * the liked ones, **Match my picture** (choose, drop or paste a picture: its colours, shown as
 * swatches, are mapped onto the drawing; **Keep these colours in my style**) and **Use this
 * picture**. Plain by default (ADR 0130; title "Draw it for me"): Colour, Describe it, Match my
 * picture and the variants, drawing what the field's name points at; What is it?, Second colour,
 * Finish, Detail and where the picture is saved are under **More options**. Since ADR 0141 (D5)
 * the dialog offers only the pictures Blockloom draws (ADR 0135; since core 1.17.0, B950, block
 * faces, items, plants, worn layers, masks, effect icons and particles), the block faces with
 * **Describe it**; the variants follow the words live. Everything is drawn on this machine by
 * Blockloom: no key, no internet.
 *
 * With My style off a page is the look as set at eight seeds (the first six are the pictures of
 * the six-a-page dialog); with it on (or **Draw again with my style**, given `again`) a page is
 * one as described, four near my style and three something different, each labelled in words.
 * **I like this** records a pick in My style through `useMyStyle` (B946) and in this dialog's
 * list for **More like these**. The picked picture goes to the field's `onPick`, which writes it
 * as one undo step; nothing but the PNG (and its note) is kept in the project.
 *
 * This module is a lazy chunk: `DrawButton` imports it with `lazy()`, and it alone imports My
 * style's hook and the taste functions.
 *
 * Test ids: `draw-dialog`, `draw-option-<id>`, `draw-colour`, `draw-swatch-<word>`,
 * `draw-swatch-thing`, `draw-accent`, `draw-accent-reset`, `draw-finish`,
 * `draw-detail-<level>`, `draw-variation-<n>` (its `data-seed` and `data-role`),
 * `draw-role-<n>`, `draw-like-<n>`, `draw-new-looks`, `draw-more-like-these`, `draw-use`,
 * `draw-cancel`, `draw-description`, `draw-match`, `draw-match-choose`,
 * `draw-match-swatch-<n>`, `draw-match-keep`, `draw-match-kept`, `draw-match-clear`,
 * `draw-match-error`, `draw-style-note`, `draw-again-note`, `draw-empty`, `draw-error`.
 *
 * @packageDocumentation
 */

import { type ArtDetail, minecraftArt, readArtNote } from '@msm/plugin-library';
import { Heart } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import { fieldClass } from '../NewElementDialog';
import { decodePicture } from '../texture-editor/png-canvas';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions } from '../ui/MoreOptions';
import {
  againFromNote,
  DETAIL_LABELS,
  type DrawBasis,
  type DrawField,
  type DrawnPicture,
  type DrawOption,
  type DrawState,
  describes,
  drawOptions,
  drawPicture,
  drawReducer,
  drawVariant,
  finishLabel,
  hexToRgb,
  initialDrawState,
  isLiked,
  PLAIN_BASIS,
  pageVariants,
  pngUrl,
  rgbToHex,
  roleLabel,
  THEME_SWATCHES,
  variantPick,
} from './draw-model';
import { BLOCKLOOM_CANT_DRAW } from './drawable';
import { type MyStyleStore, useMyStyle, windowMyStyleStore } from './use-my-style';

/** The dialog's title. */
export const DRAW_IT_FOR_ME = 'Draw it for me';

/** The dialog's title and the button's words when the field's picture is drawn again. */
export const DRAW_AGAIN_WITH_MY_STYLE = 'Draw again with my style';

/** The largest edge of a picture Match my picture reads (its colours, not its detail). */
const MATCH_EDGE = 256;

/** A picture the user gave Match my picture. */
interface GivenPicture {
  readonly name: string;
  readonly data: Uint8Array;
}

/** Props of {@link DrawPictureDialog}. */
export interface DrawPictureDialogProps {
  /** What the field wants. */
  field: DrawField;
  /** What is being drawn, after the title: "ruby_mod:textures/item/ruby.png". */
  target: string;
  /** Writes the picked picture (one undo step); rejects with a message when it cannot. */
  onPick(picture: DrawnPicture): Promise<void> | void;
  onClose(): void;
  /** The title in place of "Draw it for me". */
  title?: string;
  /** The pick button's words in place of "Use this picture". */
  useLabel?: string;
  /**
   * Another way to make the picture, offered in the footer: **Draw it for me**
   * offers **Make it with AI instead** when an image service has a key (ADR 0093, 2026-11-22).
   */
  alternative?: { label: string; testId: string; onChoose(): void };
  /**
   * **Draw again with my style** (ADR 0140 D8): the field's picture (PNG bytes); its note
   * gives the look to start from, and the page leans towards My style.
   */
  again?: Uint8Array;
  /** My style's store; by default the window's (`null`: none, as without the bridge). */
  myStyle?: MyStyleStore | null;
  /** **Choose picture…** of Match my picture; by default the app's file dialog. */
  pickPicture?: () => Promise<readonly GivenPicture[]>;
}

const DETAILS: readonly ArtDetail[] = ['smooth', 'normal', 'rough'];

const CHECKER =
  'bg-[repeating-conic-gradient(#d8d8d8_0_25%,#b8b8b8_0_50%)] bg-[length:8px_8px] [image-rendering:pixelated]';

const PICTURE_FILTERS = [
  { name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] },
];

/** The app's file dialog for a picture, or none without the bridge. */
async function pickWithApp(): Promise<readonly GivenPicture[]> {
  const dialogs = (
    globalThis as {
      msm?: {
        dialogs?: {
          pickFiles(opts: {
            title: string;
            filters?: { name: string; extensions: string[] }[];
          }): Promise<GivenPicture[]>;
        };
      };
    }
  ).msm?.dialogs;
  if (dialogs === undefined) return [];
  return dialogs.pickFiles({ title: 'Match my picture', filters: PICTURE_FILTERS });
}

/** The picture files among dropped or pasted files. */
function pictureFiles(files: readonly File[]): File[] {
  return files.filter(
    (file) => file.type.startsWith('image/') || /\.(png|jpe?g|gif|bmp|webp)$/i.test(file.name),
  );
}

export function DrawPictureDialog(props: DrawPictureDialogProps) {
  const { field } = props;
  const options = useMemo(() => drawOptions(field), [field]);
  const again = useMemo(
    () =>
      props.again === undefined ? undefined : againFromNote(readArtNote(props.again), options),
    [props.again, options],
  );
  const drawingAgain = props.again !== undefined;
  const [state, dispatch] = useReducer(drawReducer, field.colour, (colour) =>
    initialDrawState(options, colour, again),
  );
  const my = useMyStyle(props.myStyle === undefined ? windowMyStyleStore() : props.myStyle);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const colourId = useId();
  const accentId = useId();
  const finishId = useId();
  const describeId = useId();
  const option = options.find((entry) => entry.id === state.option) ?? options[0];
  const { colour, detail } = state;
  const describing = describes(option, state.finish);
  const leaning = drawingAgain || my.state.active;

  // The style a page leans towards: My style as it is when the page is made (a snapshot, so a
  // like does not reshuffle the page), once it has loaded.
  const styleBasis = (): DrawBasis =>
    leaning ? { kind: 'style', style: my.state.style } : PLAIN_BASIS;
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current || my.state.status !== 'ready') return;
    settled.current = true;
    if (leaning) dispatch({ type: 'basis', basis: { kind: 'style', style: my.state.style } });
  }, [my.state.status, leaning, my.state.style]);

  // The variants follow the look, the words and the palette as they change (ADR 0135 D6); a
  // like changes neither.
  const { option: optionId, accent, finish, description, page, basis, palette } = state;
  const drawnAgain = state.again;
  const look = useMemo<DrawState>(
    () => ({
      option: optionId,
      colour,
      accent,
      finish,
      detail,
      description,
      page,
      basis,
      palette,
      again: drawnAgain,
      liked: [],
      selected: 0,
    }),
    [optionId, colour, accent, finish, detail, description, page, basis, palette, drawnAgain],
  );
  const variations = useMemo(
    () =>
      option === undefined
        ? []
        : pageVariants(option, look).map((variant) => {
            const picture = drawVariant(option, look, variant);
            return {
              variant,
              picture,
              pick: variantPick(option, variant),
              url: pngUrl(picture.pngs[0] as Uint8Array),
            };
          }),
    [option, look],
  );

  const use = async (): Promise<void> => {
    const chosen = variations[state.selected] ?? variations[0];
    if (chosen === undefined) return;
    setSaving(true);
    setError(null);
    try {
      await props.onPick(chosen.picture);
      props.onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleLike = (pick: (typeof variations)[number]['pick']): void => {
    const liked = isLiked(state, pick);
    dispatch({ type: 'like', pick });
    void my.store?.update((style) =>
      liked ? minecraftArt.removePick(style, pick) : minecraftArt.addPick(style, pick),
    );
  };

  /** Match my picture: the colours of the first picture given. */
  const match = async (pictures: readonly GivenPicture[]): Promise<void> => {
    const first = pictures[0];
    if (first === undefined) return;
    setMatchError(null);
    setKept(false);
    try {
      const image = await decodePicture(first.data, MATCH_EDGE);
      const colours = minecraftArt.paletteFromPicture(image.data, image.width, image.height);
      if (colours.length === 0) {
        setMatchError('That picture is see-through all over: it has no colours to take.');
        return;
      }
      dispatch({ type: 'palette', palette: colours });
    } catch (caught) {
      setMatchError(caught instanceof Error ? caught.message : String(caught));
    }
  };
  const matchFiles = (files: readonly File[]): void => {
    const images = pictureFiles(files);
    if (images.length === 0) return;
    void Promise.all(
      images.map(async (file) => ({
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
      })),
    ).then(match);
  };
  const choosePicture = async (): Promise<void> => {
    try {
      await match(await (props.pickPicture ?? pickWithApp)());
    } catch (caught) {
      setMatchError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  // Paste a picture while the dialog is open: Match my picture takes its colours.
  const matchRef = useRef(matchFiles);
  matchRef.current = matchFiles;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      const files = pictureFiles([...(event.clipboardData?.files ?? [])]);
      if (files.length === 0) return;
      event.preventDefault();
      matchRef.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const title = props.title ?? (drawingAgain ? DRAW_AGAIN_WITH_MY_STYLE : DRAW_IT_FOR_ME);
  const thing = field.colour;
  const more = basis.kind === 'style' && basis.more === true;
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open && !saving) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <DialogContent
          data-testid="draw-dialog"
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[70] flex max-h-[92vh] w-[min(94vw,820px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
          <p className="text-xs text-muted">
            Blockloom draws it here, without a key or the internet. You can paint over it
            afterwards.
          </p>
          {again !== undefined && (
            <p className="text-xs" data-testid="draw-again-note">
              {again.words}
            </p>
          )}
          {option === undefined ? (
            <p className="text-sm" data-testid="draw-empty">
              {BLOCKLOOM_CANT_DRAW} Paint it or choose a picture instead.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor={colourId} className="text-sm font-medium">
                  Colour
                </label>
                <input
                  id={colourId}
                  type="color"
                  data-testid="draw-colour"
                  value={rgbToHex(state.colour)}
                  onChange={(event) => {
                    const next = hexToRgb(event.target.value);
                    if (next !== null) dispatch({ type: 'colour', colour: next });
                  }}
                />
                {thing !== undefined && (
                  <Button
                    data-testid="draw-swatch-thing"
                    aria-pressed={rgbToHex(state.colour) === rgbToHex(thing)}
                    onClick={() => dispatch({ type: 'colour', colour: thing })}
                  >
                    <span
                      aria-hidden
                      className="size-3 rounded-sm border border-border"
                      style={{ backgroundColor: rgbToHex(thing) }}
                    />
                    The thing's colour
                  </Button>
                )}
                {THEME_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.word}
                    type="button"
                    aria-label={swatch.word}
                    title={swatch.word}
                    aria-pressed={rgbToHex(state.colour) === swatch.hex}
                    data-testid={`draw-swatch-${swatch.word.toLowerCase()}`}
                    className="size-5 cursor-pointer rounded border border-border"
                    style={{ backgroundColor: swatch.hex }}
                    onClick={() => {
                      const next = hexToRgb(swatch.hex);
                      if (next !== null) dispatch({ type: 'colour', colour: next });
                    }}
                  />
                ))}
              </div>
              {describing && (
                <div className="flex flex-col gap-0.5">
                  <label htmlFor={describeId} className="text-sm font-medium">
                    Describe it
                  </label>
                  <input
                    id={describeId}
                    type="text"
                    data-testid="draw-description"
                    className={fieldClass}
                    maxLength={360}
                    value={state.description}
                    placeholder="For example: mossy cobblestone with cyan crystals"
                    onChange={(event) =>
                      dispatch({ type: 'description', description: event.target.value })
                    }
                  />
                  <span className="text-xs text-muted">
                    Name a block such as netherrack, deepslate or gold ore, and add words like
                    mossy, cracked, glowing, frosted, ancient, charred, wet or flowers. A colour
                    next to crystals or veins colours them; any other colour tints the block.
                  </span>
                </div>
              )}
              <MatchMyPicture
                palette={state.palette}
                kept={kept}
                error={matchError}
                canKeep={my.store !== null}
                onChoose={() => void choosePicture()}
                onDropFiles={matchFiles}
                onKeep={() => {
                  const colours = state.palette;
                  if (colours === undefined) return;
                  void my.store
                    ?.update((style) => minecraftArt.keepPalette(style, colours))
                    .then((ok) => setKept(ok));
                }}
                onClear={() => {
                  setKept(false);
                  setMatchError(null);
                  dispatch({ type: 'palette', palette: undefined });
                }}
              />
              {basis.kind === 'style' && (
                <p className="text-xs text-muted" data-testid="draw-style-note">
                  {more
                    ? 'These are drawn around the pictures you liked here.'
                    : my.state.picks > 0
                      ? `Leaning towards your style (learned from ${my.state.picks} ${my.state.picks === 1 ? 'picture' : 'pictures'} you liked).`
                      : 'Like the pictures you like: your style learns from them.'}
                </p>
              )}
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="listbox"
                aria-label="Variations"
              >
                {variations.map(({ variant, url, picture, pick }) => {
                  const index = variant.index;
                  const liked = isLiked(state, pick);
                  const words =
                    variant.role === undefined ? undefined : roleLabel(variant.role, more);
                  return (
                    <fieldset
                      key={`${variant.seed}-${index}`}
                      aria-label={`Variation ${index + 1}`}
                      className={`m-0 flex min-w-0 flex-col items-center gap-1 rounded border p-1.5 ${state.selected === index ? 'border-accent' : 'border-border'}`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={state.selected === index}
                        aria-label={
                          words === undefined
                            ? `Variation ${index + 1}`
                            : `Variation ${index + 1}: ${words}`
                        }
                        data-testid={`draw-variation-${index}`}
                        data-seed={variant.seed}
                        data-role={variant.role ?? 'plain'}
                        className="flex flex-col items-center gap-1"
                        onClick={() => dispatch({ type: 'select', index })}
                      >
                        <img
                          alt=""
                          src={url}
                          className={`size-20 object-contain ${CHECKER}`}
                          style={{ aspectRatio: `${picture.width} / ${picture.height}` }}
                        />
                        {words !== undefined && (
                          <span
                            className="text-[10px] text-muted"
                            data-testid={`draw-role-${index}`}
                          >
                            {words}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-pressed={liked}
                        data-testid={`draw-like-${index}`}
                        className={`flex items-center gap-1 rounded px-1 text-[11px] ${liked ? 'text-accent' : 'text-muted'}`}
                        onClick={() => toggleLike(pick)}
                      >
                        <Heart size={11} aria-hidden fill={liked ? 'currentColor' : 'none'} />
                        <span>I like this</span>
                      </button>
                    </fieldset>
                  );
                })}
              </div>
            </>
          )}
          {option !== undefined && (
            <MoreOptions storageKey="draw-picture">
              <WhatIsIt
                options={options}
                option={option}
                colour={colour}
                detail={detail}
                onPick={(id) => dispatch({ type: 'option', option: id })}
              />
              {option.colours === 2 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <label htmlFor={accentId} className="text-sm font-medium">
                    Second colour
                  </label>
                  <input
                    id={accentId}
                    type="color"
                    data-testid="draw-accent"
                    value={state.accent === undefined ? '#808080' : rgbToHex(state.accent)}
                    onChange={(event) => {
                      const next = hexToRgb(event.target.value);
                      if (next !== null) dispatch({ type: 'accent', accent: next });
                    }}
                  />
                  {state.accent === undefined ? (
                    <span className="text-xs text-muted">Its own colour until you pick one.</span>
                  ) : (
                    <Button
                      data-testid="draw-accent-reset"
                      onClick={() => dispatch({ type: 'accent', accent: undefined })}
                    >
                      Its own colour
                    </Button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {option.finishes.length > 0 && (
                  <span className="flex items-center gap-1.5">
                    <label htmlFor={finishId} className="text-sm font-medium">
                      Finish
                    </label>
                    <select
                      id={finishId}
                      data-testid="draw-finish"
                      className={fieldClass}
                      value={state.finish ?? option.finishes[0]}
                      onChange={(event) => dispatch({ type: 'finish', finish: event.target.value })}
                    >
                      {option.finishes.map((finish) => (
                        <option key={finish} value={finish}>
                          {finishLabel(finish)}
                        </option>
                      ))}
                    </select>
                  </span>
                )}
                <span className="flex items-center gap-1.5" role="radiogroup" aria-label="Detail">
                  <span className="text-sm font-medium">Detail</span>
                  {DETAILS.map((detail) => (
                    <label key={detail} className="flex items-center gap-1 text-sm">
                      <input
                        type="radio"
                        name="draw-detail"
                        data-testid={`draw-detail-${detail}`}
                        checked={state.detail === detail}
                        onChange={() => dispatch({ type: 'detail', detail })}
                      />
                      {DETAIL_LABELS[detail]}
                    </label>
                  ))}
                </span>
              </div>
              <p className="text-xs text-muted" data-testid="draw-target">
                Saved as {props.target}
              </p>
            </MoreOptions>
          )}
          {error !== null && (
            <p role="alert" className="text-sm text-error" data-testid="draw-error">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-1.5">
            {option !== undefined && (
              <span className="mr-auto flex gap-1.5">
                <Button
                  data-testid="draw-new-looks"
                  disabled={saving}
                  onClick={() => dispatch({ type: 'new-looks', basis: styleBasis() })}
                >
                  New looks
                </Button>
                <Button
                  data-testid="draw-more-like-these"
                  disabled={saving || state.liked.length === 0}
                  title={
                    state.liked.length === 0
                      ? 'Choose I like this on one or more pictures first.'
                      : undefined
                  }
                  onClick={() => dispatch({ type: 'more-like-these' })}
                >
                  More like these
                </Button>
              </span>
            )}
            {props.alternative !== undefined && (
              <Button
                data-testid={props.alternative.testId}
                disabled={saving}
                onClick={props.alternative.onChoose}
              >
                {props.alternative.label}
              </Button>
            )}
            <Button
              data-testid="draw-use"
              disabled={option === undefined || saving}
              onClick={() => void use()}
            >
              {saving ? 'Saving…' : (props.useLabel ?? 'Use this picture')}
            </Button>
            <Button data-testid="draw-cancel" disabled={saving} onClick={props.onClose}>
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

export default DrawPictureDialog;

/**
 * **Match my picture** (ADR 0140 D6): choose, drop or paste a picture of your own; its colours
 * (up to eight, darkest first) are shown as swatches and mapped onto every variant. The picture
 * itself is not kept.
 */
function MatchMyPicture(props: {
  palette: DrawState['palette'];
  kept: boolean;
  error: string | null;
  canKeep: boolean;
  onChoose(): void;
  onDropFiles(files: readonly File[]): void;
  onKeep(): void;
  onClear(): void;
}) {
  const { palette } = props;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop target; Choose picture… is the keyboard path
    <div
      className="flex flex-wrap items-center gap-1.5 rounded border border-dashed border-border p-1.5"
      data-testid="draw-match"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        props.onDropFiles([...event.dataTransfer.files]);
      }}
    >
      <span className="text-sm font-medium">Match my picture</span>
      <Button data-testid="draw-match-choose" onClick={props.onChoose}>
        Choose picture…
      </Button>
      {palette === undefined ? (
        <span className="text-xs text-muted">
          Or drop or paste one: Blockloom draws in its colours.
        </span>
      ) : (
        <>
          <ul className="m-0 flex list-none gap-0.5 p-0" aria-label="The picture's colours">
            {palette.map((hex, index) => (
              <li
                key={hex}
                title={hex}
                aria-label={hex}
                data-testid={`draw-match-swatch-${index}`}
                className="size-4 rounded-sm border border-border"
                style={{ backgroundColor: hex }}
              />
            ))}
          </ul>
          {props.canKeep &&
            (props.kept ? (
              <span className="text-xs text-muted" data-testid="draw-match-kept">
                Kept in your style.
              </span>
            ) : (
              <Button data-testid="draw-match-keep" onClick={props.onKeep}>
                Keep these colours in my style
              </Button>
            ))}
          <Button data-testid="draw-match-clear" onClick={props.onClear}>
            Its own colours
          </Button>
        </>
      )}
      {props.error !== null && (
        <span role="alert" className="text-xs text-error" data-testid="draw-match-error">
          {props.error}
        </span>
      )}
    </div>
  );
}

/** **What is it?**: a tile per recipe that fits the field (drawn while More options is open). */
function WhatIsIt(props: {
  options: readonly DrawOption[];
  option: DrawOption;
  colour: DrawState['colour'];
  detail: DrawState['detail'];
  onPick(id: string): void;
}) {
  const { options, colour, detail } = props;
  // Tiles follow the colour and detail only (seed 0, each recipe's own finish and second
  // colour, no words).
  const tiles = useMemo(
    () =>
      options.map((entry) => {
        const look = { ...initialDrawState([entry]), colour, detail };
        return {
          option: entry,
          url: pngUrl(drawPicture(entry, look, 0).pngs[0] as Uint8Array),
        };
      }),
    [options, colour, detail],
  );
  const option = props.option;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium">What is it?</legend>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-1"
        role="listbox"
        aria-label="What is it?"
      >
        {tiles.map(({ option: entry, url }) => (
          <button
            key={entry.id}
            type="button"
            role="option"
            aria-selected={entry.id === option.id}
            data-testid={`draw-option-${entry.id}`}
            className={`flex items-center gap-1.5 rounded border p-1 text-left text-xs ${entry.id === option.id ? 'border-accent' : 'border-border'}`}
            onClick={() => props.onPick(entry.id)}
          >
            <img alt="" src={url} className={`size-8 shrink-0 ${CHECKER}`} />
            {entry.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
