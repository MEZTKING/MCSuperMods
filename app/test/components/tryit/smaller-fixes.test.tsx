// @vitest-environment happy-dom
/**
 * The smaller fixes of B1174 in the view (ADR 0147 D14): a screen slot's stack shows a picture,
 * the picker searches every vanilla block (no cap of 60), and the look stays after a visit to a
 * Studio.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { VanillaAssetReader } from '../../../src/renderer/src/preview/model-chain';
import { slotThing } from '../../../src/renderer/src/tryit/hotbar';
import { toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { demoOutputs, fakeSession, NS, TARGET } from './tryit-fixture';

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

/** Two hundred vanilla block ids, `minecraft:block_000` and on. */
const MANY = Array.from({ length: 200 }, (_, i) => `minecraft:block_${String(i).padStart(3, '0')}`);

const VANILLA = { readAsset: async () => null } as unknown as VanillaAssetReader;

function view(fake = fakeSession()) {
  return render(
    <TryItView
      session={fake.session}
      root="/projects/demo"
      vanilla={VANILLA}
      readProjectAsset={async () => null}
      vanillaBlockIds={async () => MANY}
      playAvailable
      onPlay={() => {}}
      onTestInMinecraft={() => {}}
      webgl={false}
    />,
  );
}

async function ready(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
}

describe('a screen slot shows a picture', () => {
  const files = toSimFiles(demoOutputs());
  const folders = TARGET.folders.resource;
  const blocks = new Set(['minecraft:stone']);

  it('a vanilla block takes its block picture, a vanilla item its item picture, a project block its own', () => {
    expect(slotThing(files, folders, 'minecraft:stone', 'Stone', blocks)).toMatchObject({
      kind: 'prop',
      texture: 'minecraft:block/stone',
    });
    expect(slotThing(files, folders, 'minecraft:diamond', 'Diamond', blocks)).toMatchObject({
      kind: 'item',
      texture: 'minecraft:item/diamond',
    });
    expect(slotThing(files, folders, `${NS}:ruby_block`, 'Ruby Block', blocks)).toMatchObject({
      kind: 'block',
      texture: `${NS}:block/ruby_block`,
    });
  });
});

describe('the picker searches every vanilla block', () => {
  it('lists 60 with nothing typed and says how many more; a search finds any of them', async () => {
    view();
    await ready();
    fireEvent.click(screen.getByTestId('tryit-picker-open'));
    await waitFor(() =>
      expect(screen.getByTestId('tryit-picker-more-props').textContent).toContain('140 more'),
    );
    expect(screen.queryByTestId('tryit-picker-item-minecraft:block_150')).toBeNull();
    fireEvent.change(screen.getByTestId('tryit-picker-filter'), { target: { value: 'block_1' } });
    expect(screen.getByTestId('tryit-picker-item-minecraft:block_150')).toBeTruthy();
    expect(screen.getByTestId('tryit-picker-item-minecraft:block_199')).toBeTruthy();
    expect(screen.queryByTestId('tryit-picker-more-props')).toBeNull();
  });
});

describe('the look after a Studio', () => {
  it('comes back as it was when the view opens again on the same area', async () => {
    const fake = fakeSession();
    const first = view(fake);
    await ready();
    // Look down: the floor comes in reach.
    const canvas = screen.getByTestId('tryit-canvas');
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        fireEvent.keyDown(canvas, { code: 'ArrowDown' });
        fireEvent.keyUp(canvas, { code: 'ArrowDown' });
      });
    }
    expect(screen.getByTestId('tryit-state').dataset.pointed).toBe('the floor');
    const area = useTryItStore.getState().area;
    // To a Studio and back: the view closes and opens again; the area stays in the store.
    first.unmount();
    view(fake);
    await ready();
    expect(useTryItStore.getState().area).toBe(area);
    expect(screen.getByTestId('tryit-state').dataset.pointed).toBe('the floor');
  });
});
