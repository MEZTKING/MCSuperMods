/**
 * Small buildings with redstone for the B906 tests, written as structure templates (`size`,
 * `palette`, `blocks`): each block of `rows` is `[x, y, z, state]`.
 */
import type { Json, Project, ResourceLocation } from '@msm/core';
import type { RedstoneFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { element } from '../../../fixtures';

/** The 26.3 target and its redstone facts. */
export const bundle = builtInTargets.find(
  (entry) => entry.target.id === 'mc-26.3',
) as (typeof builtInTargets)[number];
export const facts = bundle.target.redstone as RedstoneFacts;

/** A template from its blocks. */
export function template(
  size: readonly [number, number, number],
  rows: readonly (readonly [number, number, number, string])[],
): Json {
  const palette: string[] = [];
  const blocks = rows.map(([x, y, z, state]) => {
    let at = palette.indexOf(state);
    if (at < 0) {
      at = palette.length;
      palette.push(state);
    }
    return [x, y, z, at];
  });
  return { size: [...size], palette, blocks } as unknown as Json;
}

const floor = (n: number): (readonly [number, number, number, string])[] =>
  Array.from({ length: n }, (_, x) => [x, 0, 0, 'minecraft:stone'] as const);

/** A lever, two pieces of dust and a lamp in a row on stone (east). */
export function leverAndLamp(): Json {
  return template(
    [4, 2, 1],
    [
      ...floor(4),
      [0, 1, 0, 'minecraft:lever[face=floor,facing=east,powered=false]'],
      [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
      [2, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
      [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    ],
  );
}

/** A lever, dust, a repeater (`delay`) sending east, dust and a lamp. */
export function leverRepeaterLamp(delay = 1): Json {
  return template(
    [5, 2, 1],
    [
      ...floor(5),
      [0, 1, 0, 'minecraft:lever[face=floor,facing=east,powered=false]'],
      [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
      // A diode's `facing` names its input side: input from the west, signal to the east.
      [2, 1, 0, `minecraft:repeater[delay=${delay},facing=west,locked=false,powered=false]`],
      [3, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
      [4, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    ],
  );
}

/** A stone plate on dust to a lamp. */
export function plateAndLamp(): Json {
  return template(
    [3, 2, 1],
    [
      ...floor(3),
      [0, 1, 0, 'minecraft:stone_pressure_plate[powered=false]'],
      [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
      [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    ],
  );
}

/** Stone and planks only. */
export function noRedstone(): Json {
  return template(
    [2, 1, 1],
    [
      [0, 0, 0, 'minecraft:stone'],
      [1, 0, 0, 'minecraft:oak_planks'],
    ],
  );
}

export const ID = 'demo:machine' as ResourceLocation;

/** A project holding the template. */
export function projectOf(data: Json): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
    namespaces: [
      { name: 'demo', elements: [element(ID, 'minecraft:structure_template', data)], assets: [] },
    ],
  };
}
