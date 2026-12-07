import type { Json } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  CONTROLS,
  changedKeys,
  controlById,
  controlsFor,
  type DesignerControl,
  type DesignLand,
  dimensionOf,
  GROUPS,
  hiddenFor,
  LANDS,
  landOf,
  pruneFor,
  rangeOf,
  readControl,
  valueAt,
  withLand,
  writeControl,
} from '../../src/renderer/src/studios/world-designer/design-model';
import {
  applyPreset,
  PRESET_OF_LAND,
  PRESETS,
  presetById,
  presetOf,
} from '../../src/renderer/src/studios/world-designer/presets';
import {
  BUTTON_WORDS,
  CONTROL_WORDS,
  HIDDEN_WHY,
  PRESET_WORDS,
} from '../../src/renderer/src/studios/world-designer/words';

/** The preset data a control's first land starts from. */
function startFor(control: DesignerControl): Json {
  const land = control.lands[0] as DesignLand;
  return structuredClone(presetById(PRESET_OF_LAND[land])?.data ?? {}) as Json;
}

/** A value each control can take (not the one its land's preset has, where it can). */
function sampleValue(control: DesignerControl, land: DesignLand): Json {
  switch (control.type) {
    case 'slider': {
      const { min, max } = rangeOf(control, land);
      return Math.round((max - control.step - (max - min) / 3) * 1e6) / 1e6 > min
        ? Math.round((min + control.step) * 1e6) / 1e6
        : min;
    }
    case 'steps': {
      const options = control.options.filter((option) => option.value !== null);
      return (options.at(-1) ?? options[0])?.value as Json;
    }
    case 'switch':
      return true;
    case 'number':
      return control.integer ? Math.max(control.min, Math.min(control.max, 32)) : control.min;
    case 'block':
      return control.options.at(-1)?.value as Json;
    case 'biome_mix':
      return [
        { biome: 'minecraft:plains', share: 2 },
        { biome: 'minecraft:desert', share: 1 },
      ];
    case 'biome_one':
      return [{ biome: 'minecraft:cherry_grove', share: 1 }];
    case 'lands':
      return [
        { id: 'moor', name: 'Moor', look: 'plains', like: 'minecraft:plains', carvers: true },
      ];
    case 'noises':
      return { land: { first_octave: -8, amplitudes: [1, 1] } };
    case 'dimension_biomes':
      return control.facts === 'nether'
        ? { layout: 'fixed', list: [{ biome: 'minecraft:basalt_deltas', share: 100 }] }
        : { layout: 'mix', list: [{ biome: 'minecraft:end_barrens', share: 100 }] };
  }
}

/** The controls of the overworld (the Nether's and the End's show on every land). */
const overworld = (controls: readonly DesignerControl[]): DesignerControl[] =>
  controls.filter((control) => dimensionOf(control) === 'overworld');

describe('World designer model (B926)', () => {
  it('has unique control ids in known groups', () => {
    const ids = CONTROLS.map((control) => control.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(GROUPS.map((group) => group.id));
    for (const control of CONTROLS) expect(groups.has(control.group)).toBe(true);
  });

  it('every control writes its field', () => {
    for (const control of CONTROLS) {
      const land = control.lands[0] as DesignLand;
      const start = startFor(control);
      const value = sampleValue(control, land);
      const next = writeControl(start, control, value);
      expect(readControl(next, control), control.id).toEqual(value);
      if (control.id === 'top_y' || control.id === 'min_y') {
        expect(valueAt(next, ['height']), control.id).toBeTypeOf('object');
      } else if (control.id !== 'continents_on') {
        expect(valueAt(next, control.path), control.id).toEqual(value);
      }
      // Left out again (the optional fields): nothing at the path.
      if (control.type === 'number' || control.id === 'sea_biomes') {
        const removed = writeControl(next, control, undefined);
        expect(valueAt(removed, control.path), control.id).toBeUndefined();
      }
    }
  });

  it('the switch of the seas makes and removes the continents and the coastline', () => {
    const control = CONTROLS.find((entry) => entry.id === 'continents_on') as DesignerControl;
    const off = writeControl({ land: 'msm' }, control, false);
    expect(readControl(off, control)).toBe(false);
    const on = writeControl(off, control, true);
    expect(valueAt(on, ['land_and_sea', 'continents'])).toEqual({ how_much_land: 0, size: -9 });
    const coast = {
      land_and_sea: { sea_level: 63, continents: { how_much_land: 0, size: -9 }, coastline: 1 },
    };
    expect(
      valueAt(writeControl(coast, control, false), ['land_and_sea', 'coastline']),
    ).toBeUndefined();
  });

  it("Minecraft's land shows exactly the family, sea level, fewer caves, biome size, warmer or colder, wetter or drier and the mix", () => {
    expect(
      overworld(controlsFor('minecraft'))
        .map((control) => control.id)
        .sort(),
    ).toEqual(
      [
        'biome_mix',
        'family',
        'fewer_caves',
        'lands',
        'mc_biome_size',
        'sea_level',
        'warmer',
        'wetter',
      ].sort(),
    );
    // More options adds only the random source and the preview seed.
    expect(
      controlsFor('minecraft', { more: true })
        .map((control) => control.id)
        .sort(),
    ).toEqual(['legacy_random_source', 'preview_seed']);
  });

  it('hides the controls each kind of land does not honour, and says why', () => {
    expect(hiddenFor('msm')).toEqual([]);
    const minecraft = hiddenFor('minecraft');
    // ADR 0139 D3: the continents, the mountains, the hills, the rivers, the caves, the aquifers,
    // the veins, the deepslate and the height would move the biomes off their land.
    for (const id of [
      'how_much_land',
      'mountain_top',
      'jagged',
      'rivers',
      'caves',
      'aquifers',
      'ore_veins',
      'deepslate',
      'min_y',
      'top_y',
    ]) {
      expect(minecraft, id).toContain(controlById(id).label);
    }
    expect(minecraft).not.toContain(controlById('sea_level').label);
    for (const land of ['minecraft', 'caves', 'empty'] as const) {
      expect(hiddenFor(land).length).toBeGreaterThan(0);
      expect(HIDDEN_WHY[land].length).toBeGreaterThan(20);
    }
  });

  it('Caves only and Empty show only their own controls', () => {
    expect(
      overworld(controlsFor('caves'))
        .map((control) => control.id)
        .sort(),
    ).toEqual(['biome_one', 'caves_glow', 'caves_lakes', 'caves_roof', 'rock'].sort());
    expect(overworld(controlsFor('empty')).map((control) => control.id)).toEqual(['biome_one']);
    for (const control of [
      ...overworld(controlsFor('caves')),
      ...overworld(controlsFor('empty')),
    ]) {
      expect(control.lands.includes('msm') && control.lands.includes('minecraft')).toBe(false);
    }
  });

  it('a change of land takes out what the new land does not honour', () => {
    const islands = presetById('islands')?.data as Json;
    const onMinecraft = withLand(islands, 'minecraft', presetById('like_minecraft')?.data as Json);
    expect(landOf(onMinecraft)).toBe('minecraft');
    expect(valueAt(onMinecraft, ['more'])).toBeUndefined();
    expect(valueAt(onMinecraft, ['land_and_sea', 'continents'])).toBeUndefined();
    expect(valueAt(onMinecraft, ['minecraft', 'family'])).toBe('normal');
    const empty = withLand(islands, 'empty', presetById('empty_sky')?.data as Json);
    expect(Object.keys(empty as object).sort()).toEqual(['biomes', 'land']);
    expect(valueAt(empty, ['biomes', 'layout'])).toBe('fixed');
    expect(pruneFor(islands, 'msm')).toEqual(islands);
  });

  it('changedKeys names the top-level fields a save writes', () => {
    expect(changedKeys({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 3 }, d: true })).toEqual(['b', 'd']);
    expect(changedKeys({ a: 1 }, {})).toEqual(['a']);
  });

  it('every preset is on a land that keeps its fields, and applying one keeps the name', () => {
    for (const preset of PRESETS) {
      const land = landOf(preset.data);
      expect(pruneFor(preset.data as Json, land), preset.id).toEqual(preset.data);
      const applied = applyPreset({ display_name: 'Sky Land', land: 'msm' }, preset);
      expect(valueAt(applied, ['display_name'])).toBe('Sky Land');
      expect(presetOf(applied)?.id).toBe(preset.id);
    }
    expect(LANDS.every((land) => presetById(PRESET_OF_LAND[land]) !== undefined)).toBe(true);
  });

  it('every control, button and preset has search words (the findable rule)', () => {
    for (const control of CONTROLS) {
      expect(CONTROL_WORDS[control.id]?.length ?? 0, control.id).toBeGreaterThan(0);
    }
    for (const preset of PRESETS) {
      expect(PRESET_WORDS[preset.id]?.length ?? 0, preset.id).toBeGreaterThan(0);
    }
    for (const [id, button] of Object.entries(BUTTON_WORDS)) {
      expect(button.label.length, id).toBeGreaterThan(0);
      expect(button.words.length, id).toBeGreaterThan(0);
    }
  });
});
