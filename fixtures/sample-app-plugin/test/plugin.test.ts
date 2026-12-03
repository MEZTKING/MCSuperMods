/**
 * The Welcome kit in the kit's test host (`createTestHost` from `@msm/plugin-kit`): one test for
 * each app point, run the way the app runs it (the manifest's permissions, the user action, the
 * deadlines), and the content points called directly.
 */
import { readFileSync } from 'node:fs';
import {
  type Element,
  type Json,
  type PluginManifest,
  type ResourceLocation,
  type TargetFacts,
  THEME_TOKEN_NAMES,
  validateManifest,
} from '@msm/plugin-api';
import { createTestHost, type TestHostOptions, testProject } from '@msm/plugin-kit';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';
import { IDEA_URL, ideas } from '../src/points/commands';
import { PICTURE_PATH } from '../src/points/views';
import { lowerWelcome, NO_TITLE, WELCOME_KIND } from '../src/welcome';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

const validation = validateManifest(read('msm-plugin.json'));
if (!validation.ok) throw new Error(JSON.stringify(validation.problems));
const manifest: PluginManifest = validation.manifest;
const data = read('data.json') as {
  shortcuts: { command: string; keys: string }[];
  homeRows: { cards: { opens: { type: string; id: string } }[] }[];
  themes: { id: string; light: Record<string, string>; dark: Record<string, string> }[];
};
const german = read('locales/de.json') as Record<string, string>;

/** Only the facts the plugin reads. */
const TARGET = {
  id: 'mc-test',
  folders: { data: { function: 'function', tags: 'tags' }, resource: {} },
} as unknown as TargetFacts;

const welcome = (id: ResourceLocation, value: Json): Element => ({
  formatVersion: 1,
  id,
  kind: WELCOME_KIND,
  data: value,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

const PICTURE = { [`demo/${PICTURE_PATH}`]: new Uint8Array([137, 80, 78, 71]) };

const project = testProject({
  name: 'Demo mod',
  elements: [
    { id: 'demo:rules', kind: WELCOME_KIND, data: { title: 'Hi', lines: [{ text: 'Be kind.' }] } },
    {
      id: 'demo:ruby',
      kind: 'msm:item',
      data: {},
      meta: { createdAt: '', plugins: { 'sample.welcome': { mention: true } } },
    },
  ],
  assets: PICTURE,
});

const host = (options: TestHostOptions = {}) =>
  createTestHost(plugin, {
    manifest,
    project,
    assets: PICTURE,
    target: TARGET,
    locales: { de: german },
    ...options,
  });

describe('the Welcome kit', () => {
  it('declares all fifteen points and every permission once', async () => {
    expect(manifest.manifestVersion).toBe(2);
    if (manifest.manifestVersion !== 2) return;
    expect(manifest.capabilities).toHaveLength(19);
    expect(manifest.permissions).toHaveLength(9);
    const description = await host().ready;
    expect(description.devState).toBe(true);
  });

  it('commands: adds a welcome with the settings page values', async () => {
    const result = await host().runCommand('sample.welcome.add', {
      settings: { word: 'Hello', colour: 'aqua' },
    });
    expect(result).toEqual({
      changeset: {
        title: 'Add a welcome',
        changes: [
          {
            op: 'add',
            id: 'demo:welcome',
            kind: WELCOME_KIND,
            data: { title: 'Hello!', lines: [], colour: 'aqua' },
          },
        ],
      },
    });
  });

  it('commands: copies the open welcome (clipboard:write, only on a user action)', async () => {
    const test = host();
    await test.runCommand('sample.welcome.copy', { elementId: 'demo:rules' });
    expect(test.copied).toEqual([
      'tellraw @a {"text": "Hi", "bold": true}\ntellraw @a {"text": "Be kind."}',
    ]);
    // Without a user action the app refuses the copy, and the command fails.
    await expect(
      test.runCommand('sample.welcome.copy', { elementId: 'demo:rules', action: false }),
    ).rejects.toMatchObject({ code: 'plugin.crashed' });
    expect(test.calls.at(-1)?.outcome).not.toBe('allowed');
  });

  it('commands: adds the lines of a picked text file (files:pick)', async () => {
    const test = host({
      pickFile: () => ({ name: 'lines.txt', bytes: new TextEncoder().encode('One\n\nTwo\n') }),
    });
    const result = await test.runCommand('sample.welcome.from-file', { elementId: 'demo:rules' });
    expect(result).toMatchObject({
      changeset: {
        changes: [
          {
            op: 'set',
            path: ['lines'],
            value: [{ text: 'Be kind.' }, { text: 'One' }, { text: 'Two' }],
          },
        ],
      },
    });
  });

  it('commands: asks ideas.example.org for a line (network) and keeps it for dev mode', async () => {
    const asked: string[] = [];
    const test = host({
      network: (request) => {
        asked.push(request.url);
        return {
          url: request.url,
          status: 200,
          headers: {},
          body: new TextEncoder().encode('Mind the creepers.'),
        };
      },
    });
    ideas.length = 0;
    const result = await test.runCommand('sample.welcome.idea', { elementId: 'demo:rules' });
    expect(asked).toEqual([IDEA_URL]);
    expect(result).toMatchObject({ changeset: { title: 'Add a welcome idea' } });
    // devState: the ideas go from the old worker to the new one when dev mode restarts it.
    const saved = await test.saveDevState();
    expect(saved).toEqual(['Mind the creepers.']);
    ideas.length = 0;
    await host().restoreDevState(saved);
    expect(ideas).toEqual(['Mind the creepers.']);
  });

  it('commands: opens the board; shortcuts and Home rows name only its own things', async () => {
    expect(await host().runCommand('sample.welcome.open-board')).toEqual({
      openView: 'sample.welcome.board',
    });
    const commandIds = (plugin.contributes.commands ?? []).map((command) => command.id);
    for (const shortcut of data.shortcuts) expect(commandIds).toContain(shortcut.command);
    for (const card of data.homeRows.flatMap((row) => row.cards)) {
      if (card.opens.type === 'command') expect(commandIds).toContain(card.opens.id);
      else expect(card.opens.id).toBe('sample-welcome-example');
    }
  });

  it('settingsPages: one page whose values reach the commands', async () => {
    const page = plugin.contributes.settingsPages?.[0];
    expect(page?.fields?.map((field) => field.key)).toEqual(['word', 'colour']);
  });

  it('studioLayouts and studioSections: the welcome Studio and a section on items', async () => {
    const description = await host().ready;
    expect(description.contributes.studioLayouts?.map((entry) => entry.data.kind)).toEqual([
      WELCOME_KIND,
    ]);
    expect(description.contributes.studioSections?.[0]?.data).toMatchObject({
      kind: 'msm:item',
      where: 'meta',
    });
  });

  it('views: the board reads the mod, a picture and the store, and adds a welcome', async () => {
    const test = host({ storage: { project: { saves: 4 } } });
    const tree = await test.render('sample.welcome.board', { place: 'dialog' });
    const text = JSON.stringify(tree);
    expect(text).toContain('Saved 4 times');
    expect(text).toContain('The welcome picture is 4 bytes.');
    expect(text).toContain('On the board: demo:ruby');
    const { result } = await test.send({ nodeId: 'add', type: 'click' });
    expect(result).toMatchObject({ close: true, changeset: { title: 'Add a welcome' } });
  });

  it('views: the board in German, from locales/de.json (text)', async () => {
    const tree = await host().render('sample.welcome.board', { place: 'dialog', language: 'de' });
    expect(JSON.stringify(tree)).toContain('Willkommenstafel');
  });

  it('liveViews: a welcome is seen as the chat', async () => {
    const tree = await host().render('sample.welcome.chat', {
      place: 'liveView',
      element: welcome('demo:rules', { title: 'Hi', lines: [{ text: 'Be kind.' }] }),
    });
    expect(JSON.stringify(tree)).toContain('Be kind.');
    expect(plugin.contributes.liveViews).toEqual([
      { kind: WELCOME_KIND, mode: 'view', view: 'sample.welcome.chat' },
    ]);
  });

  it('fixes: gives a welcome without a title one', async () => {
    const fix = await host().runFix(NO_TITLE, {
      severity: 'warning',
      code: NO_TITLE,
      message: 'No title.',
      elementId: 'demo:rules',
      path: '/title',
    });
    expect(fix?.changes).toEqual([
      { op: 'set', elementId: 'demo:rules', path: ['title'], value: 'Welcome!' },
    ]);
  });

  it('aiTools: adds a welcome for the AI helper, only with ai:tools', async () => {
    expect(await host().runTool('add_welcome', { title: 'Hi', lines: ['Hello'] })).toMatchObject({
      changeset: { changes: [{ op: 'add', data: { title: 'Hi', lines: [{ text: 'Hello' }] } }] },
    });
    const without = host({ permissions: [] });
    await expect(without.runTool('add_welcome', { title: 'Hi' })).rejects.toMatchObject({
      code: 'plugin.permission-denied',
    });
  });

  it('themes: one theme with the eight colours, light and dark', () => {
    const [theme] = data.themes;
    expect(Object.keys(theme?.light ?? {}).sort()).toEqual([...THEME_TOKEN_NAMES].sort());
    expect(Object.keys(theme?.dark ?? {}).sort()).toEqual([...THEME_TOKEN_NAMES].sort());
  });

  it('tryItTools: says welcome and hangs a lantern on the block aimed at', async () => {
    const actions = await host().useTryItTool('sample.welcome.lantern', {
      player: { x: 0, y: 64, z: 0 },
      block: { x: 2, y: 63, z: 1, id: 'minecraft:stone', face: 'up' },
    });
    expect(actions).toEqual([
      { type: 'say', text: 'Welcome!' },
      { type: 'place_block', block: 'minecraft:lantern', x: 2, y: 64, z: 1 },
    ]);
  });

  it('exportSteps: adds one function that runs every welcome (game:hooks)', async () => {
    const result = await host().runExportStep('sample.welcome.everyone', {
      files: [],
      ownFiles: [
        'data/demo/function/welcome_rules.mcfunction',
        'data/demo/tags/function/load.json',
      ],
      target: TARGET,
      exporterId: 'msm:datapack',
    });
    expect(result.add?.map((file) => file.path)).toEqual([
      'data/demo/function/welcome_everyone.mcfunction',
    ]);
  });

  it('hooks: counts the saves (storage) and warns before an export without a welcome', async () => {
    const test = host();
    await test.fire('saved');
    await test.fire('saved');
    expect(test.storage.project.saves).toBe(2);
    const empty = host({ project: testProject({ name: 'Empty' }) });
    const [answer] = await empty.fire({ hook: 'beforeExport', exporterId: 'msm:datapack' });
    expect(answer?.result?.problems?.[0]?.code).toBe('sample.welcome.none');
  });

  it('lowers a welcome to a function and the load tag', async () => {
    const files = lowerWelcome(
      welcome('demo:rules', { title: 'Hi', lines: [{ text: 'Be kind.' }], colour: 'gold' }),
      TARGET,
    );
    expect(files.map((file) => file.path)).toEqual([
      'data/demo/function/welcome_rules.mcfunction',
      'data/minecraft/tags/function/load.json',
    ]);
  });
});
