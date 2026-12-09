/**
 * The reference plans: the twelve buildings of the B1114 spike (ADR 0145 CQ16, A14), each a plain
 * description and a plan written by hand from it, with the windmill given the sails of A13 and the
 * church the spire of A13. No photo was looked at for any of them.
 */
import type { BuildingPlan } from '../../src/plan';

/** One reference building. */
export interface ReferencePlan {
  id: string;
  /** What the plan was written from. */
  description: string;
  plan: BuildingPlan;
}

export const REFERENCE_PLANS: readonly ReferencePlan[] = [
  {
    id: '01-gabled-cottage',
    description:
      'A small cottage with whitewashed walls under a steep dark slate roof, about 9 m wide and 6 m deep; a door in the middle of the front with a window either side, a window in each gable end, a brick chimney at the left end.',
    plan: {
      version: 1,
      name: 'Gabled cottage',
      masses: [
        {
          footprint: { shape: 'rectangle', width: 9, depth: 6 },
          floors: 1,
          floorHeight: 4,
          walls: { colour: '#e8e4da' },
          roof: { shape: 'gable', pitch: 50, overhang: 1, material: { colour: '#3a3d42' } },
          windows: [
            { sides: ['front', 'back'], count: 2 },
            { sides: ['left', 'right'], count: 1 },
          ],
          doors: [{ side: 'front' }],
          extras: { chimneys: [{ x: 0, z: 3, above: 2 }] },
        },
      ],
    },
  },
  {
    id: '02-l-farmhouse',
    description:
      'An L-shaped two-storey farmhouse of pale sandstone with a red-brown tiled roof; the long wing 14 m across, the other wing reaching 12 m back to front; three windows a floor on each side, a door with a raised porch of one step on the front.',
    plan: {
      version: 1,
      name: 'L-shaped farmhouse',
      masses: [
        {
          footprint: {
            shape: 'l',
            width: 14,
            depth: 12,
            cutWidth: 7,
            cutDepth: 6,
            cutCorner: 'front_right',
          },
          floors: 2,
          walls: { colour: '#d6c9a6' },
          roof: { shape: 'gable', pitch: 38, overhang: 1, material: { colour: '#8c4a32' } },
          windows: [{ count: 3 }],
          doors: [{ side: 'front', place: 'left' }],
          extras: {
            porch: { side: 'front', width: 4, depth: 2, steps: 1 },
            chimneys: [{ x: 10, z: 2, above: 2 }],
          },
        },
      ],
    },
  },
  {
    id: '03-terrace',
    description:
      'A terrace of four narrow three-storey town houses in a row, each 6 m wide and 9 m deep, alternating red brick and cream render with stone bands between floors, one slate roof line with chimneys on the party walls, a door and a window on the ground floor, two windows on each floor above.',
    plan: {
      version: 1,
      name: 'Terrace of houses',
      masses: [
        {
          name: 'house 1',
          at: { x: 0, y: 0, z: 0 },
          footprint: { shape: 'rectangle', width: 6, depth: 9 },
          floors: 3,
          walls: { colour: '#9a5a46' },
          band: { colour: '#c0c0c1' },
          roof: { shape: 'gable', pitch: 35, overhang: 0, material: { colour: '#3a3d42' } },
          windows: [
            { sides: ['front'], floors: 'ground', count: 1 },
            { sides: ['front', 'back'], floors: 'upper', count: 2 },
          ],
          doors: [{ side: 'front', place: 'left' }],
          extras: { chimneys: [{ x: 0, z: 4, above: 2 }] },
        },
        {
          name: 'house 2',
          at: { x: 6, y: 0, z: 0 },
          footprint: { shape: 'rectangle', width: 6, depth: 9 },
          floors: 3,
          walls: { colour: '#e0d6c0' },
          band: { colour: '#c0c0c1' },
          roof: { shape: 'gable', pitch: 35, overhang: 0, material: { colour: '#3a3d42' } },
          windows: [
            { sides: ['front'], floors: 'ground', count: 1 },
            { sides: ['front', 'back'], floors: 'upper', count: 2 },
          ],
          doors: [{ side: 'front', place: 'left' }],
          extras: { chimneys: [{ x: 0, z: 4, above: 2 }] },
        },
        {
          name: 'house 3',
          at: { x: 12, y: 0, z: 0 },
          footprint: { shape: 'rectangle', width: 6, depth: 9 },
          floors: 3,
          walls: { colour: '#9a5a46' },
          band: { colour: '#c0c0c1' },
          roof: { shape: 'gable', pitch: 35, overhang: 0, material: { colour: '#3a3d42' } },
          windows: [
            { sides: ['front'], floors: 'ground', count: 1 },
            { sides: ['front', 'back'], floors: 'upper', count: 2 },
          ],
          doors: [{ side: 'front', place: 'left' }],
          extras: { chimneys: [{ x: 0, z: 4, above: 2 }] },
        },
        {
          name: 'house 4',
          at: { x: 18, y: 0, z: 0 },
          footprint: { shape: 'rectangle', width: 6, depth: 9 },
          floors: 3,
          walls: { colour: '#e0d6c0' },
          band: { colour: '#c0c0c1' },
          roof: { shape: 'gable', pitch: 35, overhang: 0, material: { colour: '#3a3d42' } },
          windows: [
            { sides: ['front'], floors: 'ground', count: 1 },
            { sides: ['front', 'back'], floors: 'upper', count: 2 },
          ],
          doors: [{ side: 'front', place: 'left' }],
          extras: { chimneys: [{ x: 0, z: 4, above: 2 }] },
        },
      ],
    },
  },
  {
    id: '04-round-tower',
    description:
      'A round grey stone tower about 9 m across and four storeys high, a tall pointed cone roof of dark slate, one small window on each side of every floor, a door at the bottom.',
    plan: {
      version: 1,
      name: 'Round tower',
      masses: [
        {
          footprint: { shape: 'circle', diameter: 9 },
          floors: 4,
          floorHeight: 5,
          walls: { colour: '#7a7a7a' },
          roof: { shape: 'cone', pitch: 65, overhang: 1, material: { colour: '#3b3b44' } },
          windows: [{ count: 1 }],
          doors: [{ side: 'front' }],
        },
      ],
    },
  },
  {
    id: '05-church',
    description:
      'A stone village church: a nave 9 m wide and 20 m long with a steep slate roof and four tall windows down each side, and a square tower 6 m across at the front, four stages high, with a spire; a wide arched door in the tower.',
    plan: {
      version: 1,
      name: 'Church',
      masses: [
        {
          name: 'nave',
          footprint: { shape: 'rectangle', width: 9, depth: 20 },
          floors: 1,
          floorHeight: 9,
          walls: { colour: '#8a8a85' },
          roof: {
            shape: 'gable',
            pitch: 50,
            ridge: 'front_to_back',
            material: { colour: '#3a3d42' },
          },
          windows: [{ sides: ['left', 'right'], count: 4, height: 5, sill: 2 }],
        },
        {
          name: 'tower',
          at: { x: 1, y: 0, z: 20 },
          footprint: { shape: 'rectangle', width: 7, depth: 6 },
          floors: 4,
          floorHeight: 5,
          walls: { colour: '#8a8a85' },
          roof: { shape: 'pyramid', pitch: 72, overhang: 0, material: { colour: '#3a3d42' } },
          windows: [{ floors: [3, 4], count: 1, height: 3 }],
          doors: [{ side: 'front', width: 2, height: 3 }],
        },
      ],
    },
  },
  {
    id: '05b-church-with-spire',
    description:
      'The same church with the spire of the plan on its tower instead of a steep pyramid.',
    plan: {
      version: 1,
      name: 'Church with a spire',
      masses: [
        {
          name: 'nave',
          footprint: { shape: 'rectangle', width: 9, depth: 20 },
          floors: 1,
          floorHeight: 9,
          walls: { colour: '#8a8a85' },
          roof: {
            shape: 'gable',
            pitch: 50,
            ridge: 'front_to_back',
            material: { colour: '#3a3d42' },
          },
          windows: [{ sides: ['left', 'right'], count: 4, height: 5, sill: 2 }],
        },
        {
          name: 'tower',
          at: { x: 1, y: 0, z: 20 },
          footprint: { shape: 'rectangle', width: 7, depth: 6 },
          floors: 4,
          floorHeight: 5,
          walls: { colour: '#8a8a85' },
          roof: { shape: 'spire', overhang: 0, material: { colour: '#3a3d42' } },
          windows: [{ floors: [3, 4], count: 1, height: 3 }],
          doors: [{ side: 'front', width: 2, height: 3 }],
        },
      ],
    },
  },
  {
    id: '06-modern-box',
    description:
      'A flat-roofed modern house, a white box 14 m wide and 10 m deep on two floors, long horizontal windows, a low parapet round the roof, a wide glazed door at the front left.',
    plan: {
      version: 1,
      name: 'Modern box',
      masses: [
        {
          footprint: { shape: 'rectangle', width: 14, depth: 10 },
          floors: 2,
          walls: { colour: '#ecebe6' },
          roof: { shape: 'flat', parapet: 1, material: { colour: '#7d7d7d' } },
          windows: [
            { sides: ['front', 'back'], count: 2, width: 4, height: 2 },
            { sides: ['left', 'right'], count: 1, width: 4 },
          ],
          doors: [{ side: 'front', place: 'left', width: 2 }],
        },
      ],
    },
  },
  {
    id: '07-gambrel-barn',
    description:
      'A red wooden barn 10 m wide and 16 m long with a grey gambrel roof whose ridge runs from front to back, big doors in the front gable, three small high windows along each side.',
    plan: {
      version: 1,
      name: 'Barn',
      masses: [
        {
          footprint: { shape: 'rectangle', width: 10, depth: 16 },
          floors: 1,
          floorHeight: 6,
          walls: { colour: '#8e2b22' },
          roof: {
            shape: 'gambrel',
            pitch: 40,
            ridge: 'front_to_back',
            material: { colour: '#5a5a5a' },
          },
          windows: [{ sides: ['left', 'right'], count: 3, height: 1, sill: 3 }],
          doors: [{ side: 'front', width: 2, height: 3 }],
        },
      ],
    },
  },
  {
    id: '08-lighthouse',
    description:
      'A white lighthouse with red bands, a round tower 7 m across and about 24 m tall, a gallery with a railing at the top, and a glass lantern room with a red domed cap; a few small windows up the tower and a door at the bottom.',
    plan: {
      version: 1,
      name: 'Lighthouse',
      masses: [
        {
          name: 'tower',
          footprint: { shape: 'circle', diameter: 7 },
          floors: 8,
          floorHeight: 3,
          walls: { colour: '#f0f0f0' },
          band: { colour: '#b22a22' },
          roof: { shape: 'flat', parapet: 1, material: { colour: '#7d7d7d' } },
          windows: [{ sides: ['front', 'back'], floors: [3, 5, 7], count: 1 }],
          doors: [{ side: 'front' }],
        },
        {
          name: 'lantern',
          at: { x: 1, y: 25, z: 1 },
          footprint: { shape: 'circle', diameter: 5 },
          floors: 1,
          walls: { block: 'minecraft:glass' },
          roof: { shape: 'dome', overhang: 0, material: { colour: '#b22a22' } },
        },
      ],
    },
  },
  {
    id: '09-castle-keep',
    description:
      'A square stone castle keep 14 m a side and four storeys high, darker stone at the corners, battlements round a flat roof, narrow windows on the upper floors, a wide door on the front.',
    plan: {
      version: 1,
      name: 'Castle keep',
      masses: [
        {
          footprint: { shape: 'rectangle', width: 14, depth: 14 },
          floors: 4,
          floorHeight: 5,
          walls: { colour: '#787878' },
          cornerPosts: { colour: '#464646' },
          roof: { shape: 'flat', parapet: 1, material: { colour: '#787878' } },
          windows: [{ floors: 'upper', count: 2, height: 2 }],
          doors: [{ side: 'front', width: 2, height: 3 }],
          extras: { battlements: true },
        },
      ],
    },
  },
  {
    id: '10-pagoda',
    description:
      'A three-storey pagoda with red walls, each storey smaller than the one below and each with a wide, low dark roof that reaches well past the walls; the top roof comes to a point.',
    plan: {
      version: 1,
      name: 'Pagoda',
      masses: [
        {
          name: 'ground storey',
          footprint: { shape: 'rectangle', width: 11, depth: 11 },
          floors: 1,
          floorHeight: 6,
          walls: { colour: '#9c2b22' },
          roof: { shape: 'hip', pitch: 30, overhang: 2, material: { colour: '#3c3c3c' } },
          windows: [{ count: 2 }],
          doors: [{ side: 'front', width: 2 }],
        },
        {
          name: 'middle storey',
          at: { x: 1, y: 9, z: 1 },
          footprint: { shape: 'rectangle', width: 9, depth: 9 },
          floors: 1,
          floorHeight: 5,
          walls: { colour: '#9c2b22' },
          roof: { shape: 'hip', pitch: 30, overhang: 2, material: { colour: '#3c3c3c' } },
          windows: [{ count: 1 }],
        },
        {
          name: 'top storey',
          at: { x: 2, y: 16, z: 2 },
          footprint: { shape: 'rectangle', width: 7, depth: 7 },
          floors: 1,
          floorHeight: 5,
          walls: { colour: '#9c2b22' },
          roof: { shape: 'pyramid', pitch: 40, overhang: 2, material: { colour: '#3c3c3c' } },
          windows: [{ count: 1 }],
        },
      ],
    },
  },
  {
    id: '11-office-block',
    description:
      'A tall office block 16 m by 12 m and fourteen storeys high, grey stone with dark bands at every floor, rows of wide windows all round, a flat roof with a plant room on top, a double door at the front.',
    plan: {
      version: 1,
      name: 'Office block',
      masses: [
        {
          footprint: { shape: 'rectangle', width: 16, depth: 12 },
          floors: 14,
          walls: { colour: '#9a9a9a' },
          band: { colour: '#3a3a3a' },
          roof: { shape: 'flat', parapet: 1, material: { colour: '#7d7d7d' } },
          windows: [{ count: 4, width: 2, height: 2 }],
          doors: [{ side: 'front', width: 2 }],
        },
        {
          name: 'plant room',
          at: { x: 5, y: 57, z: 4 },
          footprint: { shape: 'rectangle', width: 6, depth: 4 },
          floors: 1,
          walls: { colour: '#7d7d7d' },
          roof: { shape: 'flat', material: { colour: '#7d7d7d' } },
        },
      ],
    },
  },
  {
    id: '12-windmill-tower',
    description:
      'A windmill tower of buff stone, round, 9 m across and four storeys high, a dark wooden cap shaped like a cone, small windows on the upper floors, a door at the bottom; its sails face the front.',
    plan: {
      version: 1,
      name: 'Windmill tower',
      masses: [
        {
          footprint: { shape: 'circle', diameter: 9 },
          floors: 4,
          walls: { colour: '#a59a85' },
          roof: { shape: 'cone', pitch: 55, overhang: 1, material: { colour: '#4a3420' } },
          windows: [{ floors: 'upper', count: 1 }],
          doors: [{ side: 'front' }],
        },
      ],
    },
  },
  {
    id: '12b-windmill-with-sails',
    description: 'The same tower with four sails 9 m long on the front.',
    plan: {
      version: 1,
      name: 'Windmill',
      masses: [
        {
          footprint: { shape: 'circle', diameter: 9 },
          floors: 4,
          walls: { colour: '#a59a85' },
          roof: { shape: 'cone', pitch: 55, overhang: 1, material: { colour: '#4a3420' } },
          windows: [{ floors: 'upper', count: 1 }],
          doors: [{ side: 'front' }],
          extras: { sails: { length: 9, face: 'front' } },
        },
      ],
    },
  },
];
