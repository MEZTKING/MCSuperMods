/**
 * The app points `tools/new-plugin --external --with <points>` can scaffold (ADR 0137 D2, B860):
 * for each point one commented example in the plugin and one test in the kit's test host, and
 * the smallest manifest that holds them (capabilities, `experimental`, permissions, `viewKit`,
 * `data`, `locales`).
 *
 * Only erasable TypeScript syntax and `node:` imports are allowed here: the tool runs with
 * plain `node`, so the lists below are copied from `@msm/plugin-api` (`APP_POINT_NAMES`,
 * `PLUGIN_PERMISSION_CODES`), and a test keeps them in step.
 */
import { NewPluginError } from './names.ts';

/** The fifteen app points, in the order of `APP_POINT_NAMES`. */
export const SCAFFOLD_POINTS = [
  'commands',
  'shortcuts',
  'homeRows',
  'settingsPages',
  'studioLayouts',
  'studioSections',
  'views',
  'liveViews',
  'fixes',
  'aiTools',
  'themes',
  'tryItTools',
  'exportSteps',
  'hooks',
  'text',
] as const;

/** One app point. */
export type ScaffoldPoint = (typeof SCAFFOLD_POINTS)[number];

/** The permissions in the order of `PLUGIN_PERMISSION_CODES`. */
export const PERMISSION_ORDER = [
  'project:read',
  'assets:read',
  'project:write',
  'network',
  'files:pick',
  'clipboard:write',
  'storage',
  'ai:tools',
  'game:hooks',
] as const;

/** The points kept in `data.json` (Tier 1 data the app reads before any code runs). */
export const DATA_POINTS: readonly ScaffoldPoint[] = ['shortcuts', 'homeRows', 'themes'];

/**
 * The permission each point's example needs: a changeset (`project:write`), the AI helper
 * (`ai:tools`) or the export (`game:hooks`). The other examples need none.
 */
export const POINT_EXAMPLE_PERMISSIONS: Readonly<Partial<Record<ScaffoldPoint, string>>> = {
  commands: 'project:write',
  fixes: 'project:write',
  aiTools: 'ai:tools',
  exportSteps: 'game:hooks',
};

/**
 * Reads `--with`: point names separated by commas, or `all`.
 *
 * @throws {@link NewPluginError} for an empty list or an unknown name.
 */
export function parsePoints(text: string): ScaffoldPoint[] {
  const names = text
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  if (names.length === 0) throw new NewPluginError('--with needs at least one point, or all.');
  if (names.includes('all')) return [...SCAFFOLD_POINTS];
  const known = new Set<string>(SCAFFOLD_POINTS);
  const unknown = names.filter((name) => !known.has(name));
  if (unknown.length > 0) {
    throw new NewPluginError(
      `Unknown point ${unknown.map((name) => JSON.stringify(name)).join(', ')}: choose from ${SCAFFOLD_POINTS.join(', ')}, or all.`,
    );
  }
  return SCAFFOLD_POINTS.filter((point) => names.includes(point));
}

/** What a scaffold with app points holds. */
export interface ScaffoldPlan {
  /** The points chosen. */
  chosen: ScaffoldPoint[];
  /**
   * Every app point in the plugin, in order: the chosen ones, `commands` for `shortcuts` (a
   * key runs a command of the plugin's own) and `liveViews` always (the own kind's live view,
   * the rule "everything visible live").
   */
  points: ScaffoldPoint[];
  /** The content points: the kind and template, an example for `homeRows`, a validator for `fixes`. */
  content: string[];
  /** The permissions, in order: only those the examples need. */
  permissions: string[];
}

/** Works out the plugin a choice of points gives. */
export function planScaffold(chosen: readonly ScaffoldPoint[]): ScaffoldPlan {
  const wanted = new Set<ScaffoldPoint>(chosen);
  if (wanted.has('shortcuts')) wanted.add('commands');
  wanted.add('liveViews');
  const points = SCAFFOLD_POINTS.filter((point) => wanted.has(point));
  const content = ['elementKinds', 'elementTemplates'];
  if (wanted.has('homeRows')) content.push('examples');
  if (wanted.has('fixes')) content.push('validators');
  const needed = new Set(points.flatMap((point) => POINT_EXAMPLE_PERMISSIONS[point] ?? []));
  return {
    chosen: SCAFFOLD_POINTS.filter((point) => chosen.includes(point)),
    points,
    content,
    permissions: PERMISSION_ORDER.filter((permission) => needed.has(permission)),
  };
}

/** The names a point's code and test use. */
export interface PointNames {
  /** The plugin id and namespace, e.g. `greetings`. */
  name: string;
  /** The display name, e.g. `Greetings`. */
  title: string;
}

/** A point's module under `src/points/`. */
export interface PointModule {
  /** The file, relative to the project. */
  path: string;
  /** What `src/index.ts` imports from it and puts in `contributes`. */
  exports: string[];
  /** The source. */
  source: string;
}

/** A point's test: what it imports and the `it` block. */
export interface PointTest {
  /** Named imports, by module path relative to `test/`. */
  imports: Record<string, string[]>;
  /** The `it(…)` block, indented by two spaces. */
  body: string;
}

/** The example of a code point (`undefined` for the points of `data.json` and `text`). */
export function pointModule(point: ScaffoldPoint, names: PointNames): PointModule | undefined {
  const { name, title } = names;
  switch (point) {
    case 'commands':
      return {
        path: 'src/points/commands.ts',
        exports: ['commands'],
        source: `/**
 * Commands (app point \`commands\`): what people run from the command palette, the toolbar's More
 * menu, a menu or a thing's own menu. \`run\` gets a \`CommandContext\` and returns a changeset
 * (applied as one undo step, permission \`project:write\`), one of the plugin's dialogs to open
 * (\`{ openView: '<view id>' }\`), or nothing.
 */
import type { Command, ResourceLocation } from '@msm/plugin-api';
import { DEFAULT_TEXT, EXAMPLE_KIND } from '../example';

const isId = (id: string | undefined): id is ResourceLocation => id?.includes(':') === true;

export const commands: Command[] = [
  {
    id: '${name}.reset-text',
    title: 'Reset the text',
    description: 'Puts the first text back in the example that is open.',
    // More words search finds it by.
    words: ['default text'],
    // In the palette, and in the menu of every element of the kind (\`kinds\`).
    placement: ['palette', 'element-menu'],
    kinds: [EXAMPLE_KIND],
    run: (context) => {
      // From an element's menu \`elementId\` is set; from the palette, take the one open.
      const id = context?.elementId ?? context?.selection?.openElementId;
      if (!isId(id)) return undefined;
      return {
        changeset: {
          title: 'Reset the text',
          changes: [{ op: 'set', elementId: id, path: ['text'], value: DEFAULT_TEXT }],
        },
      };
    },
  },
];
`,
      };
    case 'settingsPages':
      return {
        path: 'src/points/settings-pages.ts',
        exports: ['settingsPages'],
        source: `/**
 * Settings pages (app point \`settingsPages\`): a page under Settings > Plugins. The app draws
 * it from the fields, keeps the values and hands them to every call as \`context.settings\`
 * (\`context.settings.greeting\` here).
 */
import type { SettingsPage } from '@msm/plugin-api';

export const settingsPages: SettingsPage[] = [
  {
    id: '${name}.settings',
    title: '${title}',
    sentence: 'How a new example starts.',
    fields: [
      { key: 'greeting', label: 'Greeting', type: 'string', default: 'Hello', maxLength: 40 },
    ],
  },
];
`,
      };
    case 'studioLayouts':
      return {
        path: 'src/points/studio-layouts.ts',
        exports: ['studioLayouts'],
        source: `/**
 * Studio layouts (app point \`studioLayouts\`): the Studio of a kind of the plugin's own, from
 * data. Each item's \`path\` points into the element's data; the app draws the fields, keeps
 * undo and checks the values against the kind's mcdoc type.
 */
import type { StudioLayout } from '@msm/plugin-api';
import { EXAMPLE_KIND } from '../example';

export const studioLayouts: StudioLayout[] = [
  {
    kind: EXAMPLE_KIND,
    sections: [
      {
        id: 'words',
        title: 'What it says',
        help: 'The text of the language key.',
        items: [{ type: 'field', path: '/text', label: 'Text', widget: 'text' }],
      },
    ],
  },
];
`,
      };
    case 'studioSections':
      return {
        path: 'src/points/studio-sections.ts',
        exports: ['studioSections'],
        source: `/**
 * Studio sections (app point \`studioSections\`): a section added to the Studio of a built-in
 * kind. With \`where: 'meta'\` its values live in the plugin's own bag on the element
 * (\`element.meta.plugins['${name}']\`), never in the element's data.
 */
import type { StudioSectionContribution } from '@msm/plugin-api';

export const studioSections: StudioSectionContribution[] = [
  {
    id: '${name}.on-items',
    kind: 'msm:item',
    title: '${title}',
    help: 'Notes the plugin keeps on this item.',
    where: 'meta',
    items: [{ type: 'field', path: '/featured', label: 'Featured', widget: 'toggle' }],
  },
];
`,
      };
    case 'views':
      return {
        path: 'src/points/views.ts',
        exports: ['views'],
        source: `/**
 * Views (app point \`views\`): screens the app draws from the view kit (\`viewKit: 1\` in the
 * manifest). \`render\` returns a tree of plain data; the app holds the field values and sends
 * \`onEvent\` each click or change, then renders again. Places: \`panel\` (here), \`dialog\`
 * (opened by a command), \`studio\`, \`section\` and \`liveView\`.
 */
import type { Json, ViewContribution } from '@msm/plugin-api';

const countOf = (state: Json): number => (typeof state === 'number' ? state : 0);

export const views: ViewContribution[] = [
  {
    id: '${name}.counter',
    place: 'panel',
    title: 'Counter',
    // The view's own state: a number here, held by the app between renders.
    initialState: 0,
    render: ({ state }) => ({
      type: 'Column',
      children: [
        { type: 'Text', text: 'Clicked ' + countOf(state) + ' times' },
        { type: 'Button', id: 'click', label: 'Click me' },
      ],
    }),
    onEvent: ({ nodeId, state }) =>
      nodeId === 'click' ? { state: countOf(state) + 1 } : undefined,
  },
];
`,
      };
    case 'liveViews':
      return {
        path: 'src/points/live-views.ts',
        exports: ['liveViews'],
        source: `/**
 * Live views (app point \`liveViews\`): how each kind of the plugin's own is seen while it is
 * edited ("everything visible live", ADR 0137 D12). \`fromFiles\` lets the app draw the lowered
 * files; the other modes are \`view\` (one of the plugin's views with place \`liveView\`),
 * \`canvas\` (the plugin draws) and \`none\` with a reason, for a kind nobody can see or hear.
 */
import type { LiveViewContribution } from '@msm/plugin-api';
import { EXAMPLE_KIND } from '../example';

export const liveViews: LiveViewContribution[] = [{ kind: EXAMPLE_KIND, mode: 'fromFiles' }];
`,
      };
    case 'fixes':
      return {
        path: 'src/points/fixes.ts',
        exports: ['fixes'],
        source: `/**
 * Fixes (app point \`fixes\`): Things to fix shows the plugin's own sentence and button for a
 * problem code of its own (\`EMPTY_TEXT\`, reported by the validator in \`../example\`), and the
 * fix returns a changeset (\`project:write\`), applied when the user presses the button.
 */
import type { FixContribution } from '@msm/plugin-api';
import { DEFAULT_TEXT, EMPTY_TEXT } from '../example';

export const fixes: FixContribution[] = [
  {
    code: EMPTY_TEXT,
    sentence: 'This example has no text.',
    button: 'Write ' + DEFAULT_TEXT,
    fix: (problem) =>
      problem.elementId === undefined
        ? null
        : {
            title: 'Write the text',
            changes: [{ op: 'set', elementId: problem.elementId, path: ['text'], value: DEFAULT_TEXT }],
          },
  },
];
`,
      };
    case 'aiTools':
      return {
        path: 'src/points/ai-tools.ts',
        exports: ['aiTools'],
        source: `/**
 * AI helper tools (app point \`aiTools\`, permission \`ai:tools\`): skills the AI helper may use,
 * offered as \`plugin_<id>_<name>\`. The app checks the input against \`input\` (a small JSON
 * schema) first. A tool returns \`{ data }\` for the helper to read, or \`{ changeset }\`
 * (\`project:write\`), which the person sees as a card before it is applied.
 */
import type { AiToolContribution } from '@msm/plugin-api';

export const aiTools: AiToolContribution[] = [
  {
    name: 'greeting_for',
    description: 'Writes a short greeting for a player name, to use as an example text.',
    input: {
      type: 'object',
      properties: { player: { type: 'string' } },
      required: ['player'],
      additionalProperties: false,
    },
    run: (input) => {
      const player =
        typeof input === 'object' && input !== null && !Array.isArray(input) && typeof input.player === 'string'
          ? input.player
          : 'there';
      return { data: 'Hello, ' + player + '!' };
    },
  },
];
`,
      };
    case 'tryItTools':
      return {
        path: 'src/points/try-it.ts',
        exports: ['tryItTools'],
        source: `/**
 * Try it tools (app point \`tryItTools\`): a button on the strip of Try it, the app's preview
 * world. \`use\` gets where the player stands and what they aim at, and returns at most 64
 * actions: place or break a block, summon, run a function, lightning or a chat line.
 */
import type { TryItAction, TryItToolContribution } from '@msm/plugin-api';

export const tryItTools: TryItToolContribution[] = [
  {
    id: '${name}.torch',
    name: 'Hello torch',
    use: (hit) => {
      const actions: TryItAction[] = [{ type: 'say', text: 'Hello!' }];
      if (hit.block !== undefined) {
        actions.push({ type: 'place_block', block: 'minecraft:torch', x: hit.block.x, y: hit.block.y + 1, z: hit.block.z });
      }
      return actions;
    },
  },
];
`,
      };
    case 'exportSteps':
      return {
        path: 'src/points/export-steps.ts',
        exports: ['exportSteps'],
        source: `/**
 * Export steps (app point \`exportSteps\`, permission \`game:hooks\`): a step between lowering and
 * the validation gate. It sees every file and the paths its own kinds made (\`ownFiles\`), and
 * may add files, replace its own or report problems; anything else refuses the whole step.
 */
import type { ExportStepContribution, OutputFile } from '@msm/plugin-api';
import { EXAMPLE_KIND } from '../example';

/** Gives every English language file of the plugin's own a British twin, \`en_gb.json\`. */
export const exportSteps: ExportStepContribution[] = [
  {
    id: '${name}.british',
    kinds: [EXAMPLE_KIND],
    step: ({ files, ownFiles }) => {
      const taken = new Set(files.map((file) => file.path));
      const add: OutputFile[] = [];
      for (const file of files) {
        if (!ownFiles.includes(file.path) || !file.path.endsWith('/en_us.json')) continue;
        const path = file.path.replace(/en_us\\.json$/, 'en_gb.json');
        if (taken.has(path) || file.contents instanceof Uint8Array) continue;
        add.push({ ...file, path });
      }
      return { add };
    },
  },
];
`,
      };
    case 'hooks':
      return {
        path: 'src/points/hooks.ts',
        exports: ['hooks'],
        source: `/**
 * Hooks (app point \`hooks\`): told when the mod is opened, saved or changed (no permission), or
 * exported or played (\`game:hooks\`). A hook is not a user action: it may return problems (for
 * \`beforeExport\` and \`beforePlay\`) or suggestions with a changeset (\`project:write\`) that the
 * user accepts in Things to fix, but it never changes the mod itself.
 */
import type { HookContribution } from '@msm/plugin-api';
import { EXAMPLE_KIND } from '../example';

/** How many times examples changed since the plugin started. */
export let changes = 0;

export const hooks: HookContribution[] = [
  {
    id: '${name}.count-changes',
    on: 'elementChanged',
    // \`elementChanged\` names the kinds it watches.
    kinds: [EXAMPLE_KIND],
    run: (event) => {
      if (event.hook === 'elementChanged') changes += event.elementIds.length;
      return undefined;
    },
  },
];
`,
      };
    default:
      return undefined;
  }
}

/** The `data.json` entries of a Tier 1 point. */
export function pointData(point: ScaffoldPoint, names: PointNames): unknown {
  const { name, title } = names;
  switch (point) {
    case 'shortcuts':
      return [{ command: `${name}.reset-text`, keys: `Mod+Alt+${name.charAt(0).toUpperCase()}` }];
    case 'homeRows':
      return [
        {
          title,
          cards: [
            {
              title: 'Hello example',
              sentence: 'A finished example to start from.',
              opens: { type: 'example', id: `${name}-hello` },
            },
          ],
        },
      ];
    case 'themes':
      return [
        {
          id: `${name}.dusk`,
          name: `${title} dusk`,
          light: {
            accent: '#2f5fa8',
            bg: '#f4f6fb',
            border: '#c9d0de',
            error: '#b3261e',
            muted: '#55607a',
            panel: '#ffffff',
            text: '#141a26',
            warning: '#7a5200',
          },
          dark: {
            accent: '#8ab4ff',
            bg: '#12151d',
            border: '#2e3647',
            error: '#ff8a80',
            muted: '#a3adc2',
            panel: '#1b2030',
            text: '#e8ecf5',
            warning: '#ffd27a',
          },
        },
      ];
    default:
      return undefined;
  }
}

/** The German words of `locales/de.json`, keyed by the English text. */
export const GERMAN_WORDS: Readonly<Record<string, string>> = {
  Hello: 'Hallo',
  'Reset the text': 'Den Text zurücksetzen',
};

/** The test of a point. */
export function pointTest(point: ScaffoldPoint, names: PointNames): PointTest {
  const { name } = names;
  switch (point) {
    case 'commands':
      return {
        imports: {},
        body: `  it('commands: resets the text of the example whose menu it is run from', async () => {
    const result = await host().runCommand('${name}.reset-text', { elementId: 'demo:greeting' });
    expect(result).toEqual({
      changeset: {
        title: 'Reset the text',
        changes: [{ op: 'set', elementId: 'demo:greeting', path: ['text'], value: 'Hello' }],
      },
    });
    // Without project:write the app refuses the changeset.
    await expect(
      host({ permissions: [] }).runCommand('${name}.reset-text', { elementId: 'demo:greeting' }),
    ).rejects.toMatchObject({ code: 'plugin.permission-denied' });
  });
`,
      };
    case 'shortcuts':
      return {
        imports: {},
        body: `  it('shortcuts: a key for one of its own commands, never a key of the app', () => {
    const commandIds = (plugin.contributes.commands ?? []).map((command) => command.id);
    for (const shortcut of data.shortcuts) {
      expect(commandIds).toContain(shortcut.command);
      expect(shortcut.keys).toMatch(/^(Mod|Alt)\\+/);
    }
  });
`,
      };
    case 'homeRows':
      return {
        imports: {},
        body: `  it('homeRows: a Home row whose cards open its own example', () => {
    const exampleIds = (plugin.contributes.examples ?? []).map((example) => example.id);
    for (const card of data.homeRows.flatMap((row) => row.cards)) {
      expect(card.opens.type).toBe('example');
      expect(exampleIds).toContain(card.opens.id);
    }
  });
`,
      };
    case 'settingsPages':
      return {
        imports: {},
        body: `  it('settingsPages: one page, whose values reach every call as context.settings', async () => {
    const description = await host().ready;
    const [page] = description.contributes.settingsPages ?? [];
    expect(page?.data.fields).toEqual([
      { key: 'greeting', label: 'Greeting', type: 'string', default: 'Hello', maxLength: 40 },
    ]);
  });
`,
      };
    case 'studioLayouts':
      return {
        imports: {},
        body: `  it('studioLayouts: the Studio of its own kind', async () => {
    const description = await host().ready;
    expect(description.contributes.studioLayouts?.map((entry) => entry.data.kind)).toEqual([
      EXAMPLE_KIND,
    ]);
  });
`,
      };
    case 'studioSections':
      return {
        imports: {},
        body: `  it('studioSections: a section on items, kept in its own bag', async () => {
    const description = await host().ready;
    expect(description.contributes.studioSections?.[0]?.data).toMatchObject({
      kind: 'msm:item',
      where: 'meta',
    });
  });
`,
      };
    case 'views':
      return {
        imports: {},
        body: `  it('views: the counter panel counts the clicks', async () => {
    const test = host();
    expect(JSON.stringify(await test.render('${name}.counter', { place: 'panel' }))).toContain(
      'Clicked 0 times',
    );
    const { tree } = await test.send({ nodeId: 'click', type: 'click' });
    expect(JSON.stringify(tree)).toContain('Clicked 1 times');
  });
`,
      };
    case 'liveViews':
      return {
        imports: {},
        body: `  it('liveViews: its kind is seen live from the lowered files', () => {
    expect(plugin.contributes.liveViews).toEqual([{ kind: EXAMPLE_KIND, mode: 'fromFiles' }]);
  });
`,
      };
    case 'fixes':
      return {
        imports: { '../src/example': ['EMPTY_TEXT'] },
        body: `  it('fixes: writes the text of an example that has none', async () => {
    const fix = await host().runFix(EMPTY_TEXT, {
      severity: 'warning',
      code: EMPTY_TEXT,
      message: 'No text.',
      elementId: 'demo:greeting',
      path: '/text',
    });
    expect(fix?.changes).toEqual([
      { op: 'set', elementId: 'demo:greeting', path: ['text'], value: 'Hello' },
    ]);
  });
`,
      };
    case 'aiTools':
      return {
        imports: {},
        body: `  it('aiTools: writes a greeting for the AI helper, only with ai:tools', async () => {
    expect(await host().runTool('greeting_for', { player: 'Ann' })).toEqual({ data: 'Hello, Ann!' });
    await expect(
      host({ permissions: [] }).runTool('greeting_for', { player: 'Ann' }),
    ).rejects.toMatchObject({ code: 'plugin.permission-denied' });
  });
`,
      };
    case 'themes':
      return {
        imports: { '@msm/plugin-api': ['THEME_TOKEN_NAMES'] },
        body: `  it('themes: one look with every colour, light and dark', () => {
    const [theme] = data.themes;
    expect(Object.keys(theme?.light ?? {}).sort()).toEqual([...THEME_TOKEN_NAMES].sort());
    expect(Object.keys(theme?.dark ?? {}).sort()).toEqual([...THEME_TOKEN_NAMES].sort());
  });
`,
      };
    case 'tryItTools':
      return {
        imports: {},
        body: `  it('tryItTools: says hello and puts a torch on the block aimed at', async () => {
    const actions = await host().useTryItTool('${name}.torch', {
      player: { x: 0, y: 64, z: 0 },
      block: { x: 2, y: 63, z: 1, id: 'minecraft:stone', face: 'up' },
    });
    expect(actions).toEqual([
      { type: 'say', text: 'Hello!' },
      { type: 'place_block', block: 'minecraft:torch', x: 2, y: 64, z: 1 },
    ]);
  });
`,
      };
    case 'exportSteps':
      return {
        imports: {},
        body: `  it('exportSteps: adds en_gb.json beside its own en_us.json (game:hooks)', async () => {
    const own = lowerExample(element, TARGET);
    const result = await host().runExportStep('${name}.british', {
      files: own,
      ownFiles: own.map((file) => file.path),
      target: TARGET,
      exporterId: 'vanilla-packs',
    });
    expect(result.add?.map((file) => file.path)).toEqual(['assets/demo/lang/en_gb.json']);
  });
`,
      };
    case 'hooks':
      return {
        imports: { '../src/points/hooks': ['changes'] },
        body: `  it('hooks: counts the changed examples', async () => {
    const before = changes;
    await host().fire({ hook: 'elementChanged', elementIds: ['demo:greeting'] });
    expect(changes).toBe(before + 1);
  });
`,
      };
    case 'text':
      return {
        imports: {},
        body: `  it('text: its words in German, keyed by the English text', () => {
    expect(german).toMatchObject({ Hello: 'Hallo' });
    for (const word of Object.values(german)) expect(word.trim()).not.toBe('');
  });
`,
      };
  }
}
