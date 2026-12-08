// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MakeTiles } from '../../src/renderer/src/components/home/MakeTiles';
import { MAKE_TILES } from '../../src/renderer/src/components/home/tiles';
import LookPicture from '../../src/renderer/src/components/wizard/LookPicture';

afterEach(cleanup);

/**
 * A card's picture is swapped (skeleton or icon for the drawn still) while the cards draw; a
 * press on a node swapped out before its release is no click in Chromium, so the pictures take
 * no pointer and the press lands on the card itself (B1062a: the Creator's flow cards and Home's
 * tiles lost clicks under load).
 */
describe('card pictures take no pointer', () => {
  it('the Creator and New project card picture', () => {
    render(<LookPicture flowId="simple-block" />);
    expect(screen.getByTestId('look-picture-simple-block').className).toContain(
      'pointer-events-none',
    );
  });

  it("Home's Make tiles", () => {
    const tile = MAKE_TILES[0];
    if (tile === undefined) throw new Error('No tile.');
    render(
      <MakeTiles
        tiles={[{ tile, flowIds: [], starterIds: [] }]}
        onTile={() => undefined}
        tileStill={() => new Promise(() => undefined)}
      />,
    );
    expect(screen.getByTestId(`home-tile-picture-${tile.id}`).className).toContain(
      'pointer-events-none',
    );
  });
});
