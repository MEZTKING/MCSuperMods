/**
 * Beds and signs on a version whose game draws its own beds and signs with block entity
 * renderers rather than block models (an older version, ADR 0158 D2; B1382): the target's
 * `blocks.modelTemplates` then lacks the templates the bed and sign types parent their models on
 * (`template_bed_head`, `template_sign_rot_0`, ...), so each generated model is written in a form
 * that game draws:
 *
 * - **A sign or hanging sign** (and its wall companion) gets vanilla's form for its own signs there:
 *   a model of the board's picture as `particle` alone, with no parent and no faces. The board is
 *   drawn by the game's sign renderer for the sign's own wood type, which MSM's runtime registers
 *   under the sign's id there; its picture is `<ns>:entity/signs/<path>` (`hanging/<path>` for a
 *   hanging sign), which the Fabric content jar exporter adds to the game's sign atlas from the
 *   board picture (its `sign-boards.ts`).
 * - **A bed**: no block entity of the game's draws a project bed there, so each half is a model of
 *   its own: a mattress six pixels deep on three-pixel legs at its two outer corners, with the
 *   bed's picture on the faces the 26.x templates leave to it (head `up`, `north`, `east`, `west`;
 *   foot `up`, `south`, `east`, `west`) and on the underside and legs as `particle`.
 *
 * On a target with the templates nothing changes. Pure.
 *
 * @packageDocumentation
 */
import type { JsonObject, Target } from '@msm/plugin-api';
import type { ModelSpec } from './models';

/** The block types drawn by the game's block entity renderers where their templates are missing. */
export type EntityDrawnType = 'bed' | 'sign' | 'hanging_sign';

/** Whether `type` is one of the {@link EntityDrawnType}s. */
export function isEntityDrawnType(type: string): type is EntityDrawnType {
  return type === 'bed' || type === 'sign' || type === 'hanging_sign';
}

/**
 * Whether the target's game draws `spec` with a block entity renderer: the type is a bed or a sign
 * and the target does not list the template the spec parents on.
 */
export function drawnByBlockEntity(
  type: string,
  spec: Pick<ModelSpec, 'parent'>,
  target: Pick<Target, 'blocks'>,
): boolean {
  const templates = target.blocks?.modelTemplates;
  return isEntityDrawnType(type) && templates !== undefined && !templates.includes(spec.parent);
}

type Face = 'up' | 'down' | 'north' | 'south' | 'east' | 'west';

/** One cuboid whose listed faces show a texture variable. */
function cuboid(
  from: readonly number[],
  to: readonly number[],
  faces: Readonly<Partial<Record<Face, string>>>,
): JsonObject {
  return {
    from: [...from],
    to: [...to],
    faces: Object.fromEntries(
      Object.entries(faces).map(([face, texture]) => [face, { texture: `#${texture}` }]),
    ),
  };
}

/** Every face of a leg shows the bed's `particle` picture. */
const LEG_FACES: Readonly<Record<Face, string>> = {
  up: 'particle',
  down: 'particle',
  north: 'particle',
  south: 'particle',
  east: 'particle',
  west: 'particle',
};

/**
 * The elements of a bed half facing north (the block state turns it): the mattress from y 3 to 9
 * and the two legs at the half's outer end, the head's at the north, the foot's at the south.
 */
export function bedElements(part: 'head' | 'foot'): JsonObject[] {
  const end: Face = part === 'head' ? 'north' : 'south';
  const z = part === 'head' ? [0, 3] : [13, 16];
  return [
    cuboid([0, 3, 0], [16, 9, 16], {
      up: 'up',
      down: 'particle',
      [end]: end,
      east: 'east',
      west: 'west',
    }),
    cuboid([0, 0, z[0] as number], [3, 3, z[1] as number], LEG_FACES),
    cuboid([13, 0, z[0] as number], [16, 3, z[1] as number], LEG_FACES),
  ];
}

/**
 * The contents of a generated model the target's game draws with a block entity renderer (see
 * the module comment): a sign's `particle` alone, a bed half's own elements.
 */
export function entityDrawnModel(type: EntityDrawnType, spec: ModelSpec): JsonObject {
  if (type === 'bed') {
    const part = spec.slot === 'foot' ? 'foot' : 'head';
    return { textures: { ...spec.textures }, elements: bedElements(part) };
  }
  const particle = spec.textures.particle ?? spec.textures.all;
  return { textures: particle === undefined ? {} : { particle } };
}
