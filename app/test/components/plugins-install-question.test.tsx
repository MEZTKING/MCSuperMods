// @vitest-environment happy-dom
/**
 * The question before install (ADR 0137 D4, D9; B845): what the plugin adds and may do in the
 * sentences of ADR 0137 D4, "Not checked by MCSuperMods" for a file, an update asking only about
 * what is new, and ids, versions, the fingerprint and codes only under More options.
 */

import type { PluginPermission } from '@msm/plugin-api';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallQuestion } from '../../src/renderer/src/components/plugins/InstallQuestion';
import type { StagedPluginPackage } from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

const SHA = 'ef'.repeat(32);
const NETWORK: PluginPermission = { code: 'network', hosts: ['api.example.com'] };

function staged(overrides: Partial<StagedPluginPackage> = {}): StagedPluginPackage {
  const permissions: PluginPermission[] = ['project:read', 'project:write', NETWORK];
  return {
    stageId: 'stage-1',
    fileName: 'tools-2.0.0.msmplugin',
    manifest: {
      manifestVersion: 2,
      id: 'sample.tools',
      name: 'Tools',
      version: '2.0.0',
      apiVersion: '^1.31.0',
      main: 'main.js',
      schemas: [],
      description: 'Adds handy tools to your mod.',
      author: 'Ann',
      capabilities: ['elementKinds', 'commands'],
      experimental: ['commands'],
      permissions,
    },
    packageSha256: SHA,
    packedBytes: 30_000,
    unpackedBytes: 2_500_000,
    files: 12,
    permissions,
    replaces: null,
    newPermissions: permissions,
    ...overrides,
  };
}

const may = (): string[] =>
  [...screen.getByTestId('plugin-install-may').querySelectorAll('li')].map(
    (item) => item.textContent ?? '',
  );

beforeEach(() => {
  window.msmMoreOptionsOpen = false;
});

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('the question before install', () => {
  it('lists what a new plugin adds and may do, in plain words only', () => {
    render(
      <InstallQuestion staged={staged()} onAdd={vi.fn()} onNotNow={vi.fn()} onAdded={vi.fn()} />,
    );
    const question = screen.getByTestId('plugin-install-question');
    expect(question.textContent?.startsWith('Not checked by MCSuperMods')).toBe(true);
    expect(within(question).getByRole('heading', { name: 'Add Tools?' })).toBeTruthy();
    expect(question.textContent).toContain('Adds handy tools to your mod.');
    expect(question.textContent).toContain('Made by Ann.');
    expect(question.textContent).toContain('Nothing of this plugin has run yet.');
    expect(may()).toEqual([
      'See everything in the mod you have open.',
      'Change your mod. Every change can be undone.',
      'Send and get things from example.com.',
      'It can send what is in your mod to example.com.',
    ]);
    expectPlain(question);
    const text = question.textContent ?? '';
    for (const hidden of ['sample.tools', '2.0.0', SHA, 'api.example.com', 'project:read']) {
      expect(text).not.toContain(hidden);
    }
    expect(screen.getByRole('button', { name: 'Add it' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
  });

  it('says a plugin that asks for nothing can only add things', () => {
    render(
      <InstallQuestion
        staged={staged({ permissions: [], newPermissions: [] })}
        onAdd={vi.fn()}
        onNotNow={vi.fn()}
        onAdded={vi.fn()}
      />,
    );
    expect(screen.getByTestId('plugin-install-nothing').textContent).toBe(
      'Nothing more than adding things to your mods.',
    );
  });

  it('asks an update only about what is new, the sending line included', () => {
    render(
      <InstallQuestion
        staged={staged({
          replaces: { version: '1.0.0', granted: ['project:read', 'project:write'] },
          newPermissions: [NETWORK],
        })}
        onAdd={vi.fn()}
        onNotNow={vi.fn()}
        onAdded={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Update Tools?' })).toBeTruthy();
    expect(screen.getByText('What it may do now that it could not before')).toBeTruthy();
    expect(may()).toEqual([
      'Send and get things from example.com.',
      'It can send what is in your mod to example.com.',
    ]);
    expectPlain(screen.getByTestId('plugin-install-question'));
  });

  it('needs no new agreement for an update that asks for the same', () => {
    render(
      <InstallQuestion
        staged={staged({
          replaces: { version: '1.0.0', granted: ['project:read', 'project:write', NETWORK] },
          newPermissions: [],
        })}
        onAdd={vi.fn()}
        onNotNow={vi.fn()}
        onAdded={vi.fn()}
      />,
    );
    expect(screen.getByTestId('plugin-install-nothing').textContent).toBe(
      'Nothing new. It asks for no more than the version you have.',
    );
  });

  it('keeps the id, version, fingerprint and codes under More options', async () => {
    render(
      <InstallQuestion staged={staged()} onAdd={vi.fn()} onNotNow={vi.fn()} onAdded={vi.fn()} />,
    );
    await userEvent.setup().click(screen.getByTestId('more-options-plugin-install-question'));
    const more = screen.getByTestId('more-options-plugin-install-question-content');
    expect(more.textContent).toContain('sample.tools');
    expect(more.textContent).toContain('2.0.0');
    expect(screen.getByTestId('plugin-install-sha256').textContent).toBe(SHA);
    expect(screen.getByTestId('plugin-install-codes').textContent).toBe(
      'project:read; project:write; network: api.example.com',
    );
  });

  it('does not say "not checked" for a plugin from the catalogue', () => {
    render(
      <InstallQuestion
        staged={staged()}
        checked
        onAdd={vi.fn()}
        onNotNow={vi.fn()}
        onAdded={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('plugin-install-unchecked')).toBeNull();
  });

  it('adds on Add it, and says why when it could not', async () => {
    const onAdd = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, code: 'plugin.refused', message: 'The disk is full.' })
      .mockResolvedValueOnce({ ok: true, id: 'sample.tools', version: '2.0.0' });
    const onAdded = vi.fn();
    const onNotNow = vi.fn();
    render(
      <InstallQuestion staged={staged()} onAdd={onAdd} onNotNow={onNotNow} onAdded={onAdded} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-install-add'));
    await waitFor(() =>
      expect(screen.getByTestId('plugin-install-error').textContent).toBe(
        'It could not be added. The disk is full.',
      ),
    );
    expect(onAdded).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('plugin-install-add'));
    await waitFor(() =>
      expect(onAdded).toHaveBeenCalledWith({ ok: true, id: 'sample.tools', version: '2.0.0' }),
    );
    expect(onNotNow).not.toHaveBeenCalled();
  });
});
