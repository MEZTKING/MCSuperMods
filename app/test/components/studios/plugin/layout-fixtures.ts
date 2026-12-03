/**
 * Studio layouts written by hand as a plugin would write them (B850, spike B840 S12): the
 * sample plugin's greeting, and three built-in Studios of different size written as layouts
 * (Objective, Potion, Block) with an inventory of each Studio's parts: what the layout draws and
 * what needs code (Tier 3) or a live view. The layouts are plain JSON data.
 */

import type { StudioLayout } from '@msm/plugin-api';

/** The sample plugin's kind (`fixtures/sample-plugin`), and its schema as `greeting.mcdoc` says. */
export const GREETING_KIND = 'sample:greeting';
export const GREETING_SCHEMA = '::sample::greeting::Greeting';
export const GREETING_SYMBOLS = {
  ref: 'sample.greetings@1.0.0',
  mcdoc: {
    [GREETING_SCHEMA]: {
      kind: 'struct',
      fields: [
        { kind: 'pair', key: 'message', type: { kind: 'string' } },
        { kind: 'pair', key: 'colour', optional: true, type: { kind: 'string' } },
      ],
    },
  },
  'mcdoc/dispatcher': {},
};

/** The greeting's layout: what it says in the main area, the colour by name under More options. */
export const GREETING_LAYOUT: StudioLayout = {
  kind: GREETING_KIND,
  sections: [
    {
      id: 'words',
      title: 'What it says',
      help: 'Every player sees this when the world loads.',
      items: [
        {
          type: 'field',
          path: '/message',
          label: 'Message',
          widget: 'text',
          placeholder: 'Hello!',
        },
        { type: 'note', text: 'Players see "{/message}" when the world loads.' },
        { type: 'field', path: '/colour', label: 'Colour', widget: 'colour' },
        {
          type: 'field',
          path: '/colour',
          label: 'Colour by name',
          widget: 'choice',
          moreOptions: true,
          display: { type: 'emptyRemoves', path: '/colour' },
          choices: {
            from: 'list',
            choices: [
              { value: 'gold', label: 'Gold' },
              { value: 'aqua', label: 'Aqua' },
              { value: 'red', label: 'Red' },
            ],
          },
        },
      ],
    },
  ],
};

/** One part of a built-in Studio and whether a layout draws it. */
export interface StudioPart {
  part: string;
  /** `layout`: the layout draws it; otherwise why it needs code or a live view. */
  by: 'layout' | { code: string };
}

const code = (why: string): { code: string } => ({ code: why });

/** The Objective Studio (`games/ObjectiveStudio.tsx`) as a layout. */
export const OBJECTIVE_LAYOUT: StudioLayout = {
  kind: 'msm:objective',
  sections: [
    {
      id: 'objective-general',
      title: 'Score',
      items: [
        {
          type: 'field',
          path: '/name',
          label: 'Score name',
          widget: 'text',
          placeholder: 'Points',
        },
        {
          type: 'field',
          path: '/criterion',
          label: 'What counts',
          widget: 'choice',
          choices: {
            from: 'facts',
            fact: 'scoreboard.criteria',
            labels: { dummy: 'Only what your rules do', deathCount: 'Deaths' },
          },
        },
        {
          type: 'field',
          path: '/criterion',
          label: 'Or any criterion, as the game writes it',
          widget: 'text',
          moreOptions: true,
        },
        {
          type: 'field',
          path: '/display',
          label: 'Where it shows',
          widget: 'choice',
          choices: {
            from: 'list',
            choices: [
              { value: 'none', label: 'Nowhere' },
              { value: 'sidebar', label: 'The sidebar' },
              { value: 'list', label: 'The player list' },
              { value: 'below_name', label: 'Below names' },
            ],
          },
        },
      ],
    },
    {
      id: 'objective-numbers',
      title: 'Numbers',
      items: [
        {
          type: 'field',
          path: '/render',
          label: 'In the player list',
          widget: 'choice',
          choices: {
            from: 'facts',
            fact: 'scoreboard.renderTypes',
            labels: { integer: 'Numbers', hearts: 'Hearts' },
          },
        },
        {
          type: 'optional',
          path: '/number_format',
          label: 'Write the numbers differently',
          template: { type: 'blank' },
          items: [
            {
              type: 'oneOf',
              path: '',
              label: 'Numbers',
              shapes: [
                {
                  label: 'No number',
                  value: { type: 'blank' },
                  matches: { path: '/type', equals: 'blank' },
                },
                {
                  label: 'A text in place of the number',
                  value: { type: 'fixed', text: '' },
                  matches: { path: '/type', equals: 'fixed' },
                  items: [
                    {
                      type: 'field',
                      path: '/text',
                      label: 'Text in place of the number',
                      widget: 'text',
                    },
                  ],
                },
                {
                  label: 'Numbers in a style',
                  value: { type: 'styled' },
                  matches: { path: '/type', equals: 'styled' },
                  items: [
                    {
                      type: 'field',
                      path: '/colour',
                      label: 'Colour',
                      widget: 'choice',
                      choices: { from: 'facts', fact: 'scoreboard.teamColours' },
                    },
                    {
                      type: 'field',
                      path: '/bold',
                      label: 'Bold',
                      widget: 'toggle',
                      display: { type: 'defaultLeftOut', default: false },
                    },
                    {
                      type: 'field',
                      path: '/italic',
                      label: 'Italic',
                      widget: 'toggle',
                      display: { type: 'defaultLeftOut', default: false },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'note',
          text: 'The score is made when the world loads; your rules set it, add to it and read it.',
        },
        {
          type: 'note',
          tone: 'muted',
          moreOptions: true,
          text: '/scoreboard players add @s {namespace}.{name} 1',
        },
      ],
    },
  ],
};

export const OBJECTIVE_PARTS: readonly StudioPart[] = [
  { part: 'How the score looks', by: code('the live view of the sidebar') },
  { part: 'Score name', by: 'layout' },
  { part: 'What counts', by: 'layout' },
  { part: 'Any criterion as the game writes it', by: 'layout' },
  { part: 'Where it shows', by: 'layout' },
  { part: 'In the player list', by: 'layout' },
  { part: 'Numbers (blank, fixed, styled)', by: 'layout' },
  { part: 'Text in place of the number', by: 'layout' },
  { part: 'Colour', by: 'layout' },
  { part: 'Bold', by: 'layout' },
  { part: 'Italic', by: 'layout' },
  { part: 'The note on when the score is made', by: 'layout' },
  { part: 'The commands with the score name', by: 'layout' },
];

/** The Potion Studio (`blocks-items/PotionStudio.tsx`) as a layout. */
export const POTION_LAYOUT: StudioLayout = {
  kind: 'msm:potion',
  sections: [
    {
      id: 'potion-general',
      title: 'Potion',
      items: [
        {
          type: 'note',
          tone: 'muted',
          text: 'Potions need the Fabric mod export: vanilla data packs leave them and their brewing out.',
        },
        { type: 'field', path: '/display_name', label: 'Display name', widget: 'text' },
        {
          type: 'field',
          path: '/name',
          label: 'Name key (the game shows the display name)',
          widget: 'text',
          moreOptions: true,
        },
      ],
    },
    {
      id: 'potion-effects',
      title: 'Effects',
      items: [
        {
          type: 'note',
          text: 'Each effect lasts its time. Level I is the base level.',
        },
        {
          type: 'list',
          path: '/effects',
          label: 'Effects',
          rowLabel: 'Effect',
          min: 1,
          max: 8,
          newItem: { id: 'minecraft:speed', duration_ticks: 3600 },
          items: [
            {
              type: 'field',
              path: '/id',
              label: 'Effect',
              widget: 'thing',
              registry: 'mob_effect',
            },
            {
              type: 'field',
              path: '/duration_ticks',
              label: 'Time',
              widget: 'number',
              min: 0.05,
              display: { type: 'ticks' },
            },
            {
              type: 'field',
              path: '/amplifier',
              label: 'Level',
              widget: 'number',
              min: 1,
              max: 256,
              step: 1,
              display: { type: 'offset', by: 1 },
            },
            {
              type: 'field',
              path: '/ambient',
              label: 'Faint (like a beacon)',
              widget: 'toggle',
              display: { type: 'defaultLeftOut', default: false },
            },
            {
              type: 'field',
              path: '/show_particles',
              label: 'Particles',
              widget: 'toggle',
              display: { type: 'defaultLeftOut', default: true },
            },
            {
              type: 'field',
              path: '/show_icon',
              label: 'Icon',
              widget: 'toggle',
              display: { type: 'defaultLeftOut', default: true },
            },
          ],
        },
      ],
    },
    {
      id: 'potion-brewing',
      title: 'Brewing',
      items: [
        {
          type: 'field',
          path: '/brewing/reagent',
          label: 'Ingredient',
          widget: 'thing',
          registry: 'item',
          display: { type: 'emptyRemoves', path: '/brewing' },
        },
        {
          type: 'field',
          path: '/brewing/base',
          label: 'Added to',
          widget: 'thing',
          registry: 'potion',
          shownWhen: { path: '/brewing', present: true },
        },
        {
          type: 'note',
          text: 'Not brewed: the potion is only in the creative inventory, loot and commands until it has an ingredient.',
          shownWhen: { path: '/brewing', present: false },
        },
        {
          type: 'optional',
          path: '/long',
          label: 'Longer version',
          template: { duration_ticks: 9600 },
          items: [
            {
              type: 'field',
              path: '/duration_ticks',
              label: 'Longer time',
              widget: 'number',
              display: { type: 'ticks' },
            },
            {
              type: 'field',
              path: '/reagent',
              label: 'Ingredient',
              widget: 'thing',
              registry: 'item',
            },
          ],
        },
        {
          type: 'optional',
          path: '/strong',
          label: 'Stronger version',
          template: { amplifier: 1, duration_ticks: 1800 },
          items: [
            {
              type: 'field',
              path: '/amplifier',
              label: 'Stronger level',
              widget: 'number',
              display: { type: 'offset', by: 1 },
            },
            {
              type: 'field',
              path: '/duration_ticks',
              label: 'Stronger time',
              widget: 'number',
              display: { type: 'ticks' },
            },
            {
              type: 'field',
              path: '/reagent',
              label: 'Ingredient',
              widget: 'thing',
              registry: 'item',
            },
          ],
        },
        {
          type: 'field',
          path: '/splash',
          label: 'Splash version (gunpowder)',
          widget: 'toggle',
          display: { type: 'defaultLeftOut', default: true },
        },
        {
          type: 'field',
          path: '/lingering',
          label: "Lingering version and tipped arrows (dragon's breath)",
          widget: 'toggle',
          display: { type: 'defaultLeftOut', default: true },
        },
      ],
    },
  ],
};

export const POTION_PARTS: readonly StudioPart[] = [
  { part: 'Preview of the bottles', by: code('a live view') },
  { part: 'Item names of the four bottles', by: code('worked out from the id and display name') },
  { part: 'The note on the Fabric export', by: 'layout' },
  { part: 'Display name', by: 'layout' },
  { part: 'Name key', by: 'layout' },
  { part: 'The note on ticks and levels', by: 'layout' },
  { part: 'Effects list with Add and Remove', by: 'layout' },
  { part: 'Effect row titles', by: 'layout' },
  { part: 'Effect', by: 'layout' },
  { part: 'Time', by: 'layout' },
  { part: 'Level', by: 'layout' },
  { part: 'Faint', by: 'layout' },
  { part: 'Particles', by: 'layout' },
  { part: 'Icon', by: 'layout' },
  { part: 'Ingredient', by: 'layout' },
  { part: 'Added to', by: 'layout' },
  { part: 'The note when not brewed', by: 'layout' },
  { part: 'Longer version', by: code('its default time worked out from the effects') },
  { part: 'Longer time', by: 'layout' },
  { part: 'Longer ingredient', by: 'layout' },
  { part: 'Stronger version', by: code('its default level and time worked out from the effects') },
  { part: 'Stronger level', by: 'layout' },
  { part: 'Stronger time', by: 'layout' },
  { part: 'Stronger ingredient', by: 'layout' },
  { part: 'Splash version', by: 'layout' },
  { part: 'Lingering version', by: 'layout' },
  { part: 'Brewing chain', by: code('worked out from the brewing fields') },
];

const event = (
  path: string,
  label: string,
  shownWhen?: StudioLayout['sections'][number]['shownWhen'],
) => ({
  type: 'field' as const,
  path,
  label,
  widget: 'choice' as const,
  choices: { from: 'data' as const, path: '/events', keys: true },
  display: { type: 'emptyRemoves' as const, path: path.replace(/\/[^/]*$/, '') },
  ...(shownWhen === undefined ? {} : { shownWhen }),
});

/** The Block Studio's own file (`blocks-items/BlockStudio.tsx`) as a layout. */
export const BLOCK_LAYOUT: StudioLayout = {
  kind: 'msm:block',
  sections: [
    {
      id: 'block-appearance',
      title: 'Appearance',
      items: [
        { type: 'field', path: '/model', label: 'Model', widget: 'thing', registry: 'model' },
        {
          type: 'note',
          text: 'One model for every direction, or leave it empty and set the textures below.',
          shownWhen: {
            all: [{ path: '/type', present: true }, { not: { path: '/type', equals: 'block' } }],
          },
        },
        { type: 'field', path: '/display_name', label: 'Display name', widget: 'text' },
      ],
    },
    {
      id: 'block-shape',
      title: 'Shape',
      items: [
        {
          type: 'optional',
          path: '/components/msm:shape',
          label: 'Not a full cube',
          template: { preset: 'slab_bottom' },
          items: [
            {
              type: 'field',
              path: '/preset',
              label: 'Shape',
              widget: 'choice',
              choices: {
                from: 'list',
                choices: [
                  { value: 'full', label: 'Full cube' },
                  { value: 'slab_bottom', label: 'Lower half' },
                  { value: 'slab_top', label: 'Upper half' },
                  { value: 'carpet', label: 'Carpet' },
                  { value: 'pillar', label: 'Thin pillar' },
                  { value: 'cross', label: 'Plant (crossed)' },
                  { value: 'custom', label: 'My own boxes' },
                ],
              },
            },
            {
              type: 'note',
              text: 'A half block here is a fixed shape; for a stackable slab choose the type Slab.',
            },
            {
              type: 'list',
              path: '/boxes',
              label: 'Boxes',
              min: 1,
              max: 16,
              newItem: [0, 0, 0, 16, 16, 16],
              shownWhen: { path: '/preset', equals: 'custom' },
              items: [
                {
                  type: 'group',
                  label: 'From',
                  items: [
                    { type: 'field', path: '/0', label: 'x', widget: 'number', min: 0, max: 16 },
                    { type: 'field', path: '/1', label: 'y', widget: 'number', min: 0, max: 16 },
                    { type: 'field', path: '/2', label: 'z', widget: 'number', min: 0, max: 16 },
                  ],
                },
                {
                  type: 'group',
                  label: 'To',
                  items: [
                    { type: 'field', path: '/3', label: 'x', widget: 'number', min: 0, max: 16 },
                    { type: 'field', path: '/4', label: 'y', widget: 'number', min: 0, max: 16 },
                    { type: 'field', path: '/5', label: 'z', widget: 'number', min: 0, max: 16 },
                  ],
                },
              ],
            },
            {
              type: 'note',
              text: 'Boxes are in pixels from 0 to 16, as in a model. At most 16.',
              shownWhen: { path: '/preset', equals: 'custom' },
            },
            {
              type: 'field',
              path: '/collision',
              label: 'Solid to walk into',
              widget: 'toggle',
              display: { type: 'defaultLeftOut', default: true },
            },
          ],
        },
      ],
    },
    {
      id: 'block-mining',
      title: 'Mining',
      items: [
        {
          type: 'field',
          path: '/components/msm:breakable/hardness',
          label: 'Hardness',
          widget: 'number',
          min: -1,
        },
        {
          type: 'field',
          path: '/components/msm:breakable/resistance',
          label: 'Resistance',
          widget: 'number',
          min: 0,
        },
        {
          type: 'field',
          path: '/components/msm:breakable/tool',
          label: 'Tool',
          widget: 'choice',
          choices: {
            from: 'list',
            choices: [
              { value: 'pickaxe', label: 'Pickaxe' },
              { value: 'axe', label: 'Axe' },
              { value: 'shovel', label: 'Shovel' },
              { value: 'hoe', label: 'Hoe' },
            ],
          },
        },
        {
          type: 'field',
          path: '/components/msm:breakable/min_tier',
          label: 'Minimum tier',
          widget: 'choice',
          choices: {
            from: 'list',
            choices: [
              { value: 'wood', label: 'Wood' },
              { value: 'stone', label: 'Stone' },
              { value: 'iron', label: 'Iron' },
              { value: 'diamond', label: 'Diamond' },
            ],
          },
        },
        {
          type: 'field',
          path: '/components/msm:breakable/requires_tool',
          label: 'Requires the right tool for drops',
          widget: 'toggle',
          display: { type: 'defaultLeftOut', default: false },
        },
        {
          type: 'field',
          path: '/components/msm:strippable/into',
          label: 'Axe strips into',
          widget: 'thing',
          registry: 'block',
          display: { type: 'emptyRemoves', path: '/components/msm:strippable' },
        },
        {
          type: 'field',
          path: '/components/msm:flattenable/into',
          label: 'Shovel flattens into',
          widget: 'thing',
          registry: 'block',
          display: { type: 'emptyRemoves', path: '/components/msm:flattenable' },
        },
        {
          type: 'field',
          path: '/components/msm:tillable/into',
          label: 'Hoe tills into',
          widget: 'thing',
          registry: 'block',
          display: { type: 'emptyRemoves', path: '/components/msm:tillable' },
        },
        {
          type: 'field',
          path: '/components/msm:tillable/drops',
          label: 'Drops once',
          widget: 'thing',
          registry: 'item',
          shownWhen: { path: '/components/msm:tillable', present: true },
        },
      ],
    },
    {
      id: 'block-light-sound',
      title: 'Light and sound',
      items: [
        {
          type: 'field',
          path: '/components/msm:light_emitter/level',
          label: 'Light level',
          widget: 'slider',
          min: 0,
          max: 15,
          step: 1,
          display: { type: 'emptyRemoves', path: '/components/msm:light_emitter' },
        },
        {
          type: 'field',
          path: '/sound_type',
          label: 'Sound type',
          widget: 'choice',
          choices: { from: 'facts', fact: 'blocks.soundTypes' },
        },
        {
          type: 'group',
          label: 'Its own sounds',
          moreOptions: true,
          items: [
            {
              type: 'field',
              path: '/block_sounds/break',
              label: 'Broken',
              widget: 'thing',
              registry: 'sound_event',
            },
            {
              type: 'field',
              path: '/block_sounds/place',
              label: 'Placed',
              widget: 'thing',
              registry: 'sound_event',
            },
            {
              type: 'field',
              path: '/block_sounds/step',
              label: 'Walked on',
              widget: 'thing',
              registry: 'sound_event',
            },
            {
              type: 'field',
              path: '/block_sounds/volume',
              label: 'Volume',
              widget: 'slider',
              min: 0,
              max: 10,
              step: 0.1,
            },
            {
              type: 'field',
              path: '/block_sounds/pitch',
              label: 'Pitch',
              widget: 'slider',
              min: 0.25,
              max: 4,
              step: 0.05,
            },
          ],
        },
      ],
    },
    {
      id: 'block-drops',
      title: 'Drops',
      items: [
        {
          type: 'optional',
          path: '/loot',
          label: 'Drops something',
          template: 'self',
          items: [
            {
              type: 'oneOf',
              path: '',
              label: 'Drops',
              shapes: [
                { label: 'Itself', value: 'self', matches: { path: '', equals: 'self' } },
                {
                  label: 'A loot table',
                  value: '',
                  matches: { not: { path: '', equals: 'self' } },
                },
              ],
            },
          ],
        },
        {
          type: 'field',
          path: '/loot',
          label: 'Loot table',
          widget: 'thing',
          registry: 'loot_table',
          shownWhen: {
            all: [{ path: '/loot', present: true }, { not: { path: '/loot', equals: 'self' } }],
          },
        },
      ],
    },
    {
      id: 'block-item',
      title: 'Block item',
      items: [
        {
          type: 'field',
          path: '/item/max_stack_size',
          label: 'Stack size',
          widget: 'number',
          min: 1,
          max: 99,
          step: 1,
        },
        {
          type: 'field',
          path: '/item/rarity',
          label: 'Rarity',
          widget: 'choice',
          choices: {
            from: 'list',
            choices: [
              { value: 'common', label: 'Common' },
              { value: 'uncommon', label: 'Uncommon' },
              { value: 'rare', label: 'Rare' },
              { value: 'epic', label: 'Epic' },
            ],
          },
        },
        {
          type: 'field',
          path: '/item/creative_tab',
          label: 'Creative tab',
          widget: 'thing',
          registry: 'creative_mode_tab',
        },
        {
          type: 'field',
          path: '/item/fuel/burn_seconds',
          label: 'Burns in a furnace for',
          widget: 'number',
          display: { type: 'unit', words: 'seconds' },
          moreOptions: true,
        },
      ],
    },
    {
      id: 'block-behaviour',
      title: 'Behaviour',
      items: [
        event('/components/msm:on_interact/event', 'On interact'),
        event('/components/msm:on_step/event', 'On step'),
        {
          type: 'field',
          path: '/components/msm:on_step/cooldown_ticks',
          label: 'Step cooldown',
          widget: 'number',
          display: { type: 'ticks' },
          shownWhen: { path: '/components/msm:on_step', present: true },
        },
        {
          type: 'field',
          path: '/components/msm:redstone/emit',
          label: 'Redstone signal emitted',
          widget: 'slider',
          min: 0,
          max: 15,
          step: 1,
        },
        {
          type: 'field',
          path: '/components/msm:redstone/on_powered',
          label: 'On powered',
          widget: 'choice',
          choices: { from: 'data', path: '/events', keys: true },
        },
        {
          type: 'field',
          path: '/components/msm:redstone/on_unpowered',
          label: 'On unpowered',
          widget: 'choice',
          choices: { from: 'data', path: '/events', keys: true },
        },
      ],
    },
    {
      id: 'block-weathering',
      title: 'Weathering',
      shownWhen: { path: '/components/msm:weathering', present: true },
      items: [
        {
          type: 'field',
          path: '/components/msm:weathering/stage',
          label: 'Stage',
          widget: 'choice',
          choices: {
            from: 'list',
            choices: [
              { value: 'unaffected', label: 'New' },
              { value: 'exposed', label: 'Exposed' },
              { value: 'weathered', label: 'Weathered' },
              { value: 'oxidized', label: 'Oxidised' },
            ],
          },
        },
        {
          type: 'field',
          path: '/components/msm:weathering/next',
          label: 'Ages into',
          widget: 'thing',
          registry: 'block',
        },
        {
          type: 'field',
          path: '/components/msm:waxable/into',
          label: 'Waxed copy',
          widget: 'thing',
          registry: 'block',
        },
      ],
    },
    {
      id: 'block-ambient-particles',
      title: 'Particles around it',
      items: [
        {
          type: 'optional',
          path: '/components/msm:ambient_particles',
          label: 'Gives off particles',
          template: { particle: { type: 'minecraft:flame' }, chance: 0.1 },
          items: [
            {
              type: 'field',
              path: '/particle/type',
              label: 'Particle',
              widget: 'thing',
              registry: 'particle_type',
            },
            {
              type: 'field',
              path: '/chance',
              label: 'Chance each tick',
              widget: 'slider',
              min: 0,
              max: 100,
              step: 1,
              display: { type: 'unit', words: 'in a hundred', scale: 100 },
            },
            {
              type: 'field',
              path: '/count',
              label: 'How many',
              widget: 'number',
              min: 1,
              max: 16,
              step: 1,
            },
          ],
        },
      ],
    },
    {
      id: 'block-crop',
      title: 'Crop',
      shownWhen: { path: '/type', equals: 'crop' },
      items: [
        {
          type: 'field',
          path: '/max_age',
          label: 'Last age',
          widget: 'number',
          min: 1,
          max: 15,
          step: 1,
        },
        { type: 'field', path: '/soil', label: 'Planted on', widget: 'thing', registry: 'block' },
        {
          type: 'list',
          path: '/stage_heights',
          label: 'Stage heights',
          newItem: 16,
          max: 16,
          items: [{ type: 'field', path: '', label: 'Height', widget: 'number', min: 1, max: 16 }],
        },
      ],
    },
  ],
};

export const BLOCK_PARTS: readonly StudioPart[] = [
  { part: 'Model', by: 'layout' },
  { part: 'The note on one model for every direction', by: 'layout' },
  { part: 'Make pictures of the model with AI', by: code('a one-step action') },
  { part: 'Display name', by: 'layout' },
  { part: 'Type, changed in one step', by: code('a one-step change of the type and its fields') },
  { part: 'Shape', by: 'layout' },
  { part: 'From model', by: code('a one-step change read from the model') },
  { part: 'The shape label', by: 'layout' },
  { part: 'From model failed', by: code('the answer of a one-step change') },
  { part: 'Boxes list', by: 'layout' },
  { part: 'Box corners', by: 'layout' },
  { part: 'Remove box', by: 'layout' },
  { part: 'Add box', by: 'layout' },
  { part: 'The note on boxes', by: 'layout' },
  { part: 'Walk-through', by: 'layout' },
  { part: 'See-through', by: code('its default worked out from the shape and textures') },
  { part: 'Texture layers', by: code('worked out from the model and pictures') },
  { part: 'Holes in a solid block', by: code('worked out from the pictures') },
  { part: 'Shape preview and outline', by: code('a live view') },
  { part: 'Hardness', by: 'layout' },
  { part: 'Resistance', by: 'layout' },
  { part: 'Tool', by: 'layout' },
  { part: 'Minimum tier', by: 'layout' },
  { part: 'Requires the right tool', by: 'layout' },
  { part: 'Axe strips into', by: 'layout' },
  { part: 'Shovel flattens into', by: 'layout' },
  { part: 'Hoe tills into', by: 'layout' },
  { part: 'Drops once', by: 'layout' },
  { part: 'Light level', by: 'layout' },
  { part: 'Sound type', by: 'layout' },
  { part: 'Drops: itself, a table or none', by: 'layout' },
  { part: 'Loot table', by: 'layout' },
  { part: 'Has a block item', by: code('turning it on restores the earlier item') },
  { part: 'Stack size', by: 'layout' },
  { part: 'Rarity', by: 'layout' },
  { part: 'Creative tab', by: 'layout' },
  { part: 'Fuel', by: 'layout' },
  { part: 'On interact', by: 'layout' },
  { part: 'On step', by: 'layout' },
  { part: 'Step cooldown', by: 'layout' },
  { part: 'Redstone signal', by: 'layout' },
  { part: 'On powered', by: 'layout' },
  { part: 'On unpowered', by: 'layout' },
  { part: 'Plant section', by: 'layout' },
  { part: 'Portal section', by: code('its frame preview and one-step frame changes') },
  { part: 'Textures section', by: code('textures painted and drawn') },
  { part: 'Weathering section', by: 'layout' },
  { part: 'Its own sounds', by: 'layout' },
  { part: 'Ambient particles', by: 'layout' },
  { part: 'Triggers', by: code('a list worked out from the rule books') },
  { part: 'Rules', by: code('the rule books of the block') },
];

/** The share of parts a layout draws, in per cent (one decimal). */
export function layoutShare(parts: readonly StudioPart[]): number {
  const drawn = parts.filter((entry) => entry.by === 'layout').length;
  return Math.round((drawn / parts.length) * 1000) / 10;
}
