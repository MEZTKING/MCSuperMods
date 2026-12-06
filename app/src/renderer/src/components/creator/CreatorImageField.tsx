/**
 * The Creator's `image` field (ADR 0044 D7): "Choose picture…" opens the host's file picker
 * (`platform.dialogs.pickFiles`, PNG filter), checks the bytes with the wizard's helpers
 * (`checkPngBytes`: the PNG signature, `maxBytes`, `maxSize`) and stores the PNG as a `data:`
 * URL; a thumbnail and its size in pixels, or "No image", and "Remove image". A refused file
 * shows its error under the field and keeps the previous value.
 *
 * Test ids as the wizard's image field: `param-<id>` (the choose button), `param-<id>-field`,
 * `param-<id>-thumbnail`, `param-<id>-empty`, `param-<id>-summary`, `param-<id>-clear`,
 * `param-<id>-error`; `param-<id>-draw` (**Draw…**, ADR 0092 D10, only on a block face Blockloom
 * draws, ADR 0141 D5; elsewhere `param-<id>-draw-cant`, "Blockloom can't draw this yet." with the
 * field's other routes) and `param-<id>-ai` (**Make with AI**, ADR 0093; since 2026-11-22 on every image field:
 * a skin is a coat laid on the humanoid boxes, a painting takes the flow's size answer, a
 * particle is a cut-out 8 by 8 sprite; {@link aiShapeOf}).
 *
 * @packageDocumentation
 */

import type { StarterParameter } from '@msm/plugin-api';
import {
  HUMANOID_SKIN_BOXES,
  MOB_PRESET_NAMES,
  type MobSkinLayout,
  presetSkinLayout,
} from '@msm/plugin-library';
import { useId, useState } from 'react';
import { MakeWithAiButton } from '../ai-pictures/MakeWithAiButton';
import { defaultPrompt, styleForName, wordsOf } from '../ai-pictures/prompt';
import {
  type AiPictureShape,
  boxesShape,
  paintingShape,
  particleShape,
} from '../ai-pictures/shapes';
import { DrawButton, usePictureRoutes } from '../art/DrawButton';
import type { DrawField } from '../art/drawable';
import { Button } from '../ui/Button';
import { checkPngBytes, imageSummary, pngDataUrl } from '../wizard/wizard-model';

/** One file the host's picker returns. */
export interface PickedImage {
  name: string;
  data: Uint8Array;
}

/** Opens the host's file picker for a PNG; an empty list when the user cancels. */
export type PickImage = (title: string) => Promise<readonly PickedImage[]>;

/** Props of {@link CreatorImageField}. */
export interface CreatorImageFieldProps {
  parameter: StarterParameter & { type: 'image' };
  /** The `data:` URL, or `''` for no image. */
  value: string;
  error: string | null;
  pickImage: PickImage;
  onChange(value: string): void;
  /** The thing's name so far (the flow's name field), for the AI description (ADR 0093). */
  nameHint?: string;
  /** The thing's colour as `#rrggbb` (the flow's colour), for the Draw dialog (ADR 0092 D9). */
  colourHint?: string;
  /** The flow's size answer in blocks (a painting's "2x1"), for Make with AI's painting. */
  blocksHint?: { wide: number; tall: number };
  /** The model a skin is painted on (B955): the flow's chosen body, else the humanoid. */
  skinHint?: MobSkinLayout;
}

/** The humanoid skin layout: the player-skin boxes of the Custom mob starter on 64 by 64. */
export const HUMANOID_SKIN_LAYOUT: MobSkinLayout = Object.freeze({
  width: 64,
  height: 64,
  boxes: HUMANOID_SKIN_BOXES,
});

/**
 * The model a flow's skin is painted on (B955): the body its `preset` answer names (a mob flow's
 * Model question: its boxes at its texture size), else `undefined` (the humanoid).
 */
export function skinHintOf(
  parameters: readonly StarterParameter[],
  raw: Readonly<Record<string, unknown>>,
): MobSkinLayout | undefined {
  const preset = parameters.find((parameter) => parameter.id === 'preset');
  if (preset === undefined || preset.type !== 'choice') return undefined;
  const value = raw.preset ?? preset.default;
  const name = MOB_PRESET_NAMES.find((entry) => entry === value);
  return name === undefined ? undefined : presetSkinLayout(name);
}

/**
 * The flow's answer of a size in blocks, such as the Painting flow's "2x1" (a choice whose
 * value is `<wide>x<tall>`, 1 to 4 each), or `undefined`.
 */
export function blocksHintOf(
  parameters: readonly StarterParameter[],
  raw: Readonly<Record<string, unknown>>,
): { wide: number; tall: number } | undefined {
  for (const parameter of parameters) {
    if (parameter.type !== 'choice') continue;
    const value = raw[parameter.id] ?? parameter.default;
    const match = typeof value === 'string' ? /^([1-4])x([1-4])$/.exec(value) : null;
    if (match !== null) return { wide: Number(match[1]), tall: Number(match[2]) };
  }
  return undefined;
}

/** Whether an image parameter is a mob's skin (the player skin layout), by its words. */
export function isSkinPicture(parameter: StarterParameter & { type: 'image' }): boolean {
  const words = `${parameter.id} ${parameter.label}`;
  return /skin/i.test(words) || /^variant_\d+_picture$/.test(parameter.id);
}

/**
 * What Make with AI makes for an image parameter (ADR 0093 D6 as amended): a coat on the
 * humanoid boxes for a skin, a painting of the flow's size, an 8 by 8 particle sprite, or
 * `undefined` for a square block or item texture.
 */
export function aiShapeOf(
  parameter: StarterParameter & { type: 'image' },
  blocks?: { wide: number; tall: number },
): AiPictureShape | undefined {
  if (isSkinPicture(parameter))
    return boxesShape(HUMANOID_SKIN_BOXES, 64, 64, 'laid on a humanoid');
  if (blocks !== undefined && /\b(image|picture)\b/i.test(`${parameter.id} ${parameter.label}`)) {
    return paintingShape(blocks.wide, blocks.tall);
  }
  if (
    parameter.maxSize !== undefined &&
    parameter.maxSize <= 64 &&
    /particle|spark/i.test(parameter.description ?? '')
  ) {
    return particleShape(8);
  }
  return undefined;
}

/**
 * The flow's colour answer for an image field (ADR 0092 D9), as `#rrggbb`: a colour parameter of
 * the field's own group, else the flow's first colour parameter; `undefined` when the flow asks
 * for no colour or the answer is not a colour yet.
 */
export function colourHintOf(
  parameters: readonly StarterParameter[],
  raw: Readonly<Record<string, unknown>>,
  image: StarterParameter & { type: 'image' },
): string | undefined {
  const colours = parameters.filter((parameter) => parameter.type === 'colour');
  const own = colours.find((parameter) => parameter.group === image.group);
  const chosen = own ?? colours[0];
  if (chosen === undefined) return undefined;
  const value = raw[chosen.id];
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : undefined;
}

/**
 * Whether "Make with AI" suits an image parameter: every one since 2026-11-22 (a skin is a
 * coat laid on the humanoid boxes, {@link aiShapeOf}).
 */
export function takesAiPicture(_parameter: StarterParameter & { type: 'image' }): boolean {
  return true;
}

/** Whether an image parameter is a block's texture (else an item's picture), by its words. */
function isBlockPicture(parameter: StarterParameter & { type: 'image' }): boolean {
  const words = `${parameter.id} ${parameter.label}`.toLowerCase();
  return /block|planks|log|stone|bark|leaves|side|top|bottom|front|paint|crate|machine|texture/.test(
    words,
  );
}

/** The AI style of an image parameter: a block texture or an item icon. */
function aiStyleOf(parameter: StarterParameter & { type: 'image' }, name: string) {
  return styleForName(name, isBlockPicture(parameter) ? 'block' : 'item');
}

/**
 * What the Draw dialog draws for an image parameter (ADR 0092 D10 (b)): a 16 by 16 block or item
 * picture (smaller when the field allows less), guessed from the parameter's words and the
 * thing's name. A skin (B955) is a coat Blockloom paints on the flow's model (`skin`, the
 * humanoid unless the flow names another body).
 */
export function drawFieldOf(
  parameter: StarterParameter & { type: 'image' },
  name: string,
  colour?: string,
  skin: MobSkinLayout = HUMANOID_SKIN_LAYOUT,
): DrawField {
  const rgb = colour === undefined ? null : hexColour(colour);
  const base = rgb === null ? {} : { colour: rgb };
  if (isSkinPicture(parameter)) {
    return {
      kinds: ['entity'],
      width: skin.width,
      height: skin.height,
      name: `${name} skin`,
      skin,
      ...base,
    };
  }
  const size = parameter.maxSize !== undefined && parameter.maxSize < 16 ? parameter.maxSize : 16;
  return {
    kinds: isBlockPicture(parameter) ? ['block', 'item'] : ['item', 'block'],
    width: size,
    height: size,
    name: `${name} ${parameter.label} ${parameter.id}`,
    ...base,
  };
}

function hexColour(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (match === null) return null;
  const value = Number.parseInt(match[1] as string, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** A picked PNG for an image parameter, through the host's file picker. */
export function CreatorImageField({
  parameter,
  value,
  error,
  pickImage,
  onChange,
  nameHint,
  colourHint,
  blocksHint,
  skinHint,
}: CreatorImageFieldProps) {
  const labelId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const chooseId = useId();
  const [pickError, setPickError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const routes = usePictureRoutes({ choose: true, ai: takesAiPicture(parameter) });
  const shownError = pickError ?? error;
  const testId = `param-${parameter.id}`;
  const aiName = nameHint === undefined || wordsOf(nameHint) === '' ? parameter.label : nameHint;
  const aiShape = aiShapeOf(parameter, blocksHint);
  const aiStyle = aiShape?.style ?? aiStyleOf(parameter, aiName);
  const aiSize = parameter.maxSize !== undefined && parameter.maxSize < 16 ? parameter.maxSize : 16;
  const aiColour = colourHint === undefined ? null : hexColour(colourHint);
  const aiColourProps = aiColour === null ? {} : { colour: aiColour };
  const takeAi = (bytes: Uint8Array) => {
    const problem = checkPngBytes(parameter, bytes);
    if (problem !== null) throw new Error(problem);
    setPickError(null);
    onChange(pngDataUrl(bytes));
  };
  const describedBy =
    [
      parameter.description === undefined ? null : descriptionId,
      shownError === null ? null : errorId,
    ]
      .filter((entry) => entry !== null)
      .join(' ') || undefined;

  const choose = async (): Promise<void> => {
    setPicking(true);
    try {
      const files = await pickImage(`Choose ${parameter.label.toLowerCase()}`);
      const file = files[0];
      if (file === undefined) return;
      const problem = checkPngBytes(parameter, file.data);
      if (problem !== null) {
        setPickError(`${file.name}: ${problem}`);
        return;
      }
      setPickError(null);
      onChange(pngDataUrl(file.data));
    } catch (cause) {
      setPickError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPicking(false);
    }
  };

  return (
    <div className="flex flex-col gap-0.5" data-testid={`${testId}-field`}>
      <span id={labelId}>{parameter.label}</span>
      <span className="flex flex-wrap items-center gap-2">
        {value === '' ? (
          <span
            className="flex h-12 w-12 items-center justify-center rounded border border-border text-center text-[10px] text-muted"
            data-testid={`${testId}-empty`}
          >
            No image
          </span>
        ) : (
          <img
            src={value}
            alt={`${parameter.label} preview`}
            className="h-12 w-12 rounded border border-border object-contain [image-rendering:pixelated]"
            data-testid={`${testId}-thumbnail`}
          />
        )}
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap gap-1">
            <Button
              data-testid={testId}
              aria-labelledby={`${labelId} ${chooseId}`}
              aria-describedby={describedBy}
              aria-invalid={shownError !== null}
              disabled={picking}
              onClick={() => void choose()}
            >
              <span id={chooseId}>{value === '' ? 'Choose picture…' : 'Replace…'}</span>
            </Button>
            <DrawButton
              testId={`${testId}-draw`}
              target={parameter.label}
              field={drawFieldOf(parameter, aiName, colourHint, skinHint)}
              routes={routes}
              current={value === '' ? undefined : value}
              onPick={(picture) => {
                const bytes = picture.pngs[0];
                if (bytes === undefined) return;
                const problem = checkPngBytes(parameter, bytes);
                if (problem !== null) throw new Error(problem);
                setPickError(null);
                onChange(pngDataUrl(bytes));
              }}
              ai={{
                defaultPrompt: defaultPrompt(aiName, aiStyle),
                defaultStyle: aiStyle,
                size: aiSize,
                ...(parameter.maxSize === undefined ? {} : { maxSize: parameter.maxSize }),
                ...(aiShape === undefined ? {} : { shape: aiShape }),
                ...aiColourProps,
                onPick: takeAi,
              }}
            />
            {takesAiPicture(parameter) && (
              <MakeWithAiButton
                testId={`${testId}-ai`}
                target={parameter.label}
                defaultPrompt={defaultPrompt(aiName, aiStyle)}
                defaultStyle={aiStyle}
                size={aiSize}
                {...(parameter.maxSize === undefined ? {} : { maxSize: parameter.maxSize })}
                {...(aiShape === undefined ? {} : { shape: aiShape })}
                {...aiColourProps}
                onPick={takeAi}
              />
            )}
            {value !== '' && (
              <Button
                data-testid={`${testId}-clear`}
                onClick={() => {
                  setPickError(null);
                  onChange('');
                }}
              >
                Remove image
              </Button>
            )}
          </span>
          <span className="text-xs text-muted" data-testid={`${testId}-summary`}>
            {imageSummary(value === '' ? null : value)}
          </span>
        </span>
      </span>
      {parameter.description !== undefined && (
        <p id={descriptionId} className="text-xs text-muted">
          {parameter.description}
        </p>
      )}
      {shownError !== null && (
        <p id={errorId} className="text-xs text-error" role="alert" data-testid={`${testId}-error`}>
          {shownError}
        </p>
      )}
    </div>
  );
}
