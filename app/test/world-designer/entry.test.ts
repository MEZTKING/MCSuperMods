/**
 * The World designer's entry points (ADR 0139 D10; B927): a new design from a preset, opened in
 * the designer; Home's Design my own world first under Make a world (two clicks: the tile, then
 * the choice); the palette's Open the World designer (two clicks: the palette, then the command);
 * Try it's My world generation listing designs by their names.
 */

import type { Json, Project } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import {
  BUILT_IN_COMMANDS,
  paletteCommands,
} from '../../src/renderer/src/commands/built-in-commands';
import {
  DESIGN_MY_OWN_WORLD,
  MAKE_TILES,
  shownTiles,
  type TileAvailability,
} from '../../src/renderer/src/components/home/tiles';
import {
  type DesignerEntryHost,
  type DesignerProjectView,
  newDesignName,
  openNewDesign,
  WORLD_DESIGN_KIND,
} from '../../src/renderer/src/studios/world-designer/DesignerEntry';
import { applyPreset, presetById } from '../../src/renderer/src/studios/world-designer/presets';
import { designHostKey } from '../../src/renderer/src/terrain/hosts';
import { generatedSources } from '../../src/renderer/src/tryit/grounds';

/** A host that records what the entry point did. */
function recordingHost(project: DesignerProjectView | null) {
  const added: { id: string; kind: string; data: Json }[] = [];
  const opened: string[] = [];
  const host: DesignerEntryHost = {
    project,
    addElement: (input) => added.push(input),
    open: (id) => opened.push(id),
  };
  return { host, added, opened };
}

const mod = (ids: string[] = []): DesignerProjectView => ({
  namespaces: [
    { name: 'minecraft', elements: [] },
    { name: 'demo', elements: ids.map((id) => ({ id })) },
  ],
});

describe('openNewDesign (B927)', () => {
  it('makes a design from the preset with a free name and opens it', async () => {
    const { host, added, opened } = recordingHost(mod());
    expect(await openNewDesign({ presetId: 'blank' }, host)).toBe('demo:my_world');
    const blank = presetById('blank');
    expect(blank).toBeDefined();
    expect(added).toEqual([
      {
        id: 'demo:my_world',
        kind: WORLD_DESIGN_KIND,
        data: applyPreset({ display_name: 'My World' }, blank as NonNullable<typeof blank>),
      },
    ]);
    expect(opened).toEqual(['demo:my_world']);
  });

  it('starts from the preset asked for and skips the ids the mod has', async () => {
    const { host, added } = recordingHost(mod(['demo:my_world', 'demo:my_world_2']));
    expect(await openNewDesign({ presetId: 'islands' }, host)).toBe('demo:my_world_3');
    const data = added[0]?.data as { display_name: string; land: string };
    expect(data.display_name).toBe('My World 3');
    expect(data.land).toBe('msm');
    expect(newDesignName(mod(['demo:my_world']), 'demo')).toEqual({
      id: 'demo:my_world_2',
      name: 'My World 2',
    });
  });

  it('does nothing without a mod, without an own namespace or with an unknown preset', async () => {
    for (const project of [null, { namespaces: [{ name: 'minecraft', elements: [] }] }] as const) {
      const { host, added, opened } = recordingHost(project);
      expect(await openNewDesign({ presetId: 'blank' }, host)).toBeNull();
      expect(added).toEqual([]);
      expect(opened).toEqual([]);
    }
    const { host, added } = recordingHost(mod());
    expect(await openNewDesign({ presetId: 'no_such_preset' }, host)).toBeNull();
    expect(added).toEqual([]);
  });
});

describe('Home: Design my own world (B927)', () => {
  const availability = (designer: boolean): TileAvailability => ({
    flowAvailable: () => true,
    starterAvailable: () => true,
    rules: true,
    ai: true,
    designer,
  });

  it('is the World tile’s choice when the designer is available', () => {
    const world = shownTiles(availability(true)).find((entry) => entry.tile.id === 'world');
    expect(world?.designer).toEqual(DESIGN_MY_OWN_WORLD);
    expect(DESIGN_MY_OWN_WORLD.title).toBe('Design my own world');
    expect(DESIGN_MY_OWN_WORLD.presetId).toBe('blank');
    expect(presetById(DESIGN_MY_OWN_WORLD.presetId)).toBeDefined();
    // No other tile offers it.
    expect(
      shownTiles(availability(true))
        .filter((entry) => entry.designer !== undefined)
        .map((entry) => entry.tile.id),
    ).toEqual(['world']);
  });

  it('is left out when the designer is not available', () => {
    for (const shown of shownTiles(availability(false))) expect(shown.designer).toBeUndefined();
    const { designer: _designer, ...without } = availability(true);
    for (const shown of shownTiles(without)) expect(shown.designer).toBeUndefined();
  });

  it('keeps the World tile when only the designer is offered', () => {
    const none: TileAvailability = {
      flowAvailable: () => false,
      starterAvailable: () => false,
      rules: false,
      ai: false,
      designer: true,
    };
    const world = MAKE_TILES.filter((tile) => tile.id === 'world');
    expect(shownTiles(none, world).map((entry) => [entry.tile.id, entry.designer?.title])).toEqual([
      ['world', 'Design my own world'],
    ]);
  });
});

describe('the palette: Open the World designer (B927)', () => {
  it('is a command with words when the designer is available, and absent otherwise', () => {
    const run = vi.fn();
    const options = { modKey: 'Ctrl', onError: vi.fn() };
    const shown = paletteCommands({ openWorldDesigner: run }, [], options);
    expect(shown.map((command) => command.title)).toEqual(['Open the World designer']);
    shown[0]?.run();
    expect(run).toHaveBeenCalledOnce();
    expect(paletteCommands({ openWorldDesigner: null }, [], options)).toEqual([]);
    expect(BUILT_IN_COMMANDS.openWorldDesigner.words).toContain('world designer');
    expect(BUILT_IN_COMMANDS.openWorldDesigner.words).toContain('design a world');
  });
});

describe('Try it: designs in My world generation (B927)', () => {
  const project = (): Project =>
    ({
      formatVersion: 1,
      name: 'Worlds',
      namespaces: [
        {
          namespace: 'demo',
          elements: [
            { id: 'demo:islands', kind: 'minecraft:dimension', data: {} },
            { id: 'demo:my_world', kind: WORLD_DESIGN_KIND, data: { display_name: 'Ruby Lands' } },
            { id: 'demo:plain_design', kind: WORLD_DESIGN_KIND, data: {} },
            {
              id: 'demo:my_type',
              kind: 'minecraft:worldgen/world_preset',
              data: { dimensions: { 'minecraft:overworld': {} } },
            },
          ],
        },
      ],
    }) as unknown as Project;

  it('lists each design by its name, as the overworld of its World Type', () => {
    const sources = generatedSources(project());
    expect(sources.map((source) => source.label)).toEqual([
      'Islands',
      'Ruby Lands',
      'Plain design',
      'Overworld of My type',
    ]);
    const design = sources[1];
    expect(design?.key).toBe(designHostKey('demo:my_world'));
    expect(design?.elementId).toBe('demo:my_world');
    expect(design?.source).toEqual({ preset: 'demo:my_world', dimension: 'minecraft:overworld' });
  });

  it('keeps one choice when a world preset has the design’s id', () => {
    const base = project();
    const namespace = base.namespaces[0] as { elements: unknown[] };
    namespace.elements.push({
      id: 'demo:my_world',
      kind: 'minecraft:worldgen/world_preset',
      data: { dimensions: { 'minecraft:overworld': {} } },
    });
    const keys = generatedSources(base).map((source) => source.key);
    expect(keys.filter((key) => key === designHostKey('demo:my_world'))).toHaveLength(1);
  });
});
