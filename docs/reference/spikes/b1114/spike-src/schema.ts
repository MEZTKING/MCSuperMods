/**
 * B1114 spike (throwaway): the building plan of ADR 0145 D6 as a zod schema, the shape the
 * proposal tool `propose_building_plan` would take. Not product code; B1120 writes the real one.
 *
 * Coordinates: x runs left to right as seen from the front, z from the back to the front (the
 * front faces +z), y up. One block is one metre.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(
  fileURLToPath(new URL('../../../../../packages/ai/package.json', import.meta.url)),
);
// zod comes from @msm/ai's own dependency, so the spike adds none.
export const { z } = require('zod') as typeof import('zod');

const colour = z
  .string()
  .regex(/^#[0-9a-f]{6}$/)
  .describe('A colour as #rrggbb, lower case; the generator picks the nearest block by colour.');
const blockId = z
  .string()
  .regex(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/)
  .max(100)
  .describe('A block id, used as it is instead of a colour.');
const size = (min: number, max: number) => z.number().int().min(min).max(max);

const material = z
  .object({ colour: colour.optional(), block: blockId.optional() })
  .refine((m) => (m.colour === undefined) !== (m.block === undefined), {
    message: 'Give a colour or a block, not both.',
  })
  .describe('What a surface is made of: a colour or a block.');

const side = z.enum(['front', 'back', 'left', 'right']);

const footprint = z
  .discriminatedUnion('shape', [
    z.object({ shape: z.literal('rectangle'), width: size(1, 128), depth: size(1, 128) }),
    z.object({
      shape: z.literal('l'),
      width: size(3, 128),
      depth: size(3, 128),
      cutWidth: size(1, 126).describe('Width of the corner left empty.'),
      cutDepth: size(1, 126).describe('Depth of the corner left empty.'),
      cutCorner: z.enum(['front_left', 'front_right', 'back_left', 'back_right']),
    }),
    z.object({
      shape: z.literal('t'),
      width: size(3, 128),
      depth: size(3, 128),
      barDepth: size(1, 126).describe('Depth of the full-width bar at the back.'),
      stemWidth: size(1, 126).describe('Width of the stem running to the front, centred.'),
    }),
    z.object({
      shape: z.literal('u'),
      width: size(3, 128),
      depth: size(3, 128),
      courtWidth: size(1, 126).describe('Width of the open court cut from the front, centred.'),
      courtDepth: size(1, 126),
    }),
    z.object({ shape: z.literal('circle'), diameter: size(3, 128) }),
    z.object({
      shape: z.literal('polygon'),
      corners: z
        .array(z.tuple([size(0, 128), size(0, 128)]))
        .min(3)
        .max(12)
        .describe('Corners as [x, z] in blocks, in order around the outline.'),
    }),
  ])
  .describe('The outline seen from above, in blocks.');

const roof = z
  .object({
    shape: z.enum([
      'flat',
      'gable',
      'hip',
      'shed',
      'gambrel',
      'mansard',
      'pyramid',
      'cone',
      'dome',
    ]),
    pitch: size(10, 75)
      .optional()
      .describe('Slope in degrees (default 40); flat and dome ignore it.'),
    overhang: size(0, 3).optional().describe('Blocks the roof reaches past the walls (default 1).'),
    ridge: z
      .enum(['across', 'front_to_back'])
      .optional()
      .describe(
        'Gable, gambrel and shed: the ridge runs across the front (default) or from front to back.',
      ),
    parapet: size(0, 3).optional().describe('Flat roof: height of the low wall round its edge.'),
    material: material,
  })
  .describe('The roof on top of this mass.');

const windows = z.object({
  sides: z.array(side).min(1).max(4).optional().describe('Default: every side.'),
  floors: z
    .union([z.enum(['all', 'ground', 'upper']), z.array(size(1, 60)).max(60)])
    .optional()
    .describe('Which floors (1 is the ground floor); default all.'),
  count: size(0, 40).describe('Windows on each chosen side of each chosen floor.'),
  width: size(1, 8).optional().describe('Default 1.'),
  height: size(1, 8).optional().describe('Default 2.'),
  sill: size(0, 4).optional().describe('Blocks above the floor; default 1.'),
});

const door = z.object({
  side: side,
  place: z.enum(['centre', 'left', 'right']).optional().describe('Default centre.'),
  width: size(1, 2).optional(),
  height: size(2, 3).optional(),
});

const extras = z.object({
  chimneys: z
    .array(
      z.object({
        x: size(0, 127),
        z: size(0, 127),
        above: size(1, 8).describe('Blocks it stands above the roof.'),
        material: material.optional(),
      }),
    )
    .max(4)
    .optional(),
  porch: z
    .object({
      side: side,
      width: size(2, 32),
      depth: size(1, 8),
      steps: size(0, 4).describe('Steps up to the porch; the ground floor stands that high.'),
      roofed: z.boolean().optional(),
    })
    .optional(),
  battlements: z.boolean().optional().describe('Crenellations round a flat roof or its parapet.'),
});

export const mass = z.object({
  name: z.string().max(40).optional().describe('A plain name, such as "nave" or "tower".'),
  at: z
    .object({ x: size(-128, 128), y: size(0, 256), z: size(-128, 128) })
    .optional()
    .describe('Where the outline starts, in blocks from the plan origin; y stands it on another mass.'),
  footprint: footprint,
  floors: size(1, 60),
  floorHeight: size(2, 12).optional().describe('Blocks a floor, floor included; default 4.'),
  walls: material,
  band: material.optional().describe('A row of another material at every floor line.'),
  cornerPosts: material.optional(),
  roof: roof,
  windows: z.array(windows).max(6).optional(),
  doors: z.array(door).max(4).optional(),
  extras: extras.optional(),
});

export const buildingPlan = z.object({
  version: z.literal(1),
  name: z.string().min(1).max(60).describe('What the building is, in plain words.'),
  masses: z.array(mass).min(1).max(8).describe('Up to eight parts, each a box of floors and a roof.'),
});

export const proposeBuildingPlanInput = z.object({
  plan: buildingPlan,
  note: z
    .string()
    .max(600)
    .describe('What you read from the photos and what you were unsure of, in plain words.'),
});

export type BuildingPlan = import('zod').infer<typeof buildingPlan>;
export type Mass = import('zod').infer<typeof mass>;
export type Material = import('zod').infer<typeof material>;

/** The proposed growth (not in D6): sails on a windmill, measured separately in the spike. */
export const sailsExtra = z.object({
  sails: z.object({ length: size(4, 16), face: side }).optional(),
});
