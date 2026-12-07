/**
 * Card pictures are distinct (ADR 0143 D8; B1053): every card's still on Home, the Catalogue,
 * New project, the Creator's flow picker and Home with a mod's tiles is drawn in Node through
 * the app's own code (`cardStill`, `lookStill`, `drawnStill`) with the library's `artLookPng`
 * and the pure PNG codec, and checked for P2 (no shared lead and colours on a screen, no shared
 * lead in a row, no identical stills), P3 (no near-identical stills) and P5 (no placeholder as a
 * lead). The checks also cover the pictures a card may show at run time (its look in place of its
 * example's pictures), so the run-time fallback can never make a breach. The contact sheet of the
 * same cards is `tools/card-sheet`.
 */

import type { Target } from '@msm/plugin-api';
import { artRecipeInfo, libraryExamples, libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { cardStill } from '../../../src/renderer/src/components/home/gallery/card-picture';
import { MAKE_TILES } from '../../../src/renderer/src/components/home/tiles';
import { FLOW_CARDS } from '../../../src/renderer/src/showcase/flow-clips';
import { clearShownStills } from '../../../src/renderer/src/showcase/still-likeness';
import {
  type ArtLookCheck,
  breachLine,
  CARD_STILL,
  checkScreen,
  drawScreen,
  KNOWN_SAME_PICTURE,
  nodeCodec,
  nodeDecodeUrl,
  ROW_SPAN,
  type Screen,
  screens,
} from './card-pictures-model';

const TARGET = builtInTargets[0]?.target as Target;
const SCREENS = screens({ starters: libraryStarters, examples: libraryExamples, target: TARGET });
const drawn: ArtLookCheck = (recipe) => artRecipeInfo(recipe).drawn;

async function breachesOf(screen: Screen): Promise<string[]> {
  const rows = await drawScreen(screen, {
    target: TARGET,
    codec: nodeCodec,
    decodeUrl: nodeDecodeUrl,
  });
  return checkScreen(screen.id, rows, ROW_SPAN[screen.id], drawn).map(breachLine);
}

describe('card pictures are distinct on every screen (ADR 0143 D8)', () => {
  for (const screen of SCREENS) {
    it(`${screen.id}: no P2, P3 or P5 breach`, async () => {
      expect(await breachesOf(screen)).toEqual([]);
    }, 120_000);
  }

  it('bites: two flows given the same look break P2 and P3 on the Creator', async () => {
    const creator = SCREENS.find((screen) => screen.id === 'creator') as Screen;
    const potion = FLOW_CARDS.potion?.picture;
    expect(potion).toBeDefined();
    // The Magic row with Consumable's card showing Potion's look.
    const magic = creator.rows.find((row) => row.title === 'Magic');
    expect(magic).toBeDefined();
    const twin: Screen = {
      id: 'creator',
      rows: [
        {
          title: 'Magic',
          cards: [
            ...(magic?.cards ?? []),
            { id: 'flow-twin', label: 'Twin', source: { type: 'look', look: potion as never } },
          ],
        },
      ],
    };
    const lines = await breachesOf(twin);
    expect(lines.some((line) => line.startsWith('P2') && line.includes('flow-twin'))).toBe(true);
  }, 120_000);

  it('names the one card left to B1055: the Game and map Studio lead shows Lifesteal’s picture', () => {
    expect(KNOWN_SAME_PICTURE).toEqual(['lead-game-hub']);
  });
});

describe('the run-time fallback (ADR 0143 D8 P2)', () => {
  it('shows the look of a card whose example’s pictures another card already shows', async () => {
    clearShownStills();
    const draw = async (flowId: string) =>
      cardStill({
        flowCard: FLOW_CARDS[flowId],
        example: libraryExamples.find((one) => one.id === FLOW_CARDS[flowId]?.exampleId),
        fallback: undefined,
        target: TARGET,
        size: CARD_STILL,
        codec: nodeCodec,
      });
    // Resource pack and Resource and data pack: both examples show the same stick.
    expect((await draw('resource_pack'))?.source).toBe('example');
    expect((await draw('combined'))?.source).toBe('look');
    // Drawn again, the first card keeps its own pictures.
    expect((await draw('resource_pack'))?.source).toBe('example');
    // A flow that reuses a Showcase card's clip shows its look: Featured shows that still.
    expect((await draw('wood-set'))?.source).toBe('look');
  }, 60_000);
});

describe('every Creator flow and every Make tile has a look (ADR 0143 D25)', () => {
  it('a look for every flow of the library', () => {
    const missing = libraryStarters
      .filter((starter) => starter.creator !== undefined)
      .filter((starter) => FLOW_CARDS[starter.id]?.picture === undefined)
      .map((starter) => starter.id);
    expect(missing).toEqual([]);
  });

  it('a look for the first flow or starter of every Make tile that makes something', () => {
    const missing = MAKE_TILES.filter((tile) => tile.action.type === 'flows')
      .map((tile) => {
        const action = tile.action as {
          flowIds: readonly string[];
          starterIds?: readonly string[];
        };
        return { tile: tile.id, first: action.flowIds[0] ?? action.starterIds?.[0] };
      })
      .filter((one) => one.first === undefined || FLOW_CARDS[one.first]?.picture === undefined)
      .map((one) => one.tile);
    expect(missing).toEqual([]);
  });
});
