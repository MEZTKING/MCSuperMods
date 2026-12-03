/**
 * A compile-only example plugin that uses all fifteen app points of plugin API 1.31.0
 * (ADR 0137 D2). It is type-checked with the package (`pnpm typecheck`) and loaded by
 * `app-points.test.ts`; nothing runs it in a host.
 */

import {
  type AiToolContribution,
  type Changeset,
  type Command,
  definePlugin,
  type ExportStepContribution,
  type FixContribution,
  type HomeRow,
  type HookContribution,
  type LiveViewContribution,
  type PluginContext,
  type PluginLocale,
  type SettingsPage,
  type ShortcutContribution,
  type StudioLayout,
  type StudioSectionContribution,
  type ThemeContribution,
  type TryItToolContribution,
  type ViewContribution,
  type ViewNode,
} from '../src/index';

const GREETING = 'sample:greeting';

const addGreeting = (message: string): Changeset => ({
  title: 'Add a greeting',
  changes: [{ op: 'add', id: 'sample:hello', kind: GREETING, data: { message } }],
});

const commands: Command[] = [
  {
    id: 'sample.greetings.add',
    title: 'Add a greeting',
    description: 'Adds a greeting that says hello.',
    words: ['hello', 'welcome message'],
    placement: ['palette', 'toolbar-more', 'menu:project'],
    run: (context) => ({ changeset: addGreeting(String(context?.settings.word ?? 'Hello')) }),
  },
  {
    id: 'sample.greetings.copy-ids',
    title: 'Copy greeting ids',
    placement: ['element-menu'],
    kinds: [GREETING],
    run: async (context) => {
      if (context === undefined) return;
      const page = await context.project.list({ kinds: [GREETING], limit: 100 });
      await context.copyText(page.items.map((item) => item.id).join('\n'));
    },
  },
  {
    id: 'sample.greetings.open',
    title: 'Open the greeting board',
    run: () => ({ openView: 'sample.greetings.board' }),
  },
  // A command written for 1.30.0 still fits.
  { id: 'sample.greetings.old', title: 'Old command', run: () => {} },
];

const shortcuts: ShortcutContribution[] = [
  { command: 'sample.greetings.add', keys: 'Mod+Shift+H' },
];

const homeRows: HomeRow[] = [
  {
    title: 'Greetings',
    cards: [
      { title: 'A greeting', opens: { type: 'command', id: 'sample.greetings.add' } },
      {
        title: 'Greeting example',
        sentence: 'A mod that greets every player.',
        opens: { type: 'example', id: 'sample.greetings.example' },
        picture: 'pictures/example.png',
      },
    ],
  },
];

const settingsPages: SettingsPage[] = [
  {
    id: 'sample.greetings.settings',
    title: 'Greetings',
    fields: [
      { key: 'word', label: 'The first word', type: 'string', default: 'Hello', maxLength: 40 },
      { key: 'loud', label: 'Say it in bold', type: 'boolean', default: false },
      {
        key: 'colour',
        label: 'Colour',
        type: 'choice',
        default: 'gold',
        choices: [
          { value: 'gold', label: 'Gold' },
          { value: 'aqua', label: 'Aqua' },
        ],
        moreOptions: true,
      },
    ],
  },
  { id: 'sample.greetings.schema-settings', title: 'More', schema: '::sample::Settings' },
];

const studioLayouts: StudioLayout[] = [
  {
    kind: GREETING,
    sections: [
      {
        id: 'words',
        title: 'What it says',
        help: 'Players see this when the world loads.',
        items: [
          { type: 'field', path: '/message', label: 'Message', widget: 'text' },
          // 7: text with values.
          {
            type: 'note',
            text: 'Players run /function {namespace}:greet_{name} to hear "{/message}".',
          },
          // 2: choices from somewhere, and 1: shown when.
          {
            type: 'field',
            path: '/sound',
            label: 'Sound',
            widget: 'choice',
            choices: { from: 'facts', fact: 'blocks.soundTypes' },
            shownWhen: { path: '/message', present: true },
          },
          {
            type: 'field',
            path: '/who',
            label: 'Who hears it',
            widget: 'choice',
            choices: {
              from: 'list',
              choices: [
                { value: 'all', label: 'Everyone' },
                { value: 'nearest', label: 'The nearest player' },
              ],
            },
          },
          {
            type: 'field',
            path: '/team',
            label: 'Team',
            widget: 'choice',
            choices: { from: 'elements', kind: 'msm:team' },
          },
          // 5: shown differently from stored.
          {
            type: 'field',
            path: '/delay',
            label: 'Wait first',
            widget: 'number',
            display: { type: 'ticks' },
            moreOptions: true,
          },
          {
            type: 'field',
            path: '/level',
            label: 'Level',
            widget: 'slider',
            min: 1,
            max: 5,
            display: { type: 'offset', by: 1 },
          },
          {
            type: 'field',
            path: '/repeat',
            label: 'Say it again',
            widget: 'toggle',
            display: { type: 'defaultLeftOut', default: false },
          },
        ],
      },
      {
        id: 'more',
        title: 'Lines and colours',
        shownWhen: {
          any: [{ path: '/style', equals: 'fancy' }, { not: { path: '/plain', present: true } }],
        },
        items: [
          // 4: a list.
          {
            type: 'list',
            path: '/lines',
            label: 'Extra lines',
            rowLabel: 'Line: {/text}',
            newItem: { text: '' },
            min: 0,
            max: 8,
            items: [{ type: 'field', path: '/text', label: 'Text', widget: 'text' }],
          },
          // 3: one of several shapes.
          {
            type: 'oneOf',
            path: '/colour',
            label: 'Colour',
            shapes: [
              { label: 'None', value: null, matches: { path: '', equals: null } },
              {
                label: 'A colour',
                value: { rgb: '#ffaa00' },
                matches: { path: '/rgb', present: true },
                items: [{ type: 'field', path: '/rgb', label: 'Colour', widget: 'colour' }],
              },
            ],
          },
          // 6: an optional part.
          {
            type: 'optional',
            path: '/icon',
            label: 'Show an icon',
            template: { item: 'minecraft:emerald' },
            items: [
              { type: 'field', path: '/item', label: 'Item', widget: 'thing', registry: 'item' },
            ],
          },
          {
            type: 'group',
            label: 'Picture',
            items: [
              {
                type: 'field',
                path: '/texture',
                label: 'Texture',
                widget: 'texture',
                folder: 'item',
              },
            ],
          },
        ],
      },
    ],
  },
];

const studioSections: StudioSectionContribution[] = [
  {
    id: 'sample.greetings.on-blocks',
    kind: 'msm:block',
    title: 'Greeting when placed',
    where: 'meta',
    items: [{ type: 'field', path: '/greet', label: 'Greet the player', widget: 'toggle' }],
  },
  {
    id: 'sample.greetings.coded-section',
    kind: GREETING,
    title: 'Preview',
    view: 'sample.greetings.section',
  },
];

const board = (rows: number): ViewNode => ({
  type: 'Column',
  children: [
    { type: 'Heading', text: 'Greetings', level: 1 },
    { type: 'Notice', text: 'Choose one to edit.', tone: 'muted' },
    {
      type: 'Row',
      align: 'spread',
      children: [
        { type: 'Button', id: 'add', label: 'Add a greeting', tone: 'accent' },
        { type: 'Toggle', id: 'loud', label: 'Loud', value: false },
        { type: 'TextField', id: 'filter', label: 'Find', value: '', placeholder: 'hello' },
        {
          type: 'NumberField',
          id: 'count',
          label: 'How many',
          value: null,
          integer: true,
          unit: 'times',
        },
        { type: 'Slider', id: 'volume', label: 'Volume', value: 50, min: 0, max: 100 },
        {
          type: 'Select',
          id: 'who',
          label: 'Who',
          value: 'all',
          choices: [{ value: 'all', label: 'Everyone' }],
        },
        { type: 'ColourField', id: 'colour', label: 'Colour', value: '#ffaa00' },
        { type: 'ThingPicker', id: 'item', label: 'Item', value: null, registry: 'item' },
        { type: 'TexturePicker', id: 'texture', label: 'Texture', value: null, folder: 'item' },
      ],
    },
    {
      type: 'List',
      id: 'list',
      rows: Array.from({ length: rows }, (_, index) => ({
        key: `g${index}`,
        label: `Greeting ${index}`,
      })),
      empty: 'No greetings yet.',
    },
    {
      type: 'Table',
      id: 'table',
      columns: [
        { key: 'id', label: 'Greeting' },
        { key: 'count', label: 'Said', align: 'end' },
      ],
      rows: [{ key: 'g0', cells: { id: 'sample:hello', count: 3 } }],
    },
    {
      type: 'Tabs',
      id: 'tabs',
      tabs: [
        {
          key: 'look',
          label: 'Look',
          children: [
            { type: 'Canvas', id: 'canvas', width: 256, height: 128, alt: 'The greeting in chat' },
          ],
        },
        { key: 'live', label: 'Live', children: [{ type: 'LiveView', elementId: 'sample:hello' }] },
      ],
    },
    {
      type: 'Picture',
      source: { file: 'pictures/wave.png' },
      alt: 'A waving hand',
      pixelated: true,
    },
    { type: 'Section', title: 'About', children: [{ type: 'Text', text: 'Made for the docs.' }] },
    {
      type: 'MoreOptions',
      children: [
        { type: 'Text', text: 'sample:greeting', code: true },
        { type: 'Link', href: 'https://example.com/greetings', text: 'Help' },
      ],
    },
  ],
});

const views: ViewContribution[] = [
  {
    id: 'sample.greetings.board',
    place: 'dialog',
    title: 'Greeting board',
    initialState: { rows: 3 },
    render: async ({ state, canvas }) => {
      const rows =
        typeof state === 'object' && state !== null && !Array.isArray(state)
          ? Number(state.rows)
          : 0;
      const surface = await canvas('canvas');
      surface.getContext('2d');
      return board(rows);
    },
    onEvent: ({ nodeId, values }, context: PluginContext) => {
      if (nodeId !== 'add') return undefined;
      return {
        changeset: addGreeting(String(values.filter ?? context.text('Hello'))),
        close: true,
      };
    },
  },
  {
    id: 'sample.greetings.section',
    place: 'section',
    title: 'Preview',
    render: ({ element }) => ({ type: 'Text', text: JSON.stringify(element?.data ?? null) }),
  },
  {
    id: 'sample.greetings.studio',
    place: 'studio',
    kind: 'sample:farewell',
    title: 'Farewell',
    render: () => board(0),
  },
];

const liveViews: LiveViewContribution[] = [
  { kind: GREETING, mode: 'fromFiles' },
  {
    kind: 'sample:banner',
    mode: 'canvas',
    width: 512,
    height: 256,
    draw: ({ element, time }, canvas) => {
      canvas.getContext('2d');
      void element;
      void time;
    },
  },
  { kind: 'sample:farewell', mode: 'view', view: 'sample.greetings.section' },
  {
    kind: 'sample:settings',
    mode: 'none',
    reason: 'Players never see this; it only sets things up.',
  },
];

const fixes: FixContribution[] = [
  {
    code: 'sample.empty-message',
    sentence: 'This greeting says nothing.',
    button: 'Say hello',
    fix: (problem) =>
      problem.elementId === undefined
        ? null
        : {
            title: 'Say hello',
            changes: [
              { op: 'set', elementId: problem.elementId, path: ['message'], value: 'Hello' },
            ],
          },
  },
];

const aiTools: AiToolContribution[] = [
  {
    name: 'count_greetings',
    description: 'Counts the greetings in the mod.',
    input: { type: 'object', properties: {}, additionalProperties: false },
    run: async (_input, context) => ({
      data: (await context.project.list({ kinds: [GREETING] })).total,
    }),
  },
  {
    name: 'add_greeting',
    description: 'Adds a greeting with the given message.',
    input: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
    run: (input) => ({ changeset: addGreeting(String((input as { message?: unknown }).message)) }),
  },
];

const colours = {
  bg: '#fdf6e3',
  panel: '#ffffff',
  border: '#d6cfbf',
  text: '#1f1b14',
  muted: '#6b6256',
  accent: '#8a4b00',
  error: '#b3261e',
  warning: '#7a5200',
} as const;

const themes: ThemeContribution[] = [
  {
    id: 'sample.greetings.sunset',
    name: 'Sunset',
    light: colours,
    dark: { ...colours, bg: '#1f1b14', panel: '#2a251c', text: '#f4ecd8', muted: '#b3a993' },
  },
];

const tryItTools: TryItToolContribution[] = [
  {
    id: 'sample.greetings.wave',
    name: 'Wave',
    picture: 'pictures/wave.png',
    use: (hit) => [
      { type: 'say', text: 'Hello there!' },
      ...(hit.block === undefined
        ? []
        : [
            {
              type: 'place_block' as const,
              block: 'minecraft:torch',
              x: hit.block.x,
              y: hit.block.y + 1,
              z: hit.block.z,
            },
          ]),
      { type: 'run_function', function: 'sample:greet_hello' },
      { type: 'summon', entity: 'minecraft:allay', ...hit.player },
      { type: 'lightning', x: 0, y: 64, z: 0 },
      { type: 'break_block', x: 0, y: 63, z: 0, drop: false },
    ],
  },
];

const exportSteps: ExportStepContribution[] = [
  {
    id: 'sample.greetings.credits',
    kinds: [GREETING],
    step: ({ files, ownFiles }) => ({
      add: [
        {
          path: 'data/sample/function/credits.mcfunction',
          contents: new TextEncoder().encode(
            `say ${files.length} files, ${ownFiles.length} mine\n`,
          ),
          layer: 'datapack',
          language: 'mcfunction',
        },
      ],
      problems: [],
    }),
  },
];

const hooks: HookContribution[] = [
  { id: 'sample.greetings.on-open', on: 'opened', run: () => undefined },
  {
    id: 'sample.greetings.watch',
    on: 'elementChanged',
    kinds: [GREETING],
    run: (event) =>
      event.hook === 'elementChanged' && event.elementIds.length > 3
        ? { suggestions: [{ sentence: 'add a farewell too.', changeset: addGreeting('Bye') }] }
        : undefined,
  },
  {
    id: 'sample.greetings.before-export',
    on: 'beforeExport',
    run: () => ({
      problems: [
        { severity: 'warning', code: 'sample.no-farewell', message: 'There is no farewell.' },
      ],
    }),
  },
];

const text: PluginLocale[] = [
  { language: 'de', strings: { 'Add a greeting': 'Gruß hinzufügen', Hello: 'Hallo' } },
];

/** The example plugin: every app point once, beside a content point. */
export const appExamplePlugin = definePlugin({
  id: 'sample.greetings',
  apiVersion: '^1.31.0',
  contributes: {
    elementKinds: [
      { id: GREETING, schema: '::sample::Greeting', folder: 'greeting', lower: () => [] },
    ],
    commands,
    shortcuts,
    homeRows,
    settingsPages,
    studioLayouts,
    studioSections,
    views,
    liveViews,
    fixes,
    aiTools,
    themes,
    tryItTools,
    exportSteps,
    hooks,
    text,
  },
});
