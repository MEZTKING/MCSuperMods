/**
 * Commands (app point `commands`): what people run from the palette, the toolbar's More menu,
 * a menu or a thing's own menu. `run` gets a `PluginContext` and returns a changeset (applied as
 * one undo step), a view to open, or nothing. Four of the plugin's permissions are used here:
 * `project:read`, `project:write`, `network`, `files:pick` and `clipboard:write`.
 */
import type { Command, CommandContext, ResourceLocation } from '@msm/plugin-api';
import { addWelcome, readWelcome, WELCOME_KIND, welcomeCommands } from '../welcome';

/** The ideas fetched this session, newest last; dev mode keeps them across a restart (`devState`). */
export const ideas: string[] = [];

/** The address of the idea service: its host is the one `network` names in the manifest. */
export const IDEA_URL = 'https://ideas.example.org/welcome.txt';

/** The first namespace of the open mod (`project:read`), for the new welcome's id. */
async function namespaceOf(context: CommandContext): Promise<string> {
  const info = await context.project.info();
  return info.namespaces[0] ?? 'my_mod';
}

const isId = (id: string): id is ResourceLocation => id.includes(':');

/** The open welcome, if the open thing is one. */
async function openWelcome(context: CommandContext) {
  const id = context.elementId ?? context.selection?.openElementId;
  // `elementId` is a plain string in the type; an element id always has its namespace.
  if (id === undefined || !isId(id)) return undefined;
  const [element] = await context.project.get([id]);
  return element?.kind === WELCOME_KIND ? element : undefined;
}

export const commands: Command[] = [
  {
    id: 'sample.welcome.add',
    title: 'Add a welcome',
    description: 'Adds a welcome every player reads when the world loads.',
    words: ['welcome message', 'join message', 'motd'],
    placement: ['palette', 'toolbar-more'],
    run: async (context) => {
      if (context === undefined) return undefined;
      // `context.settings` holds the values of the plugin's Settings page (settings-pages.ts).
      const colour = typeof context.settings.colour === 'string' ? context.settings.colour : 'gold';
      const word = typeof context.settings.word === 'string' ? context.settings.word : 'Welcome';
      return {
        changeset: addWelcome(await namespaceOf(context), 'welcome', {
          title: `${context.text(word)}!`,
          lines: [],
          colour,
        }),
      };
    },
  },
  {
    id: 'sample.welcome.open-board',
    title: 'Open the welcome board',
    placement: ['palette', 'menu:help'],
    run: () => ({ openView: 'sample.welcome.board' }),
  },
  {
    id: 'sample.welcome.copy',
    title: 'Copy the welcome text',
    placement: ['element-menu'],
    kinds: [WELCOME_KIND],
    run: async (context) => {
      if (context === undefined) return undefined;
      const element = await openWelcome(context);
      if (element === undefined) return undefined;
      // The clipboard can be written only while answering something the user did.
      await context.copyText(welcomeCommands(readWelcome(element.data)).join('\n'));
      return undefined;
    },
  },
  {
    id: 'sample.welcome.from-file',
    title: 'Lines from a text file…',
    description: 'Adds every line of a text file under the open welcome.',
    placement: ['palette'],
    run: async (context) => {
      if (context === undefined) return undefined;
      const element = await openWelcome(context);
      if (element === undefined) return undefined;
      // The app's own file dialog: the plugin gets only the chosen file's bytes.
      const file = await context.pickFile({ title: 'Choose a text file', extensions: ['txt'] });
      if (file === null) return undefined;
      const added = new TextDecoder()
        .decode(file.bytes)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '');
      const welcome = readWelcome(element.data);
      return {
        changeset: {
          title: 'Lines from a text file',
          changes: [
            {
              op: 'set',
              elementId: element.id,
              path: ['lines'],
              value: [...welcome.lines, ...added].map((text) => ({ text })),
            },
          ],
        },
      };
    },
  },
  {
    id: 'sample.welcome.idea',
    title: 'Get a welcome idea',
    description: 'Asks ideas.example.org for a line and adds it under the open welcome.',
    placement: ['palette'],
    run: async (context) => {
      if (context === undefined) return undefined;
      const element = await openWelcome(context);
      if (element === undefined) return undefined;
      // Only https: to the hosts the manifest names, through the app's broker.
      const answer = await context.fetch({ url: IDEA_URL });
      if (answer.status !== 200) return undefined;
      const idea = new TextDecoder().decode(answer.body).trim().slice(0, 200);
      if (idea === '') return undefined;
      ideas.push(idea);
      const welcome = readWelcome(element.data);
      return {
        changeset: {
          title: 'Add a welcome idea',
          changes: [
            {
              op: 'set',
              elementId: element.id,
              path: ['lines'],
              value: [...welcome.lines, idea].map((text) => ({ text })),
            },
          ],
        },
      };
    },
  },
];
