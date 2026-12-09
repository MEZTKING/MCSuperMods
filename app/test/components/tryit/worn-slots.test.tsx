// @vitest-environment happy-dom

/**
 * The off hand and the armour slots beside the hotbar (B1166, ADR 0147 D6): hidden until they
 * have a use, **Wear** puts a held armour item into its own slot, a click takes it off, the off
 * hand shows what `F` swapped there, and the hotbar offers the project's held and worn items.
 */

import type { OutputFile } from '@msm/plugin-api';
import { buildCatalogue, buildEntityCatalogue, type SimLog } from '@msm/sim';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { heldWornThings, projectThings } from '../../../src/renderer/src/tryit/hotbar';
import { slotLetters, WornSlots } from '../../../src/renderer/src/tryit/panels/WornSlots';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { demoOutputs, NS, TARGET } from './tryit-fixture';

const json = (path: string, contents: unknown): OutputFile =>
  ({ path, contents, layer: 'datapack' }) as OutputFile;

/** The demo project with a helmet that runs while worn and a charm that runs while held. */
function outputs(): OutputFile[] {
  return [
    ...demoOutputs(),
    json(`msm/${NS}/item/crown.json`, {
      format: 1,
      display_name: 'Ruby Crown',
      components: {
        'msm:armor': { material: 'gold', slot: 'helmet' },
        'msm:while_worn': { event: 'shine', interval_ticks: 10 },
      },
      events: { shine: { actions: [{ type: 'give_item', item: `${NS}:ruby_block` }] } },
    }),
    json(`msm/${NS}/item/charm.json`, {
      format: 1,
      display_name: 'Lucky Charm',
      components: { 'msm:while_held': { event: 'luck', hand: 'either', interval_ticks: 10 } },
      events: { luck: { actions: [{ type: 'give_item', item: `${NS}:ruby_block` }] } },
    }),
  ];
}

afterEach(cleanup);

describe('the off hand and the armour slots', () => {
  it('shows nothing until something can be worn or held in the off hand', () => {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    expect(WornSlots({ area, onChanged: () => {} })).toBeNull();
    area.dispose();
  });

  it('wears the held crown in its own slot, takes it off, and shows the off hand', () => {
    const area = new TryItArea({ files: toSimFiles(outputs()), target: TARGET });
    const onChanged = vi.fn();
    const crown = { id: `${NS}:crown`, name: 'Ruby Crown' };
    const view = render(<WornSlots area={area} onChanged={onChanged} held={crown} />);
    // Whether Wear shows depends on the held items knowing the project (the source connects
    // them); a vanilla helmet is known by its name either way.
    const helmet = { id: 'minecraft:iron_helmet', name: 'Iron Helmet' };
    view.rerender(<WornSlots area={area} onChanged={onChanged} held={helmet} />);
    fireEvent.click(screen.getByTestId('tryit-wear'));
    expect(onChanged).toHaveBeenCalled();
    expect(area.source.held.worn()).toEqual({ head: 'minecraft:iron_helmet' });
    view.rerender(<WornSlots area={area} onChanged={onChanged} held={helmet} />);
    expect(screen.getByTestId('tryit-worn-head').getAttribute('data-thing')).toBe(
      'minecraft:iron_helmet',
    );
    expect(screen.queryByTestId('tryit-wear')).toBeNull();
    fireEvent.click(screen.getByTestId('tryit-worn-head'));
    expect(area.source.held.worn()).toEqual({});
    // F's swap: the helmet goes to the off hand, shown beside the slots.
    area.source.held.swapHands();
    view.rerender(<WornSlots area={area} onChanged={onChanged} held={helmet} />);
    expect(screen.getByTestId('tryit-off-hand').getAttribute('data-thing')).toBe(
      'minecraft:iron_helmet',
    );
    fireEvent.click(screen.getByTestId('tryit-off-hand'));
    expect(area.source.held.off).toBeUndefined();
    area.dispose();
  });

  it('shows two letters of a name', () => {
    expect(slotLetters('Ruby Crown')).toBe('RC');
    expect(slotLetters('Iron Helmet of Doom')).toBe('IH');
    expect(slotLetters('Cap')).toBe('C');
  });
});

describe('the hotbar offers held and worn items', () => {
  it('lists the project items that run while held or worn, after the rest', () => {
    const files = toSimFiles(outputs());
    const folders = TARGET.folders.resource;
    expect(
      heldWornThings(files, folders).map((thing) => [thing.id, thing.name, thing.kind]),
    ).toEqual([
      [`${NS}:charm`, 'Lucky Charm', 'item'],
      [`${NS}:crown`, 'Ruby Crown', 'item'],
    ]);
    const quiet: SimLog = { info: () => {}, onlyInMinecraft: () => {} };
    const things = projectThings(
      buildCatalogue(files, TARGET, quiet),
      buildEntityCatalogue(files, TARGET, quiet),
      files,
      folders,
    );
    expect(things.slice(-2).map((thing) => thing.id)).toEqual([`${NS}:charm`, `${NS}:crown`]);
  });
});
