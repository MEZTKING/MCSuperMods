/**
 * The content part of the Welcome kit: the kind `sample:welcome`, its lowering, a template, an
 * example and a validator. These are the content points every plugin could use before the app
 * points (plugin API 1.0); the app points in `src/points/` build on them.
 */
import type {
  Changeset,
  Element,
  ElementKind,
  ElementTemplate,
  ExampleProject,
  Json,
  OutputFile,
  Problem,
  ProjectValidator,
  TargetFacts,
} from '@msm/plugin-api';

/** The plugin's id, as in `msm-plugin.json`. */
export const PLUGIN_ID = 'sample.welcome';

/** The kind id: the namespace is the plugin's own (`sample`), never `minecraft` or `msm`. */
export const WELCOME_KIND = 'sample:welcome';

/** The mcdoc type of the kind's data, exported to `dist/symbols.json` from `mcdoc/welcome.mcdoc`. */
export const WELCOME_SCHEMA = '::sample::welcome::Welcome';

/** The problem code of a welcome without a title; `src/points/fixes.ts` fixes it. */
export const NO_TITLE = 'sample.welcome.no-title';

/** The data of a `sample:welcome` element. */
export interface WelcomeData {
  /** The first line, in bold. */
  title: string;
  /** The lines under it. */
  lines: string[];
  /** A text colour name such as `gold`; white when absent. */
  colour?: string;
}

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads a welcome's data leniently: anything missing becomes empty. */
export function readWelcome(data: Json | undefined): WelcomeData {
  const object = isObject(data) ? data : {};
  const title = typeof object.title === 'string' ? object.title : '';
  const lines = Array.isArray(object.lines)
    ? object.lines.flatMap((line) =>
        isObject(line) && typeof line.text === 'string' ? [line.text] : [],
      )
    : [];
  const colour =
    typeof object.colour === 'string' && object.colour !== '' ? object.colour : undefined;
  return colour === undefined ? { title, lines } : { title, lines, colour };
}

/** A welcome as element data. */
export function welcomeData(welcome: WelcomeData): Json {
  return {
    title: welcome.title,
    lines: welcome.lines.map((text) => ({ text })),
    ...(welcome.colour === undefined ? {} : { colour: welcome.colour }),
  };
}

/** The changeset that adds one welcome: one undo step when the app applies it. */
export function addWelcome(namespace: string, name: string, welcome: WelcomeData): Changeset {
  return {
    title: 'Add a welcome',
    changes: [
      { op: 'add', id: `${namespace}:${name}`, kind: WELCOME_KIND, data: welcomeData(welcome) },
    ],
  };
}

/** The `tellraw` commands of a welcome: the title in bold, then each line. */
export function welcomeCommands(welcome: WelcomeData): string[] {
  const colour = welcome.colour === undefined ? '' : `, "color": ${JSON.stringify(welcome.colour)}`;
  return [
    `tellraw @a {"text": ${JSON.stringify(welcome.title)}, "bold": true${colour}}`,
    ...welcome.lines.map((line) => `tellraw @a {"text": ${JSON.stringify(line)}${colour}}`),
  ];
}

/** Splits `namespace:path`. */
export function splitId(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  return colon === -1
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
}

/**
 * Lowers a welcome to `data/<ns>/function/welcome_<path>.mcfunction` and an entry in the
 * `minecraft:load` function tag (declared `merge: 'tag'`, so several welcomes share the file).
 * Folder names come from the target, never from a version literal.
 */
export function lowerWelcome(element: Element, target: TargetFacts): OutputFile[] {
  const { namespace, path } = splitId(element.id);
  const functions = target.folders.data.function;
  return [
    {
      path: `data/${namespace}/${functions}/welcome_${path}.mcfunction`,
      contents: new TextEncoder().encode(
        `${welcomeCommands(readWelcome(element.data)).join('\n')}\n`,
      ),
      layer: 'datapack',
      language: 'mcfunction',
    },
    {
      path: `data/minecraft/${target.folders.data.tags}/${functions}/load.json`,
      contents: { values: [`${namespace}:welcome_${path}`] },
      layer: 'datapack',
      schema: 'tag:function',
      merge: 'tag',
    },
  ];
}

export const welcomeKind: ElementKind = {
  id: WELCOME_KIND,
  schema: WELCOME_SCHEMA,
  folder: 'welcome',
  defaultData: { title: 'Welcome!', lines: [] },
  lower: lowerWelcome,
};

export const welcomeTemplate: ElementTemplate = {
  id: 'sample-welcome',
  kind: WELCOME_KIND,
  title: 'Welcome message',
  description: 'A bold title and a line under it, shown to every player when the world loads.',
  category: 'Welcome kit',
  defaultName: 'welcome',
  data: ({ path }) =>
    welcomeData({ title: `Welcome to ${path}!`, lines: ['Have fun.'], colour: 'gold' }),
};

export const welcomeExample: ExampleProject = {
  id: 'sample-welcome-example',
  title: 'Welcome with rules',
  description: 'A welcome in aqua with three house rules under it.',
  kind: WELCOME_KIND,
  category: 'Welcome kit',
  tags: ['tellraw', 'load'],
  requiresKinds: [WELCOME_KIND],
  build: ({ namespace, projectName }) => ({
    elements: [
      {
        id: `${namespace}:rules`,
        kind: WELCOME_KIND,
        data: welcomeData({
          title: `Welcome to ${projectName}!`,
          lines: ['Be kind.', 'Build together.', 'Ask before you take.'],
          colour: 'aqua',
        }),
        notes: 'Lowers to a function of tellraw lines and an entry in the minecraft:load tag.',
        tags: ['sample'],
      },
    ],
    assets: [],
  }),
};

/** Reports a welcome without a title; Things to fix offers the plugin's fix for it. */
export const noTitleValidator: ProjectValidator = {
  id: 'sample.welcome-title',
  kinds: [WELCOME_KIND],
  validate: ({ elements }) => {
    const problems: Problem[] = [];
    for (const element of elements) {
      if (element.kind !== WELCOME_KIND) continue;
      if (readWelcome(element.data).title.trim() !== '') continue;
      problems.push({
        severity: 'warning',
        code: NO_TITLE,
        message: `The welcome ${element.id} has no title, so players see an empty bold line.`,
        elementId: element.id,
        path: '/title',
      });
    }
    return problems;
  },
};
