/**
 * The scripts of the gallery cards' own clips (ADR 0129 D2; B1031): ground, set-up, steps,
 * camera, captions, still tick and length, by clip id (`flow-<flowId>`). The cards' words,
 * examples and pictures are `flow-clips.ts`' `FLOW_CARDS`, in the first paint; these scripts are
 * loaded with the clip view (`scripts/index.ts`), never by Home's first paint. A card that reuses
 * a showcase card's clip has its script in `showcase-scripts.ts`.
 *
 * Captions are plain, with no ids; what only the game does is said "… in the game" (ADR 0118
 * D11).
 *
 * @packageDocumentation
 */

import type { Face } from '@msm/sim';
import type {
  CameraKey,
  ClipBlock,
  ClipCaption,
  ClipGround,
  ClipPoint,
  ClipScript,
  ClipSpawn,
  ClipStep,
} from '../clip';

const v = (x: number, y: number, z: number): ClipPoint => ({ x, y, z });

/** Flat ground: the first air layer is y 4. */
const FLAT: ClipGround = { kind: 'flat' };
const S = 4;
/** The clips' length and still: ten seconds, the still half way. */
const LENGTH = 200;
const STILL = 100;

/** A slow pan along the row at z 24 from the south-west to the south-east. */
function panKeys(height = 3, pitch = 20): CameraKey[] {
  return [
    { tick: 0, eye: v(20.5, S + height, 31), yaw: 200, pitch },
    { tick: LENGTH, eye: v(28.5, S + height, 31), yaw: 160, pitch },
  ];
}

/** A clip of blocks in place from the first frame, the camera panning past them. */
function blocksClip(
  captions: readonly ClipCaption[],
  setup: readonly ClipBlock[],
  options: {
    readonly steps?: readonly ClipStep[];
    readonly keys?: readonly CameraKey[];
    readonly ground?: ClipGround;
  } = {},
): ClipScript {
  return {
    ground: options.ground ?? FLAT,
    player: v(24.5, S, 30.5),
    setup,
    steps: options.steps ?? [],
    camera: { type: 'keys', keys: options.keys ?? panKeys() },
    captions,
    stillAt: STILL,
    length: LENGTH,
  };
}

/** A row of blocks on the ground at z 24, two apart and centred on x 24. */
function row(states: readonly string[], y = S, z = 24): ClipBlock[] {
  const start = 24 - (states.length - 1);
  return states.map((state, index) => ({ pos: v(start + index * 2, y, z), state }));
}

/** A wall `width` wide and `height` high at z 24, its blocks from `at(x, y)`. */
function wall(width: number, height: number, at: (x: number, y: number) => string): ClipBlock[] {
  const blocks: ClipBlock[] = [];
  const start = 24 - Math.floor(width / 2);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      blocks.push({ pos: v(start + x, S + y, 24), state: at(x, y) });
    }
  }
  return blocks;
}

const caption = (start: number, end: number, text: string): ClipCaption => ({ start, end, text });

/** Where a followed mob's camera sits: behind and above it (the showcase's pet card). */
const FOLLOW = v(1.5, 2.5, 6);

/** A clip of a mob hatched from its egg on the block at `on`, the camera following it. */
function mobClip(
  captions: readonly ClipCaption[],
  egg: string,
  options: {
    readonly on?: ClipPoint;
    readonly setup?: readonly ClipBlock[];
    readonly offset?: ClipPoint;
  } = {},
): ClipScript {
  const on = options.on ?? v(24, S - 1, 24);
  const offset = options.offset ?? FOLLOW;
  const feet = v(on.x + 0.5, on.y + 1, on.z + 0.5);
  const spawns: ClipSpawn[] = [{ on, egg }];
  return {
    ground: FLAT,
    // Away from the egg: a mob is not hatched into the player's box (B565 Z6).
    player: v(36.5, S, 36.5),
    setup: options.setup ?? [],
    spawns,
    steps: [],
    camera: {
      type: 'follow',
      mob: 0,
      offset,
      keys: [
        {
          tick: 0,
          eye: v(feet.x + offset.x, feet.y + offset.y, feet.z + offset.z),
          yaw: 166,
          pitch: 17,
        },
      ],
    },
    captions,
    stillAt: STILL,
    length: LENGTH,
  };
}

/**
 * A clip of a vehicle put down from its item, got into and driven forward, then steered; a boat
 * (`water`) is put on a pool, and a vehicle that needs it is given `fuel` first.
 */
function vehicleClip(
  captions: readonly ClipCaption[],
  item: string,
  options: { readonly water?: boolean; readonly fuel?: string } = {},
): ClipScript {
  const water = options.water === true;
  const fuel: ClipStep[] =
    options.fuel === undefined
      ? []
      : [{ tick: 12, action: { type: 'useVehicle', vehicle: 0, item: options.fuel } }];
  return {
    ground: FLAT,
    player: v(24.5, S, 34.5),
    setup: water ? pool() : [],
    steps: [
      { tick: 1, action: { type: 'look', yaw: 180, pitch: 30 } },
      {
        tick: 5,
        action: { type: 'use', pos: v(24, S - 1, water ? 28 : 30), face: 'up', item },
      },
      ...fuel,
      { tick: 20, action: { type: 'useVehicle', vehicle: 0 } },
      // A held move drives; `strafe` steers (B565 Z7).
      { tick: 30, action: { type: 'move', forward: 1, strafe: 0 } },
      { tick: 80, action: { type: 'move', forward: 1, strafe: 1 } },
      { tick: 110, action: { type: 'move', forward: 1, strafe: 0 } },
      { tick: 140, action: { type: 'move', forward: 0, strafe: 0 } },
    ],
    camera: { type: 'driver' },
    captions,
    stillAt: STILL,
    length: LENGTH,
  };
}

/** A pit three by three dug in the ground and a liquid poured into it from its bucket. */
function pourSteps(bucket: string): ClipStep[] {
  const steps: ClipStep[] = [{ tick: 1, action: { type: 'look', yaw: 180, pitch: 40 } }];
  let tick = 5;
  for (let x = 23; x <= 25; x += 1) {
    for (let z = 23; z <= 25; z += 1) {
      steps.push({ tick, action: { type: 'break', pos: v(x, S - 1, z) } });
      tick += 4;
    }
  }
  steps.push({
    tick: tick + 10,
    action: { type: 'use', pos: v(24, S - 2, 24), face: 'up', item: bucket },
  });
  return steps;
}

/** Posts of oak logs with `top` on each, three in a row. */
function onPosts(top: string): ClipBlock[] {
  return [21, 24, 27].flatMap((x) => [
    { pos: v(x, S, 24), state: 'minecraft:oak_log[axis=y]' },
    { pos: v(x, S + 1, 24), state: top },
  ]);
}

/** A pool of water two deep under the area's middle (x and z 18 to 30). */
function pool(): ClipBlock[] {
  const blocks: ClipBlock[] = [];
  for (let x = 18; x <= 30; x += 1) {
    for (let z = 18; z <= 30; z += 1) {
      for (const y of [S - 2, S - 1]) blocks.push({ pos: v(x, y, z), state: 'minecraft:water' });
    }
  }
  return blocks;
}

/** A use of `item` on the ground's top at x, z: places a block with two parts (beds). */
const useOn = (tick: number, x: number, z: number, item: string, face: Face = 'up'): ClipStep => ({
  tick,
  action: { type: 'use', pos: v(x, S - 1, z), face, item },
});

/** The cards' own clips' scripts, by starter or flow id, in the library's starter order. */
const SCRIPTS: readonly (readonly [string, ClipScript])[] = [
  [
    'custom_ore',
    blocksClip(
      [
        caption(5, 100, 'Ruby ore in a wall of stone'),
        caption(100, 195, 'It generates in caves in the game.'),
      ],
      [
        ...wall(5, 3, (x, y) =>
          (x + y) % 3 === 1 ? './ruby_ore' : y === 0 && x === 2 ? './ruby_ore' : 'minecraft:stone',
        ),
        { pos: v(24, S, 26), state: './ruby_block' },
      ],
    ),
  ],
  [
    'gear-set',
    blocksClip(
      [
        caption(5, 100, 'Glowshard ore and its block'),
        caption(100, 195, 'Its tools and armour are made in the game.'),
      ],
      [
        ...wall(5, 3, (x, y) => ((x + y) % 2 === 1 ? './glowshard_ore' : 'minecraft:deepslate')),
        { pos: v(23, S, 26), state: './glowshard_block' },
        { pos: v(25, S, 26), state: './glowshard_block' },
      ],
    ),
  ],
  [
    'simple-block',
    blocksClip(
      [caption(5, 195, 'A wall of moss bricks')],
      wall(7, 3, () => './moss_bricks'),
    ),
  ],
  [
    'stone-set',
    blocksClip(
      [caption(5, 195, 'Shale, its bricks, pillar, stairs, slab and wall')],
      row([
        './shale',
        './shale_bricks',
        './polished_shale',
        './shale_pillar',
        './shale_stairs',
        './shale_slab',
        './shale_wall',
      ]),
    ),
  ],
  [
    'tree',
    blocksClip(
      [
        caption(5, 100, 'Silver birch leaves and saplings'),
        caption(100, 195, 'Its sapling grows into a tree in the game.'),
      ],
      [
        ...[S, S + 1, S + 2, S + 3].map((y) => ({
          pos: v(24, y, 24),
          state: 'minecraft:birch_log[axis=y]',
        })),
        ...[-1, 0, 1].flatMap((dx) =>
          [-1, 0, 1].flatMap((dz) =>
            [S + 3, S + 4]
              .filter((y) => !(dx === 0 && dz === 0 && y === S + 3))
              .map((y) => ({ pos: v(24 + dx, y, 24 + dz), state: './silver_birch_leaves' })),
          ),
        ),
        { pos: v(24, S + 5, 24), state: './silver_birch_leaves' },
        { pos: v(21, S, 25), state: './silver_birch_sapling' },
        { pos: v(27, S, 25), state: './silver_birch_sapling' },
      ],
      { keys: panKeys(4, 10) },
    ),
  ],
  [
    'cave-plants',
    blocksClip(
      [caption(5, 195, 'Ember vines hanging from a roof of stone')],
      [
        ...[20, 21, 22, 23, 24, 25, 26, 27, 28].map((x) => ({
          pos: v(x, S + 4, 24),
          state: 'minecraft:stone',
        })),
        ...[20, 22, 24, 26, 28].flatMap((x) => [
          { pos: v(x, S + 3, 24), state: './ember_vine_plant' },
          { pos: v(x, S + 2, 24), state: './ember_vine' },
        ]),
      ],
      { keys: panKeys(3, 5) },
    ),
  ],
  [
    'desert-plants',
    blocksClip(
      [caption(5, 195, 'Dune reeds by the water')],
      [
        ...[20, 22, 24, 26, 28].flatMap((x) => [
          { pos: v(x, S - 1, 24), state: 'minecraft:sand' },
          { pos: v(x, S - 1, 25), state: 'minecraft:water' },
          ...[0, 1, 2].map((dy) => ({ pos: v(x, S + dy, 24), state: './dune_reed' })),
        ]),
      ],
    ),
  ],
  [
    'flower-pot',
    blocksClip(
      [caption(5, 195, 'Clay planters with flowers in them')],
      row([
        './clay_planter_poppy',
        './clay_planter_dandelion',
        './clay_planter_cornflower',
        './clay_planter_allium',
        './clay_planter_oak_sapling',
      ]),
      { keys: panKeys(2, 25) },
    ),
  ],
  [
    'copper-set',
    blocksClip(
      [
        caption(5, 100, 'Bronze as it ages, from new to old'),
        caption(100, 195, 'Wax it to keep its colour in the game.'),
      ],
      ['./bronze_block', './exposed_bronze', './weathered_bronze', './oxidized_bronze'].flatMap(
        (state, index) => [
          { pos: v(21 + index * 2, S, 24), state },
          { pos: v(21 + index * 2, S + 1, 24), state },
        ],
      ),
    ),
  ],
  [
    'lights',
    blocksClip(
      [caption(5, 195, 'An amethyst torch, lantern, candle and chain')],
      [
        { pos: v(21, S, 24), state: './amethyst_torch' },
        { pos: v(23, S, 24), state: './amethyst_lantern' },
        { pos: v(25, S, 24), state: './amethyst_candle' },
        { pos: v(27, S + 3, 24), state: 'minecraft:stone' },
        { pos: v(27, S + 2, 24), state: './amethyst_chain' },
        { pos: v(27, S + 1, 24), state: './amethyst_chain' },
      ],
      { keys: panKeys(2.5, 15) },
    ),
  ],
  [
    'bed',
    blocksClip(
      [
        caption(10, 100, 'Put down a sleeping bag'),
        caption(100, 195, 'Sleep in it to set your spawn in the game.'),
      ],
      [],
      {
        steps: [
          { tick: 1, action: { type: 'look', yaw: 0, pitch: 30 } },
          useOn(10, 22, 24, './camp_sleeping_bag'),
          useOn(40, 26, 24, './camp_sleeping_bag'),
        ],
      },
    ),
  ],
  [
    'fluid',
    blocksClip(
      [caption(5, 45, 'Dig a pit'), caption(50, 195, 'Pour glowing honey from its bucket')],
      [],
      { steps: pourSteps('./glow_honey_bucket'), keys: panKeys(3.5, 35) },
    ),
  ],
  [
    'storage-crate',
    blocksClip(
      [
        caption(5, 100, 'Crates of your own'),
        caption(100, 195, 'They keep what is inside when broken in the game.'),
      ],
      row(['./shulker_crate', './shulker_crate', './shulker_crate']),
    ),
  ],
  [
    'cake',
    blocksClip(
      [caption(5, 195, 'Chocolate pies on a table')],
      [
        ...[22, 24, 26].map((x) => ({ pos: v(x, S, 24), state: 'minecraft:oak_planks' })),
        ...[22, 24, 26].map((x) => ({ pos: v(x, S + 1, 24), state: './chocolate_pie' })),
      ],
      { keys: panKeys(2.5, 25) },
    ),
  ],
  [
    'particle',
    blocksClip(
      [caption(5, 195, 'Snow glitter falling from its block')],
      onPosts('./snow_glitter_block'),
      { keys: panKeys(2.5, 10) },
    ),
  ],
  [
    'village-job',
    blocksClip(
      [
        caption(5, 100, 'The beekeeper works at its own workbench'),
        caption(100, 195, 'Villagers take the job in the game.'),
      ],
      [
        { pos: v(24, S, 24), state: './beekeeper_workbench' },
        { pos: v(22, S, 24), state: 'minecraft:barrel' },
        { pos: v(26, S, 24), state: 'minecraft:hay_block' },
      ],
      { keys: panKeys(2.5, 20) },
    ),
  ],
  [
    'custom_mob',
    mobClip(
      [
        caption(5, 100, 'A stone sentinel hatches from its egg'),
        caption(100, 195, 'It fights back when hurt in the game.'),
      ],
      './stone_sentinel_spawn_egg',
    ),
  ],
  [
    'pet',
    mobClip(
      [
        caption(5, 100, 'A frost wolf hatches from its egg'),
        caption(100, 195, 'Tame it with bones in the game.'),
      ],
      './frost_wolf_spawn_egg',
    ),
  ],
  [
    'farm-animal',
    mobClip(
      [
        caption(5, 100, 'A clover sheep hatches from its egg'),
        caption(100, 195, 'Breed it with wheat in the game.'),
      ],
      './clover_sheep_spawn_egg',
    ),
  ],
  [
    'mount',
    mobClip(
      [
        caption(5, 100, 'An ember drake hatches from its egg'),
        caption(100, 195, 'Saddle it and fly it in the game.'),
      ],
      './ember_drake_spawn_egg',
    ),
  ],
  [
    'wandering-merchant',
    mobClip(
      [
        caption(5, 100, 'A spice trader hatches from its egg'),
        caption(100, 195, 'It sells cocoa beans and sugar in the game.'),
      ],
      './spice_trader_spawn_egg',
    ),
  ],
  [
    'flying-mob',
    mobClip(
      [
        caption(5, 100, 'An ember bat hatches from its egg'),
        caption(100, 195, 'It flies about at night in the game.'),
      ],
      './ember_bat_spawn_egg',
    ),
  ],
  [
    'water-mob',
    mobClip(
      [
        caption(5, 100, 'A lantern fish hatches in a pool'),
        caption(100, 195, 'Catch it in a bucket in the game.'),
      ],
      './lantern_fish_spawn_egg',
      { on: v(24, S - 3, 24), setup: pool() },
    ),
  ],
  [
    'boss',
    mobClip(
      [
        caption(5, 100, 'A frost giant hatches from its egg'),
        caption(100, 195, 'Its boss bar shows in the game.'),
      ],
      './frost_giant_spawn_egg',
      { offset: v(3, 6, 12) },
    ),
  ],
  [
    'vehicle-car',
    vehicleClip(
      [caption(5, 28, 'Put it down and get in'), caption(30, 140, 'Drive it and steer it')],
      './ember_kart',
    ),
  ],
  [
    'vehicle-tank',
    vehicleClip(
      [
        caption(5, 28, 'Put it down and get in'),
        caption(30, 140, 'Drive it and steer it'),
        caption(140, 200, 'Its cannon fires in the game.'),
      ],
      './desert_tank',
    ),
  ],
  [
    'vehicle-plane',
    vehicleClip(
      [
        caption(5, 28, 'Put it down, give it coal and get in'),
        caption(30, 140, 'Drive it along the ground'),
        caption(140, 200, 'It takes off and flies in the game.'),
      ],
      './sky_hopper',
      { fuel: 'minecraft:coal' },
    ),
  ],
  [
    'vehicle-boat',
    vehicleClip(
      [caption(5, 28, 'Put it down and get in'), caption(30, 140, 'Steer it across the water')],
      './paddle_steamer',
      { water: true },
    ),
  ],
  [
    'scripted_ore',
    blocksClip(
      [
        caption(5, 100, 'Ruby ore and a block of ruby'),
        caption(100, 195, 'Its scripts run in the game.'),
      ],
      [
        ...wall(5, 3, (x, y) => ((x + y) % 2 === 1 ? './ruby_ore' : 'minecraft:stone')),
        { pos: v(24, S, 26), state: './ruby_block' },
      ],
    ),
  ],
  [
    'creative-tab',
    blocksClip(
      [
        caption(5, 100, 'The block the tab holds'),
        caption(100, 195, 'The tab shows in the creative inventory in the game.'),
      ],
      row(['./garden_block', 'minecraft:flower_pot', './garden_block']),
    ),
  ],
  [
    'lucky-block',
    blocksClip(
      [
        caption(5, 100, 'Star blocks waiting to be broken'),
        caption(100, 195, 'Each one gives a surprise in the game.'),
      ],
      row(['./star_block', './star_block', './star_block']),
    ),
  ],
];

/** The gallery cards' own clips' scripts, by clip id (`flow-<flowId>`). */
export const FLOW_SCRIPTS: Readonly<Record<string, ClipScript>> = Object.freeze(
  Object.fromEntries(SCRIPTS.map(([flowId, script]) => [`flow-${flowId}`, script])),
);
