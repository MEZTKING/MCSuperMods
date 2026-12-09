/**
 * B1089b: a sculk sensor's frequency label in **Signal strength** (ADR 0138 D21 as amended, the
 * B1184 probe's R53). `sensorLabel` makes the teal number of a sensor's last frequency (none
 * before it heard one), and the area's labels show it over a sensor that heard a block placed
 * by hand, in place of the mark of a powered block.
 */

import type { RedstoneFacts } from '@msm/plugin-api';
import type { BlockPos } from '@msm/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { sensorLabel } from '../../../../src/renderer/src/tryit/redstone/SignalOverlay';
import { TryItArea, toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from '../tryit-fixture';

const FACTS = TARGET.redstone as RedstoneFacts;
const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const areas: TryItArea[] = [];

afterEach(() => {
  for (const one of areas.splice(0)) one.dispose();
});

function area(): TryItArea {
  const made = new TryItArea({
    files: toSimFiles(demoOutputs()),
    target: TARGET,
    vanillaData: null,
  });
  made.clock.pause();
  areas.push(made);
  return made;
}

function onFloor(one: TryItArea, block: string, x: number, z: number): void {
  one.act({
    type: 'place',
    pos: at(x, -1, z),
    face: 'up',
    hit: { x: 0.5, y: 0.5, z: 0.5 },
    block,
  });
}

describe("a sculk sensor's frequency label (B1089b)", () => {
  it('labels a heard frequency over the sensor and nothing before one', () => {
    expect(sensorLabel(at(2, 0, 3), 0)).toBeNull();
    expect(sensorLabel(at(2, 0, 3), 13)).toEqual({
      pos: { x: 2.5, y: 0.75, z: 3.5 },
      kind: 'frequency',
      strength: 13,
      text: '13',
    });
  });

  it('shows the frequency of a block placed by hand over the sensor that heard it', () => {
    const one = area();
    onFloor(one, 'minecraft:sculk_sensor', 4, 4);
    one.clock.step();
    const eye = { x: 6, y: 2, z: 4 };
    expect(one.redstone.labels(eye).filter((label) => label.kind === 'frequency')).toEqual([]);
    onFloor(one, 'minecraft:stone', 7, 4);
    for (let i = 0; i < 6; i += 1) one.clock.step();
    const place = FACTS.vibrations?.events?.find((event) => event.name === 'block_place');
    expect(place).toBeDefined();
    const labels = one.redstone.labels(eye);
    const atSensor = labels.filter((label) => label.pos.x === 4.5 && label.pos.z === 4.5);
    expect(atSensor).toEqual([
      {
        pos: { x: 4.5, y: 0.75, z: 4.5 },
        kind: 'frequency',
        strength: place?.frequency,
        text: String(place?.frequency),
      },
    ]);
  });
});
