// @vitest-environment happy-dom

/**
 * What happened says the area's edge as Run its redstone does (B1094, RL14): a push or a flow
 * that reaches the edge reads "Keeps going in Minecraft: …" (`saidLine`), not "Only in
 * Minecraft"; every other such line keeps its heading. The readout's last line says it the same.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WhatHappenedEntry } from '../../../../src/renderer/src/tryit/session-source';
import { StateReadout } from '../../../../src/renderer/src/tryit/state-readout';
import {
  entryText,
  onlyLineText,
  WhatHappened,
} from '../../../../src/renderer/src/tryit/WhatHappened';

afterEach(cleanup);

const FLOW = 'Water and lava that reach the edge of the area keep flowing in Minecraft';
const PUSH =
  'blocks a piston would move past the edge of the area: the push stops at the edge here, in Minecraft it may keep going (RL14)';
const OTHER = 'You walk through water and lava as through air';

const entry = (serial: number, text: string): WhatHappenedEntry =>
  ({ serial, kind: 'onlyInMinecraft', text }) as unknown as WhatHappenedEntry;

describe('the area’s edge in What happened', () => {
  it('reads "Keeps going in Minecraft" for the edge lines only', () => {
    expect(onlyLineText(FLOW)).toBe(
      'Keeps going in Minecraft: water and lava that reach the edge of the area keep flowing in Minecraft.',
    );
    expect(onlyLineText(PUSH)).toBe(
      'Keeps going in Minecraft: blocks a piston would move past the edge of the area: the push stops at the edge here, in Minecraft it may keep going.',
    );
    expect(onlyLineText(OTHER)).toBe(`Only in Minecraft: ${OTHER}`);
    expect(entryText({ kind: 'info', text: FLOW })).toBe(FLOW);
  });

  it('shows the edge line in the panel without "Only in Minecraft"', () => {
    render(
      <WhatHappened
        entries={[entry(1, FLOW), entry(2, OTHER)]}
        project={null}
        onOpen={vi.fn()}
        runEveryTime={false}
        onRunEveryTime={vi.fn()}
      />,
    );
    const lines = screen.getAllByTestId('tryit-log-only').map((li) => li.textContent ?? '');
    expect(lines).toHaveLength(2);
    expect(lines.filter((text) => text.startsWith('Keeps going in Minecraft:'))).toHaveLength(1);
    expect(lines.filter((text) => text.includes('Only in Minecraft:'))).toEqual([
      `Only in Minecraft: ${OTHER}`,
    ]);
  });

  it('says the edge the same in the readout’s last line', () => {
    render(
      <StateReadout
        readout={
          {
            position: { x: 0, y: 0, z: 0 },
            lastLine: { text: FLOW, onlyInMinecraft: true },
          } as never
        }
      />,
    );
    expect(screen.getByTestId('tryit-state').textContent).toContain('Keeps going in Minecraft:');
    expect(screen.getByTestId('tryit-state').textContent).not.toContain('Only in Minecraft');
  });
});
