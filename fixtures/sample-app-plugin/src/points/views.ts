/**
 * Views (app point `views`): screens the app draws from the view kit. `render` returns a tree
 * of plain data; the app holds the field values and sends `onEvent` a click or a change. The
 * board uses `project:read` (the welcomes), `assets:read` (the welcome picture's bytes) and
 * `storage` (how many times the mod was saved, counted by `hooks.ts`).
 */
import type { Json, PluginContext, ViewContribution, ViewNode } from '@msm/plugin-api';
import { addWelcome, PLUGIN_ID, readWelcome, WELCOME_KIND } from '../welcome';
import { SAVES_KEY } from './hooks';

/** Where the board looks for the welcome picture, in the mod's first namespace. */
export const PICTURE_PATH = 'textures/gui/welcome.png';

/** The board's lines: the saves, the picture and the welcomes, filtered by `filter`. */
async function boardTree(context: PluginContext, filter: string): Promise<ViewNode> {
  const saved = await context.storage.get(SAVES_KEY, 'project');
  const info = await context.project.info();
  const namespace = info.namespaces[0];
  const picture =
    namespace === undefined ? null : await context.assets.read(namespace, PICTURE_PATH);
  const page = await context.project.list({ kinds: [WELCOME_KIND], limit: 100 });
  const welcomes = await context.project.get(page.items.map((item) => item.id));
  const rows = welcomes
    .filter((element) => filter === '' || element.id.includes(filter))
    .map((element) => ({
      key: element.id,
      label: readWelcome(element.data).title || element.id,
      detail: element.id,
    }));
  // The items marked "Name it on the board" in their Studio (the section in studio.ts).
  const items = await context.project.list({ kinds: ['msm:item'], limit: 100 });
  const named = (await context.project.get(items.items.map((item) => item.id))).filter(
    (element) => element.meta.plugins?.[PLUGIN_ID]?.mention === true,
  );
  return {
    type: 'Column',
    children: [
      { type: 'Heading', text: context.text('Welcome board'), level: 1 },
      {
        type: 'Notice',
        tone: 'muted',
        text: context.text('Saved {count} times', { count: typeof saved === 'number' ? saved : 0 }),
      },
      ...(picture === null
        ? []
        : [
            {
              type: 'Text' as const,
              text: context.text('The welcome picture is {bytes} bytes.', {
                bytes: picture.length,
              }),
            },
          ]),
      { type: 'TextField', id: 'filter', label: 'Find', value: filter, placeholder: 'rules' },
      { type: 'List', id: 'welcomes', rows, empty: 'No welcomes yet.' },
      ...(named.length === 0
        ? []
        : [
            {
              type: 'Text' as const,
              text: `On the board: ${named.map((element) => element.id).join(', ')}`,
            },
          ]),
      { type: 'Button', id: 'add', label: context.text('Add a welcome'), tone: 'accent' },
    ],
  };
}

const filterOf = (values: Readonly<Record<string, Json>>): string =>
  typeof values.filter === 'string' ? values.filter : '';

export const views: ViewContribution[] = [
  {
    id: 'sample.welcome.board',
    place: 'dialog',
    title: 'Welcome board',
    render: ({ values }, context) => boardTree(context, filterOf(values)),
    onEvent: async ({ nodeId }, context) => {
      if (nodeId !== 'add') return undefined;
      const info = await context.project.info();
      return {
        changeset: addWelcome(info.namespaces[0] ?? 'my_mod', 'welcome', {
          title: `${context.text('Welcome')}!`,
          lines: [],
        }),
        close: true,
      };
    },
  },
  {
    // The live view of a welcome (live-views.ts): the chat as players will read it.
    id: 'sample.welcome.chat',
    place: 'liveView',
    title: 'In the chat',
    render: ({ element }) => {
      const welcome = readWelcome(element?.data);
      return {
        type: 'Column',
        gap: 'small',
        children: [
          { type: 'Heading', text: welcome.title === '' ? ' ' : welcome.title, level: 3 },
          ...welcome.lines.map((line) => ({ type: 'Text' as const, text: line })),
        ],
      };
    },
  },
];
