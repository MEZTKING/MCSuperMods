/**
 * The hostile plugin (`fixtures/hostile-plugin`, B842) in the kit's test host: the same bundle
 * and manifest the app's `plugins-hostile.test.ts` loads, with no mod open, and the same refusal
 * table (`fixtures/hostile-plugin/refusals.json`), so the test host refuses what the app's
 * sandbox refuses, with the same codes, and counts each refusal.
 */

import { readFileSync } from 'node:fs';
import { type PluginManifest, validateManifest } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { createTestHost } from '../src/index.ts';

const folder = new URL('../../../fixtures/hostile-plugin/', import.meta.url);
const validation = validateManifest(
  JSON.parse(readFileSync(new URL('msm-plugin.json', folder), 'utf8')),
);
if (!validation.ok) throw new Error('The hostile manifest no longer validates.');
const manifest: PluginManifest = validation.manifest;
const code = readFileSync(new URL('main.js', folder), 'utf8');
const REFUSALS = JSON.parse(readFileSync(new URL('refusals.json', folder), 'utf8')) as {
  views: Record<string, string>;
  'view changesets': Record<string, string>;
  'hostile.protocol': Record<string, string>;
  'hostile.late': string;
  'hostile.huge': string;
  changesets: Record<string, string>;
  'app requests': Record<string, string>;
  dialogs: Record<string, string>;
};

/** As the app's test: no mod open, and a command that answers no user action. */
const hostile = () => createTestHost({ code, filename: 'main.js' }, { manifest, project: null });

describe('the hostile plugin in the test host', () => {
  it('has every attack refused with the app’s code, and each one counted', async () => {
    const host = hostile();
    const answers = await host.runCommand('hostile.protocol', { action: false });
    expect(answers).toEqual(REFUSALS['hostile.protocol']);
    const refused = Object.values(REFUSALS['hostile.protocol']).filter(
      (outcome) => outcome !== 'allowed',
    );
    expect(host.refused()).toBe(refused.length);
    for (const outcome of new Set(refused)) {
      expect(host.refused(outcome as never)).toBe(
        refused.filter((entry) => entry === outcome).length,
      );
    }
    // The one allowed call reached only the plugin's own app-wide store.
    expect(host.storage.app).toEqual({ seen: true });
    expect(
      host.calls.filter((call) => call.outcome === 'allowed').map((call) => call.name),
    ).toEqual(['storage.set']);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('cannot call with the context of a command that has returned', async () => {
    const host = hostile();
    await host.runCommand('hostile.protocol', { action: false });
    const before = host.refused('plugin.bad-request');
    expect(await host.runCommand('hostile.late', { action: false })).toBe(REFUSALS['hostile.late']);
    expect(host.refused('plugin.bad-request')).toBe(before + 1);
  });

  it('cannot answer past the message limit, and keeps running', async () => {
    const host = hostile();
    await expect(host.runCommand('hostile.huge')).rejects.toMatchObject({
      code: REFUSALS['hostile.huge'],
    });
    expect(host.state).toBe('ready');
    expect(await host.runCommand('hostile.protocol', { action: false })).toEqual(
      REFUSALS['hostile.protocol'],
    );
  });

  it('does not run an AI tool of a plugin not granted ai:tools (B854)', async () => {
    const host = hostile();
    await expect(host.runTool('anything', {})).rejects.toMatchObject({
      code: REFUSALS['app requests']['aiTool (no ai:tools)'],
    });
    expect(host.refused('plugin.permission-denied')).toBe(1);
    expect(host.state).toBe('ready');
  });

  it('copies text only on a user action, as the app does', async () => {
    const host = createTestHost({ code }, { manifest, project: null });
    const answers = (await host.runCommand('hostile.protocol')) as Record<string, string>;
    // With the user's action the declared clipboard permission works.
    expect(answers['clipboard:write (no action)']).toBe('allowed');
    expect(host.copied).toEqual(['hostile']);
  });

  it('refuses the changesets the app’s host refuses, with the same codes (B847)', async () => {
    const outcome = async (host: ReturnType<typeof hostile>, id: string, action: boolean) => {
      try {
        await host.runCommand(id, { action });
        return 'allowed';
      } catch (error) {
        return String((error as { code?: unknown }).code);
      }
    };
    const table = REFUSALS.changesets;
    const host = hostile();
    expect(await outcome(host, 'hostile.change', false)).toBe(table['hostile.change (no action)']);
    expect(await outcome(host, 'hostile.change', true)).toBe('allowed');
    for (const id of [
      'hostile.change-outside',
      'hostile.change-many',
      'hostile.change-other-plugin',
    ]) {
      expect(await outcome(host, id, true), id).toBe(table[id]);
    }
    expect(host.refused('plugin.change-not-asked')).toBe(1);
    expect(host.state).toBe('ready');
    const without = createTestHost(
      { code, filename: 'main.js' },
      { manifest, project: null, permissions: ['clipboard:write', 'storage'] },
    );
    expect(await outcome(without, 'hostile.change', true)).toBe(
      table['hostile.change (not allowed)'],
    );
  });

  it('has its views refused or shown as text, with the app’s codes (B851)', async () => {
    const host = hostile();
    for (const [viewId, expected] of Object.entries(REFUSALS.views)) {
      let outcome: string;
      try {
        const tree = await host.render(viewId);
        outcome = JSON.stringify(tree).includes('<script>') ? 'shown as text' : 'allowed';
      } catch (error) {
        outcome = String((error as { code?: unknown }).code);
      }
      expect(outcome, viewId).toBe(expected);
    }
    expect(host.state).toBe('ready');
  });

  it('gates the changes its view events give back as the app does (B851)', async () => {
    const table = REFUSALS['view changesets'];
    const element = { id: 'hostile:open', kind: 'test:thing', data: {}, meta: {} } as never;
    const outcome = async (host: ReturnType<typeof hostile>, nodeId: string) => {
      await host.render('hostile.view-change', { element });
      try {
        await host.send({ nodeId, type: 'click' }, { action: true });
        return 'allowed';
      } catch (error) {
        return String((error as { code?: unknown }).code);
      }
    };
    const without = () =>
      createTestHost(
        { code, filename: 'main.js' },
        { manifest, project: null, permissions: ['clipboard:write', 'storage'] },
      );
    expect(await outcome(without(), 'open')).toBe(
      table['hostile.view-change (the open thing, not allowed to write)'],
    );
    expect(await outcome(without(), 'other')).toBe(
      table['hostile.view-change (another thing, not allowed to write)'],
    );
    expect(await outcome(hostile(), 'other')).toBe(table['hostile.view-change (another thing)']);
  });

  it('cannot open a window when nobody asked it to, as in the app (B852)', async () => {
    const host = hostile();
    await expect(host.runCommand('hostile.dialog', { action: false })).rejects.toMatchObject({
      code: REFUSALS.dialogs['hostile.dialog (no action)'],
    });
    expect(await host.runCommand('hostile.dialog', { action: true })).toEqual({
      openView: 'hostile.dialog',
    });
    expect(host.refused('plugin.change-not-asked')).toBe(1);
    expect(host.state).toBe('ready');
  });
});
