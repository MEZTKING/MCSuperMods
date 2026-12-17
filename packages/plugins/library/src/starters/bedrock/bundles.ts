/**
 * The bundles of the five starters made for Bedrock (ADR 0160 D2 as found, B1426 BPQ8; brief
 * B1440): each made only of what Export for Bedrock takes with nothing left out on both targets
 * with Bedrock facts, within ADR 0155 D6. Names keep to Bedrock's rule (letters, digits and `_`,
 * no `/` in an element's name but for models and pictures, which go with what uses them).
 *
 * - **Building blocks**: two cubes, a pillar placed like a log and a block that faces the player;
 *   no sound type and no tool (Bedrock has neither checked yet), each dropping itself, with
 *   shaped and stonecutting recipes. No stairs, slabs, walls, fences or doors (reserve B1324).
 * - **Tools**: a gem of the mod's own and five tools of a material of its own; the diggers go with
 *   changes (their mining speed waits for Bedrock's block tags). No armour (reserve B1322).
 * - **Creature**: its own model, idle and walk animations, a loot table, category `creature`,
 *   spawning on the ground in biomes named as Bedrock names them; no growing up or taming.
 * - **Crafting**: three items with shaped, shapeless and furnace recipes over the mod's items
 *   and Minecraft's, without result components; the furnace recipe goes with changes (Bedrock's
 *   furnaces use their own cooking time and experience).
 * - **Structure**: a small hut of plain blocks, without block entities or entities.
 *
 * Loaded on use in the window (`index.ts`); at once in Node through `#bedrock-starters`.
 *
 * @packageDocumentation
 */
import type { BundleContext, ContentBundle, ContentBundleElement, Json } from '@msm/plugin-api';
import type { PlaceholderPattern, Rgb } from '../../assets/png';
import { boxesOfGeoModel } from '../../assets/skin-boxes';
import {
  COLOURS,
  element,
  KINDS,
  modElement,
  PACK_NOTES,
  packElement,
  rl,
  skinTexture,
  texture,
} from '../../content/bundle';
import { cubeCreatureAnimations, cubeCreatureGeometry } from '../../content/entities';

/** A shaped recipe `<result>_from_<from>`. */
function shaped(
  namespace: string,
  id: string,
  key: Record<string, string>,
  pattern: string[],
  result: string,
  count: number,
  notes: string,
): ContentBundleElement {
  return element(
    rl(namespace, id),
    KINDS.recipe,
    {
      type: 'minecraft:crafting_shaped',
      category: 'misc',
      key,
      pattern,
      result: count === 1 ? { id: result } : { count, id: result },
    },
    notes,
  );
}

/** The English names, one language element. */
const names = (namespace: string, lines: Record<string, string>, notes: string) =>
  element(rl(namespace, 'en_us'), KINDS.lang, lines, notes);

/** Building blocks: slate bricks and tiles, a slate pillar and a carved slate block. */
function blocks({ namespace, projectName }: BundleContext): ContentBundle {
  const colour = COLOURS.slate;
  const id = (path: string) => rl(namespace, path);
  const block = (path: string, shape: Record<string, Json>, notes: string): ContentBundleElement =>
    element(
      id(path),
      KINDS.block,
      {
        format: 1,
        ...shape,
        item: { creative_tab: 'minecraft:building_blocks' },
        components: { 'msm:breakable': { hardness: 1.5, resistance: 6 } },
        loot: 'self',
      },
      `${notes} Hardness 1.5 as stone; any tool or a hand mines it, because Bedrock is not told about tools yet. "loot": "self" makes it drop itself.`,
    );
  const cube = (path: string, notes: string): ContentBundleElement[] => [
    block(path, { model: id(`block/${path}`) }, notes),
    element(
      id(`block/${path}`),
      KINDS.model,
      { parent: 'minecraft:block/cube_all', textures: { all: id(`block/${path}`) } },
      `A full cube drawn from textures/block/${path}.png on every side.`,
    ),
  ];
  const cut = (result: string, from: string, count: number): ContentBundleElement =>
    element(
      id(`${result}_from_${from.replace(/^minecraft:/, '')}_stonecutting`),
      KINDS.recipe,
      {
        type: 'minecraft:stonecutting',
        ingredient: from.includes(':') ? from : id(from),
        result: count === 1 ? { id: id(result) } : { count, id: id(result) },
      },
      `The stonecutter turns one ${from.replace(/^minecraft:/, '').replaceAll('_', ' ')} into ${count === 1 ? 'one' : count} ${result.replaceAll('_', ' ')}.`,
    );
  const pattern = (path: string, kind: PlaceholderPattern, accent?: boolean) =>
    texture(namespace, `block/${path}`, kind, colour, accent === true ? COLOURS.frost : undefined);
  return {
    elements: [
      packElement(namespace, `${projectName}: slate building blocks`, PACK_NOTES),
      modElement(namespace, projectName, 'Adds slate building blocks.'),
      ...cube('slate_bricks', 'Slate bricks, a plain cube.'),
      ...cube('slate_tiles', 'Slate tiles, a plain cube.'),
      block(
        'slate_pillar',
        {
          type: 'pillar',
          textures: { side: id('block/slate_pillar'), end: id('block/slate_pillar_top') },
        },
        'A slate pillar. Its type, pillar, turns it to the face it is placed against, as a log; on Bedrock it turns the same way.',
      ),
      block(
        'carved_slate',
        {
          type: 'horizontal',
          textures: { all: id('block/slate_bricks'), front: id('block/carved_slate') },
        },
        'Carved slate. Its type, horizontal, turns its carved front towards the player who places it, as a furnace.',
      ),
      names(
        namespace,
        {
          [`block.${namespace}.carved_slate`]: 'Carved Slate',
          [`block.${namespace}.slate_bricks`]: 'Slate Bricks',
          [`block.${namespace}.slate_pillar`]: 'Slate Pillar',
          [`block.${namespace}.slate_tiles`]: 'Slate Tiles',
        },
        'The English names of the blocks; Bedrock gets the same names in its language file.',
      ),
      shaped(
        namespace,
        'slate_bricks_from_stone',
        { '#': 'minecraft:stone' },
        ['##', '##'],
        id('slate_bricks'),
        4,
        'Four stone in a square make four slate bricks.',
      ),
      shaped(
        namespace,
        'slate_tiles_from_slate_bricks',
        { '#': id('slate_bricks') },
        ['##', '##'],
        id('slate_tiles'),
        4,
        'Four slate bricks in a square make four slate tiles.',
      ),
      shaped(
        namespace,
        'slate_pillar_from_slate_bricks',
        { '#': id('slate_bricks') },
        ['#', '#'],
        id('slate_pillar'),
        2,
        'Two slate bricks one above the other make two slate pillars.',
      ),
      cut('slate_bricks', 'minecraft:stone', 1),
      cut('carved_slate', 'slate_bricks', 1),
      cut('slate_tiles', 'slate_bricks', 1),
    ],
    assets: [
      pattern('slate_bricks', 'bricks'),
      pattern('slate_tiles', 'polished_stone'),
      pattern('slate_pillar', 'pillar_side'),
      pattern('slate_pillar_top', 'pillar_top'),
      pattern('carved_slate', 'block_front', true),
    ],
  };
}

/** The five tools and what each is. */
const TOOLS: readonly { type: string; pattern: string[]; tab: string }[] = [
  { type: 'pickaxe', pattern: ['###', ' | ', ' | '], tab: 'minecraft:tools_and_utilities' },
  { type: 'axe', pattern: ['##', '#|', ' |'], tab: 'minecraft:tools_and_utilities' },
  { type: 'shovel', pattern: ['#', '|', '|'], tab: 'minecraft:tools_and_utilities' },
  { type: 'hoe', pattern: ['##', ' |', ' |'], tab: 'minecraft:tools_and_utilities' },
  { type: 'sword', pattern: ['#', '#', '|'], tab: 'minecraft:combat' },
];

/** Tools: a jade gem and a pickaxe, axe, shovel, hoe and sword of jade. */
function tools({ namespace, projectName }: BundleContext): ContentBundle {
  const colour: Rgb = [110, 210, 170];
  const jade = rl(namespace, 'jade');
  const elements: ContentBundleElement[] = [
    packElement(namespace, `${projectName}: jade tools`, PACK_NOTES),
    modElement(namespace, projectName, 'Adds jade and five jade tools.'),
    element(
      jade,
      KINDS.item,
      {
        format: 1,
        model: rl(namespace, 'item/jade'),
        creative_tab: 'minecraft:ingredients',
      },
      'Jade, the gem the tools are made of.',
    ),
    element(
      rl(namespace, 'item/jade'),
      KINDS.model,
      { parent: 'minecraft:item/generated', textures: { layer0: rl(namespace, 'item/jade') } },
      'A flat item model drawn from textures/item/jade.png.',
    ),
    element(
      rl(namespace, 'jade_from_emerald'),
      KINDS.recipe,
      {
        type: 'minecraft:crafting_shapeless',
        category: 'misc',
        ingredients: ['minecraft:emerald', 'minecraft:lapis_lazuli'],
        result: { count: 2, id: jade },
      },
      'An emerald and lapis lazuli anywhere in the crafting grid make two jade.',
    ),
  ];
  elements.push(
    element(
      rl(namespace, 'repairs_jade_tools'),
      KINDS.tagItem,
      { values: [jade] },
      'The items that repair the jade tools on an anvil: the material names this tag in repair_items. Bedrock is given its items one by one.',
    ),
  );
  const lines: Record<string, string> = { [`item.${namespace}.jade`]: 'Jade' };
  const assets = [texture(namespace, 'item/jade', 'gem', colour)];
  for (const tool of TOOLS) {
    const path = `jade_${tool.type}`;
    const model = rl(namespace, `item/${path}`);
    elements.push(
      element(
        rl(namespace, path),
        KINDS.item,
        {
          format: 1,
          model,
          max_stack_size: 1,
          creative_tab: tool.tab,
          components: {
            'msm:tool': {
              type: tool.type,
              tier: {
                durability: 400,
                speed: 7,
                attack_damage_bonus: 2.5,
                enchantment_value: 16,
                incorrect_blocks_for_drops: '#minecraft:incorrect_for_iron_tool',
                repair_items: `#${rl(namespace, 'repairs_jade_tools')}`,
              },
            },
          },
        },
        `A jade ${tool.type} of the mod's own material: 400 uses, mining speed 7, 2.5 more damage than a hand's and enchantability 16; it mines for drops what an iron tool mines, and jade repairs it (the tag repairs_jade_tools).${tool.type === 'sword' ? '' : " On Bedrock it goes with one change: its mining speed waits until MSM checks Bedrock's block tags."}`,
      ),
      element(
        model,
        KINDS.model,
        { parent: 'minecraft:item/handheld', textures: { layer0: model } },
        `A handheld item model drawn from textures/item/${path}.png.`,
      ),
      shaped(
        namespace,
        `${path}_from_jade`,
        { '#': jade, '|': 'minecraft:stick' },
        tool.pattern,
        rl(namespace, path),
        1,
        `Jade and sticks in the shape of the vanilla ${tool.type} make a jade ${tool.type}.`,
      ),
    );
    lines[`item.${namespace}.${path}`] = `Jade ${tool.type[0]?.toUpperCase()}${tool.type.slice(1)}`;
    assets.push(texture(namespace, `item/${path}`, tool.type as PlaceholderPattern, colour));
  }
  elements.push(names(namespace, lines, 'The English names of jade and the tools.'));
  return { elements, assets };
}

/** Creature: the meadow hopper, which spawns in plains and meadows. */
function creature({ namespace, projectName }: BundleContext): ContentBundle {
  const name = 'meadow_hopper';
  const model = rl(namespace, `${name}_model`);
  const skin = rl(namespace, `entity/${name}`);
  const drops = rl(namespace, `${name}_drops`);
  const geometry = cubeCreatureGeometry(name);
  return {
    elements: [
      packElement(namespace, `${projectName}: the meadow hopper`, PACK_NOTES),
      modElement(namespace, projectName, 'Adds the meadow hopper, a creature of the plains.'),
      element(
        rl(namespace, name),
        KINDS.entity,
        {
          format: 1,
          display_name: 'Meadow Hopper',
          category: 'creature',
          size: { width: 0.8, height: 0.8 },
          loot_table: drops,
          spawn: {
            biomes: ['minecraft:plains', 'minecraft:meadow', 'minecraft:sunflower_plains'],
            weight: 10,
            min_group: 2,
            max_group: 4,
            placement: 'on_ground',
            rule: 'mob',
          },
          spawn_egg: { texture: rl(namespace, `item/${name}_spawn_egg`) },
          components: {
            'msm:health': { max: 8 },
            'msm:movement': { speed: 0.3 },
            'msm:ai_goals': {
              goals: [{ type: 'wander' }, { type: 'look_at_player' }, { type: 'look_around' }],
            },
            'msm:animated_model': {
              model,
              animations: rl(namespace, `${name}_animations`),
              texture: skin,
              idle: 'idle',
              walk: 'walk',
            },
          },
        },
        'A creature with spawn rules. It spawns on the ground in plains, sunflower plains and meadows, named one by one because Bedrock is given biomes by name, not by tag; weight 10 makes it about as common as pigs, in groups of two to four. category creature puts it with the farm animals. It drops a feather or two (its loot table) and has a spawn egg.',
      ),
      element(model, KINDS.geoModel, geometry, 'The cube creature model of the meadow hopper.'),
      element(
        rl(namespace, `${name}_animations`),
        KINDS.animation,
        cubeCreatureAnimations(),
        'Its idle and walk animations, the two Export for Bedrock writes.',
      ),
      element(
        drops,
        KINDS.lootTable,
        {
          type: 'minecraft:entity',
          pools: [
            {
              rolls: 1,
              entries: [
                {
                  type: 'minecraft:item',
                  name: 'minecraft:feather',
                  modifier: [
                    {
                      type: 'minecraft:set_count',
                      count: { type: 'minecraft:uniform', min: 1, max: 2 },
                    },
                  ],
                },
              ],
            },
          ],
          random_sequence: drops,
        },
        'What it drops: one or two feathers.',
      ),
    ],
    assets: [
      skinTexture(namespace, `entity/${name}`, COLOURS.jade, {
        boxes: boxesOfGeoModel(geometry) ?? [],
      }),
      texture(namespace, `item/${name}_spawn_egg`, 'egg', COLOURS.jade),
    ],
  };
}

/** Crafting: plant fibre, twine and rope, with a furnace recipe that turns twine to string. */
function crafting({ namespace, projectName }: BundleContext): ContentBundle {
  const colour = COLOURS.wood;
  const item = (path: string, notes: string): ContentBundleElement[] => [
    element(
      rl(namespace, path),
      KINDS.item,
      { format: 1, model: rl(namespace, `item/${path}`), creative_tab: 'minecraft:ingredients' },
      notes,
    ),
    element(
      rl(namespace, `item/${path}`),
      KINDS.model,
      {
        parent: 'minecraft:item/generated',
        textures: { layer0: rl(namespace, `item/${path}`) },
      },
      `A flat item model drawn from textures/item/${path}.png.`,
    ),
  ];
  return {
    elements: [
      packElement(namespace, `${projectName}: rope making`, PACK_NOTES),
      modElement(namespace, projectName, 'Adds plant fibre, twine and rope.'),
      ...item('plant_fibre', 'Plant fibre, made from grass.'),
      ...item('twine', 'Twine, spun from plant fibre.'),
      ...item('rope', 'Rope, made of twine.'),
      element(
        rl(namespace, 'plant_fibre_from_wheat_seeds'),
        KINDS.recipe,
        {
          type: 'minecraft:crafting_shapeless',
          category: 'misc',
          ingredients: ['minecraft:wheat_seeds', 'minecraft:wheat_seeds'],
          result: { count: 2, id: rl(namespace, 'plant_fibre') },
        },
        'A shapeless recipe: two wheat seeds anywhere in the grid make two plant fibre.',
      ),
      shaped(
        namespace,
        'twine_from_plant_fibre',
        { '#': rl(namespace, 'plant_fibre') },
        ['###'],
        rl(namespace, 'twine'),
        1,
        'A shaped recipe: three plant fibre in a row make twine.',
      ),
      shaped(
        namespace,
        'rope_from_twine',
        { '#': rl(namespace, 'twine'), '|': 'minecraft:stick' },
        ['#', '|', '#'],
        rl(namespace, 'rope'),
        2,
        'Twine, a stick and twine in a column make two rope.',
      ),
      element(
        rl(namespace, 'string_from_twine'),
        KINDS.recipe,
        {
          type: 'minecraft:smelting',
          category: 'misc',
          ingredient: rl(namespace, 'twine'),
          result: { id: 'minecraft:string' },
          experience: 0.1,
          cookingtime: 200,
        },
        "A furnace recipe: twine smelts into string in ten seconds (200 ticks) for a little experience. On Bedrock it goes with one change: Bedrock's furnaces use their own time and experience.",
      ),
      names(
        namespace,
        {
          [`item.${namespace}.plant_fibre`]: 'Plant Fibre',
          [`item.${namespace}.rope`]: 'Rope',
          [`item.${namespace}.twine`]: 'Twine',
        },
        'The English names of the three items.',
      ),
    ],
    assets: [
      texture(namespace, 'item/plant_fibre', 'seeds', [210, 190, 100]),
      texture(namespace, 'item/twine', 'ball', colour),
      texture(namespace, 'item/rope', 'ingot', colour),
    ],
  };
}

/**
 * The hut's block at a place in its five by four by five box: a cobblestone floor, oak plank
 * walls with oak log corners, a doorway, two glass windows and a stone brick roof; air inside.
 */
function hutBlock(x: number, y: number, z: number): string {
  if (y === 0) return 'minecraft:cobblestone';
  if (y === 3) return 'minecraft:stone_bricks';
  const edgeX = x === 0 || x === 4;
  const edgeZ = z === 0 || z === 4;
  if (edgeX && edgeZ) return 'minecraft:oak_log[axis=y]';
  if (!edgeX && !edgeZ) return 'minecraft:air';
  if (x === 2 && z === 0) return 'minecraft:air';
  if (y === 2 && z === 2) return 'minecraft:glass';
  return 'minecraft:oak_planks';
}

/** Structure: a small hut of plain blocks. */
function structure({ namespace, projectName }: BundleContext): ContentBundle {
  const id = rl(namespace, 'stone_hut');
  const palette: string[] = [];
  const blocks: Json[] = [];
  for (let y = 0; y < 4; y++) {
    for (let z = 0; z < 5; z++) {
      for (let x = 0; x < 5; x++) {
        const state = hutBlock(x, y, z);
        if (!palette.includes(state)) palette.push(state);
        blocks.push([x, y, z, palette.indexOf(state)]);
      }
    }
  }
  return {
    elements: [
      packElement(namespace, `${projectName}: a stone hut`, PACK_NOTES),
      element(
        id,
        KINDS.structureTemplate,
        { size: [5, 4, 5], palette, blocks },
        `A five by five hut of plain blocks with a doorway and two windows, without chests, signs or mobs, so Bedrock takes it whole as a .mcstructure file. Place it with /place template ${id} ~ ~ ~ on Java, or /structure load in Bedrock.`,
      ),
    ],
    assets: [],
  };
}

/** The five bundles by slug, in the starters' order. */
export const BEDROCK_BUNDLES: Readonly<Record<string, (context: BundleContext) => ContentBundle>> =
  Object.freeze({ blocks, tools, creature, crafting, structure });
