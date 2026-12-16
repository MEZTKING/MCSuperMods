import type { Modpack } from '@msm/core';
import { DEFAULT_MOD_VERSION } from '@msm/exporters';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  FABRIC_API_NAME,
  versionFromFileName,
  whatPlayersGet,
} from '../../../src/renderer/src/modpacks/players-get';
import type { ModpackMemberSummary, ModpackView } from '../../../src/shared/platform';

const target = builtInTargets.map((entry) => entry.target).find((entry) => entry.id === 'mc-26.3');

const modpack: Modpack = {
  formatVersion: 1,
  name: 'Cosy',
  version: '1.0.0',
  targetId: 'mc-26.3',
  projects: [{ path: '../ruby' }, { path: '../amber' }, { path: '../gone' }],
  mods: [
    {
      projectId: 'AANobbMI',
      versionId: 'V1',
      title: 'Sodium',
      fileName: 'sodium-fabric-0.6.2+mc1.21.jar',
      url: 'https://cdn.modrinth.com/data/AANobbMI/versions/V1/sodium.jar',
      sha1: 'a'.repeat(40),
      sha512: 'b'.repeat(128),
      size: 1,
    },
  ],
};

const view: ModpackView = {
  root: '/packs/cosy',
  modpack,
  members: [
    { path: '../ruby', root: '/p/ruby', found: true, name: 'Ruby', targetId: 'mc-26.3' },
    { path: '../amber', root: '/p/amber', found: true, name: 'Amber Things', targetId: 'mc-26.3' },
    { path: '../gone', root: '/p/gone', found: false, name: null, targetId: null },
  ],
};

const rubyCard: ModpackMemberSummary = {
  things: 4,
  picture: null,
  pictureFrom: null,
  modId: 'ruby_mod',
  modName: 'Ruby Mod',
  modVersion: '2.0.0',
};

describe('What players get (B750)', () => {
  it('lists the found members, Fabric API and the Modrinth mods, sorted by name', () => {
    const rows = whatPlayersGet(view, new Map([['../ruby', rubyCard]]), target);
    expect(rows.map((row) => [row.name, row.version, row.from])).toEqual([
      ['Amber Things', DEFAULT_MOD_VERSION, 'msm'],
      [FABRIC_API_NAME, target?.fabric?.api, 'modrinth'],
      ['Ruby Mod', '2.0.0', 'msm'],
      ['Sodium', '0.6.2+mc1.21', 'modrinth'],
    ]);
    expect(rows.find((row) => row.name === 'Ruby Mod')?.fileName).toBe('ruby_mod.jar');
    expect(rows.find((row) => row.name === 'Amber Things')?.fileName).toBe('amber_things.jar');
  });

  it('follows the modpack: a removed member and a removed mod leave the list', () => {
    const fewer: ModpackView = {
      ...view,
      modpack: { ...modpack, projects: [{ path: '../amber' }], mods: [] },
      members: view.members.filter((member) => member.path === '../amber'),
    };
    expect(whatPlayersGet(fewer, new Map(), target).map((row) => row.name)).toEqual([
      'Amber Things',
      FABRIC_API_NAME,
    ]);
  });

  it('leaves Fabric API out when the version is not known', () => {
    expect(whatPlayersGet(view, new Map(), undefined).map((row) => row.name)).not.toContain(
      FABRIC_API_NAME,
    );
  });

  it('reads a version from a file name, or none', () => {
    expect(versionFromFileName('fabric-api-0.165.2+26.3.jar')).toBe('0.165.2+26.3');
    expect(versionFromFileName('lithium-fabric-mc1.21-0.14.3.jar')).toBe('0.14.3');
    expect(versionFromFileName('modmenu.jar')).toBeNull();
  });
});

describe('What players get in a NeoForge modpack (ADR 0159 D6)', () => {
  it('lists no Fabric library: a NeoForge modpack needs nothing beside NeoForge', () => {
    const rows = whatPlayersGet(
      { ...view, modpack: { ...modpack, loader: 'neoforge' } },
      new Map(),
      target,
    );
    expect(rows.map((row) => row.name)).not.toContain(FABRIC_API_NAME);
    expect(rows.map((row) => row.name)).toEqual(['Amber Things', 'Ruby', 'Sodium']);
  });
});
