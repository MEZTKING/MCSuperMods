/**
 * The Mob Studio's skin buttons, beside the texture picker. **Draw it for me** (B955) opens the
 * Draw dialog on the mob's skin: Blockloom paints a coat (`generateSkin`) on the boxes of the
 * mob's model at its texture size (the core's `humanoid` or `quadruped` layout where the model is
 * one of them), with a face on the head and the saddle in leather, eight variants a page, I like
 * this, More like these, Match my picture and My style. The writes go through the Studio host's
 * `applyChanges`, so without a host nothing is shown.
 *
 * **Make it with AI** (ADR 0093 D6 as amended on 2026-11-22): the chosen
 * image service (Retro Diffusion by default) draws a tileable coat from a description
 * (`rd_plus__mc_texture`, a 16 by 16 tile), which is cleaned up and laid on the same boxes at the
 * model's texture size (`boxesOfGeoModel`), each side shaded, and written over the project
 * texture the mob names, or as `textures/entity/<path>.png` named by the mob, in one undo step
 * (ADR 0045). It is greyed out, with the reason beside it, when the mob has no model, the model
 * is not in the project, it maps its faces one by one (per-face UV) or it has no boxes, and reads
 * "Set up AI pictures in Settings" without a key.
 *
 * **Start from a Minecraft texture** (ADR 0129 D4) puts a mob picture of the user's own Minecraft
 * in the same place, in one undo step, to paint over (its layout fits Minecraft's own models).
 *
 * Test ids: `entity-draw-skin` (greyed out with the reason when the model cannot take a skin),
 * `entity-minecraft-skin`, `entity-draw-skin-note` (the reason), `entity-ai-skin` (and
 * `entity-ai-skin-setup` without a key).
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { boxesOfGeoModel, type SkinBox } from '@msm/plugin-library';
import type { ChangeAsset, ChangeItem } from '../../changeset/changeset';
import { MakeWithAiButton } from '../../components/ai-pictures/MakeWithAiButton';
import { defaultPrompt } from '../../components/ai-pictures/prompt';
import { boxesShape } from '../../components/ai-pictures/shapes';
import { textureAsset, textureChange } from '../../components/ai-pictures/texture-write';
import { DrawButton, usePictureRoutes } from '../../components/art/DrawButton';
import type { DrawField } from '../../components/art/drawable';
import { metaChange } from '../../components/mc-textures/picture-change';
import { StartFromMinecraftButton } from '../../components/mc-textures/StartFromMinecraftButton';
import { findElement } from '../blocks-items/blocks-items-model';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { GEO_MODEL_KIND } from './entities-model';

/** The reasons the skin buttons are greyed out. */
export const NO_MODEL = 'Choose a model first.';
export const MODEL_NOT_IN_PROJECT = 'The model is not part of this project.';
/** Plan limit A4's words. */
export const PER_FACE_MODEL = "This model's faces are mapped one by one";
export const NO_BOXES = 'This model has no boxes to lay a skin on.';

type JsonObject = { [key: string]: Json };

function asObject(value: Json | undefined): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

/** A positive whole number, or `fallback`. */
function size(value: Json | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 1024
    ? value
    : fallback;
}

/**
 * The texture size a geometry declares (`texture_width` and `texture_height` of the first
 * `minecraft:geometry` entry's description, or the old form's `texturewidth` and
 * `textureheight`), 64 by 64 when it says nothing.
 */
export function geometryTextureSize(geometry: Json): { width: number; height: number } {
  const data = asObject(geometry);
  const list = data['minecraft:geometry'];
  if (Array.isArray(list)) {
    const description = asObject(asObject(list[0]).description);
    return {
      width: size(description.texture_width, 64),
      height: size(description.texture_height, 64),
    };
  }
  const old = Object.keys(data)
    .filter((key) => key.startsWith('geometry.'))
    .sort()[0];
  const entry = old === undefined ? {} : asObject(data[old]);
  return { width: size(entry.texturewidth, 64), height: size(entry.textureheight, 64) };
}

/** Where a mob's skin is laid: its model's boxes and texture size, or why it cannot be. */
export type SkinPlan =
  | {
      readonly ok: true;
      readonly width: number;
      readonly height: number;
      readonly boxes: readonly SkinBox[];
    }
  | { readonly ok: false; readonly reason: string };

/** The skin of a mob: its model's boxes at the model's texture size. */
export function skinPlan(project: Project, mob: Element): SkinPlan {
  const model = asObject(asObject(asObject(mob.data).components)['msm:animated_model']);
  const modelId = typeof model.model === 'string' ? model.model.trim() : '';
  if (modelId === '') return { ok: false, reason: NO_MODEL };
  const geo = findElement(project, modelId, GEO_MODEL_KIND);
  if (geo === undefined) return { ok: false, reason: MODEL_NOT_IN_PROJECT };
  const geometry = asObject(geo.data);
  const boxes = boxesOfGeoModel(geometry as Parameters<typeof boxesOfGeoModel>[0]);
  if (boxes === null) return { ok: false, reason: PER_FACE_MODEL };
  if (boxes.length === 0) return { ok: false, reason: NO_BOXES };
  const { width, height } = geometryTextureSize(geometry);
  return { ok: true, boxes, width, height };
}

/**
 * The texture a mob's skin goes to: the project texture it names (`ns:entity/x`), or, when it
 * names none (or a vanilla one), `textures/entity/<path>.png` in the mob's namespace, which the
 * pick then names as `ns:entity/<path>`.
 */
export function skinTexture(mob: Element): {
  asset: { namespace: string; path: string };
  textureId: string;
  named: boolean;
} {
  const model = asObject(asObject(asObject(mob.data).components)['msm:animated_model']);
  const value = typeof model.texture === 'string' ? model.texture.trim() : '';
  const current = value === '' ? null : textureAsset(value);
  if (current !== null) return { asset: current, textureId: value, named: true };
  const colon = mob.id.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : mob.id.slice(0, colon);
  const path = colon < 0 ? mob.id : mob.id.slice(colon + 1);
  return {
    asset: { namespace, path: `textures/entity/${path}.png` },
    textureId: `${namespace}:entity/${path}`,
    named: false,
  };
}

/**
 * The change of a picked skin, as the items and writes of one `applyChanges` step: the bytes
 * over the texture the mob names (an undoable write when the project records it), or a new
 * texture and the mob's `texture` naming it.
 */
export function skinChange(
  project: Project,
  mob: Element,
  bytes: Uint8Array,
): { items: ChangeItem[]; writes: ChangeAsset[]; label: string } {
  const { asset, textureId, named } = skinTexture(mob);
  const change = textureChange(project, asset.namespace, asset.path, bytes);
  const items = [...change.items];
  if (!named) {
    const data = asObject(mob.data);
    const components = asObject(data.components);
    const after: Json = {
      ...data,
      components: {
        ...components,
        'msm:animated_model': {
          ...asObject(components['msm:animated_model']),
          texture: textureId,
        },
      },
    };
    items.push({
      itemId: 'skin:texture',
      op: 'update',
      elementId: mob.id,
      kind: mob.kind,
      before: mob.data,
      after,
      accepted: true,
      problems: [],
    });
  }
  return { items, writes: change.writes, label: `Skin ${asset.path}` };
}

/**
 * What the Draw dialog draws for a mob's skin (B955): the coat on its model's boxes at the
 * model's texture size; a model that cannot take a skin gives an empty layout of 64 by 64 (the
 * button is greyed out with the reason).
 */
export function skinDrawField(plan: SkinPlan, name: string): DrawField {
  const width = plan.ok ? plan.width : 64;
  const height = plan.ok ? plan.height : 64;
  return {
    kinds: ['entity'],
    width,
    height,
    name,
    skin: { width, height, boxes: plan.ok ? plan.boxes : [] },
  };
}

/** The AI shape of a mob's skin: a coat laid on its model's boxes at the model's size. */
export function skinAiShape(plan: SkinPlan) {
  return plan.ok ? boxesShape(plan.boxes, plan.width, plan.height) : undefined;
}

/** Props of {@link SkinSection}. */
export interface SkinSectionProps {
  project: Project;
  /** The mob (`msm:entity`). */
  element: Element;
}

/** The Mob Studio's skin buttons, the sentence in place of Draw, and the reason when greyed out. */
export function SkinSection(props: SkinSectionProps) {
  const host = useBlocksItemsStudioHost();
  const routes = usePictureRoutes({ ai: true, minecraft: true });
  if (host?.applyChanges === undefined) return null;
  const apply = host.applyChanges;
  const plan = skinPlan(props.project, props.element);
  const { asset } = skinTexture(props.element);
  const shape = skinAiShape(plan);
  const prompt = defaultPrompt(props.element.id, 'skin');
  const writeAi = async (bytes: Uint8Array): Promise<void> => {
    const change = skinChange(props.project, props.element, bytes);
    await apply(change.items, `Make with AI ${asset.path}`, change.writes);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <MakeWithAiButton
        testId="entity-ai-skin"
        target={`${asset.namespace}:${asset.path}`}
        defaultPrompt={prompt}
        defaultStyle="skin"
        size={16}
        {...(shape === undefined ? {} : { shape })}
        disabled={!plan.ok}
        title={
          plan.ok ? 'Make a coat with your image service and lay it on the model' : plan.reason
        }
        onPick={writeAi}
      />
      <StartFromMinecraftButton
        testId="entity-minecraft-skin"
        target="the skin"
        folder="entity"
        onPick={async (pick) => {
          const change = skinChange(props.project, props.element, pick.bytes);
          const meta = metaChange(
            props.project,
            asset.namespace,
            asset.path,
            pick.bytes,
            pick.mcmeta,
          );
          await apply(
            [...change.items, ...meta.items],
            `Start the skin from ${pick.texture.name}`,
            [...change.writes, ...meta.writes],
          );
        }}
      />
      <DrawButton
        testId="entity-draw-skin"
        field={skinDrawField(plan, asset.path)}
        target={`the skin of ${props.element.id}`}
        routes={routes}
        disabled={!plan.ok}
        title={plan.ok ? 'Let Blockloom paint a coat on the model' : plan.reason}
        onPick={async (picture) => {
          const bytes = picture.pngs[0];
          if (bytes === undefined) return;
          const change = skinChange(props.project, props.element, bytes);
          await apply(change.items, `Draw ${asset.path}`, change.writes);
        }}
      />
      {!plan.ok && (
        <span className="text-muted" data-testid="entity-draw-skin-note">
          {plan.reason}
        </span>
      )}
    </div>
  );
}
