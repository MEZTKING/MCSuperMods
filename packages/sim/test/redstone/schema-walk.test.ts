/**
 * The schema walk of plan brief B902: every block, family and property of each built-in target's
 * `redstone.parts`, and every other fact of `TargetFacts.redstone`, is either handled by the
 * engine or said (shown in What happened as only in Minecraft). A fact a later target adds that
 * the engine neither reads nor says fails here, so it cannot be dropped without a word.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RedstoneFacts, RedstonePartFamily, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { PART_COVERAGE, PARTS, RedstoneFactsIndex } from '../../src/redstone/index.js';
import { builtInTargets } from '../lower-fixture.js';

/**
 * How the engine treats each fact outside `parts`: `read` (the engine reads the number or list;
 * the needle must appear in its source), `rule` (the fact describes a rule the engine carries out
 * in code, checked by the spike traces) or `said` (only in Minecraft, with the words).
 */
type Treatment = { read: string } | { rule: string } | { said: string };

const FACTS: Readonly<Record<string, Treatment>> = {
  phases: { read: 'phases' },
  updateOrder: { rule: 'neighbour changes are handled in the order the tick state gives them' },
  'timing.note': { rule: 'R1: an action at tick N shows a delay d at N + d - 1' },
  'timing.dust': { rule: 'dust settles in the same tick' },
  'timing.lampOff': { read: 'lampOff' },
  'timing.lampOn': { read: 'lampOn' },
  'timing.torch': { read: 'timing.torch' },
  'timing.repeater': { read: 'timing.repeater' },
  'timing.comparator': { read: 'timing.comparator' },
  'timing.observerDelay': { read: 'observerDelay' },
  'timing.observerPulse': { read: 'observerPulse' },
  'timing.pistonMove': { read: 'pistonMove' },
  'timing.pistonStartsInPhase': { read: 'pistonStartsInPhase' },
  'timing.pistonFinishesInPhase': { rule: 'moves finish in the block-entities phase' },
  'timing.dropperDispenser': { read: 'dropperDispenser' },
  'timing.crafter': { read: 'timing.crafter' },
  'timing.commandBlock': { read: 'commandBlock' },
  'timing.doorsTrapdoorsGates': { read: 'doorsTrapdoorsGates' },
  'timing.noteBlock': { read: 'noteBlock' },
  'timing.buttonStone': { read: 'buttonStone' },
  'timing.buttonWood': { read: 'buttonWood' },
  'timing.buttonPolishedBlackstone': { read: 'buttonPolishedBlackstone' },
  'timing.plateStoneWood': { read: 'plateStoneWood' },
  'timing.plateWeighted': { read: 'plateWeighted' },
  'timing.tripwire': { read: 'timing.tripwire' },
  'timing.targetArrow': { read: 'targetArrow' },
  'timing.lightningRod': { read: 'lightningRod' },
  'timing.detectorRail': { read: 'detectorRail' },
  'timing.trappedChestRecheck': {
    rule: 'a trapped chest follows its openers at once (they are counted, not looked for)',
  },
  'timing.sculkSensorActive': { said: 'vibrations a sculk sensor hears (RL1)' },
  'timing.sculkSensorCooldown': { said: 'vibrations a sculk sensor hears (RL1)' },
  'timing.hopperPerItem': { read: 'hopperPerItem' },
  'timing.daylightDetectorEvery': { read: 'daylightDetectorEvery' },
  'priorities.repeater': { read: 'priorities[family]' },
  'priorities.comparator': { read: 'priorities[family]' },
  'priorities.torch': { read: 'priorities.torch' },
  'priorities.observer': { read: 'priorities.observer' },
  'priorities.lamp': { read: 'priorities.lamp' },
  'priorities.note': { rule: 'lower priorities run first among ticks due together' },
  'priorities.rules': { read: 'priorities.rules' },
  'torchBurnout.offsBeforeBurnout': { read: 'offsBeforeBurnout' },
  'torchBurnout.observedWithinTicks': { read: 'observedWithinTicks' },
  'torchBurnout.relightCheckAfter': { read: 'relightCheckAfter' },
  'torchBurnout.recovery': {
    said: 'a burnt-out torch lights again by itself 160 ticks later (R33); the engine relights it on a neighbour change until B1092',
  },
  'torchBurnout.windowTicks': { read: 'windowTicks' },
  'torchBurnout.relightsBySelf': { read: 'relightsBySelf' },
  'dust.loss': { read: 'loss' },
  'dust.max': { read: 'dust.max' },
  'dust.powers': { rule: 'dust powers the block under it and the blocks it points into' },
  'dust.power': { rule: 'dust powers weakly' },
  'dust.dotPowersSides': { rule: 'a dot powers nothing beside it' },
  'dust.crossPowersAllSides': { rule: 'a cross powers all four sides' },
  'dust.sameTick': { rule: 'a network settles at once' },
  'dust.stepUpCutBy': { rule: 'a conductor over the lower dust cuts a step up' },
  'dust.stepUpNotCutBy': { rule: 'only conductors cut a step up' },
  'dust.standsOn': { read: 'standsOn' },
  'dust.notOn': { read: 'notOn' },
  'dust.stepDownCarriesOnlyFrom': { rule: 'a step down carries only from dust on a conductor' },
  'strongPower.measured': {
    rule: 'the strong power of torches, repeaters, comparators, observers, levers, buttons, plates',
  },
  'buttons.arrowHoldsWooden': { said: 'an arrow holding a wooden button down (RL1)' },
  'buttons.releaseAfterArrowGone': { said: 'an arrow holding a wooden button down (RL1)' },
  'pistons.pushLimit': { read: 'pushLimit' },
  'pistons.stickyDropsBlockOnPulseShorterThan': { read: 'stickyDropsBlockOnPulseShorterThan' },
  'pistons.moves': { read: 'moves' },
  'pistons.breaks': { read: 'breaks' },
  'pistons.willNotMove': { read: 'willNotMove' },
  'pistons.sticky.slime_block': {
    rule: 'the words of `pistons.sticking` (deprecated): slime sticks to every movable block but honey',
  },
  'pistons.sticky.honey_block': {
    rule: 'the words of `pistons.sticking` (deprecated): honey sticks to every movable block but slime',
  },
  'pistons.sticky.immovableNeighbours': {
    rule: 'the words of `pistons.sticking` (deprecated): an immovable neighbour is left behind',
  },
  'pistons.sticking.blocks': { read: 'sticking?.blocks' },
  'pistons.sticking.notTogether': { read: 'notTogether' },
  'pistons.sticking.immovableNeighbourStopsPush': { read: 'immovableNeighbourStopsPush' },
  'pistons.sticking.pullsGroundBelow': { read: 'pullsGroundBelow' },
  'pistons.sticking.immovableInTheWayStopsPush': {
    rule: 'a block that will not move in front of a moved block stops the push',
  },
  'pistons.sticking.structureCountsTowardLimit': {
    rule: 'every block of the structure counts toward the push limit',
  },
  'pistons.sticking.breakingBlocksCount': { rule: 'blocks that break in the way do not count' },
  'pistons.sticking.blockedByMovingBlockRetries': {
    said: 'a push blocked by a moving block is not tried again (R29; B1092 tests it)',
  },
  'pistons.sticking.pullDragsRetractedPistons': {
    said: 'a pull dragging a retracted piston that sticks to the structure (R29; B1092)',
  },
  'pistons.sweep.tried': { rule: 'the sweep went through the whole registry (push-sweep.test.ts)' },
  'pistons.sweep.notTried': { rule: 'air is no block; soul fire was not placed (R30)' },
  'pistons.sweep.breaks': { read: 'sweep?.breaks' },
  'pistons.sweep.stays': { read: 'sweep?.stays' },
  'pistons.sweep.notPulled': { read: 'sweep?.notPulled' },
  'pistons.sweep.notSticky': { read: 'sweep?.notSticky' },
  'pistons.sweep.pops': { read: 'sweep?.pops' },
  'pistons.sweep.project': { read: 'sweep?.project' },
  'quasiConnectivity.measured': { rule: 'quasi-connectivity is run (ADR 0138 D7)' },
  'quasiConnectivity.parts': { read: 'quasi.parts' },
  'quasiConnectivity.wakesOn': { read: 'wakesOn' },
  'quasiConnectivity.wokenBy': { read: 'wokenBy' },
  'quasiConnectivity.notWokenBy': { read: 'notWokenBy' },
  'quasiConnectivity.headPassesUpdates': { read: 'headPassesUpdates' },
  'attached.parts': { read: 'attached?.parts' },
  'attached.outcomes': { read: 'attached?.outcomes' },
  'attached.honeyHoldsParts': { read: 'attached?.honeyHoldsParts' },
  'fluidFlow.water.delay': { read: 'flow[cell.fluid].delay' },
  'fluidFlow.water.levelStep': { read: 'spec.levelStep' },
  'fluidFlow.water.reach': { read: 'spec.reach' },
  'fluidFlow.water.fallingLevel': { read: 'flow.water.fallingLevel' },
  'fluidFlow.lava.delay': { read: 'flow[cell.fluid].delay' },
  'fluidFlow.lava.levelStep': { read: 'spec.levelStep' },
  'fluidFlow.lava.reach': { read: 'spec.reach' },
  'fluidFlow.lava.fallingLevel': { read: 'flow[fluid].fallingLevel' },
  'fluidFlow.phase': { rule: 'fluid ticks run in their own phase (`fluid_ticks`, flow.ts)' },
  'fluidFlow.after': {
    rule: 'the fluid phase follows the scheduled block ticks (the phase order)',
  },
  'fluidFlow.infiniteWater': { read: 'flow.infiniteWater' },
  'fluidFlow.waterloggedAreSources': { read: 'flow.waterloggedAreSources' },
  'fluidFlow.washesAway': { read: 'flow.washesAway' },
  'fluidFlow.stops': { read: 'flow.stops' },
  things: { said: 'things on plates and buttons (ADR 0138 D13; B1084 runs `things`)' },
  vibrations: { said: 'vibrations a sculk sensor hears (ADR 0138 D14; B1084 runs `vibrations`)' },
  'quasiConnectivity.pistonsPoweredFromAbove': { read: 'pistonsPoweredFromAbove' },
  'quasiConnectivity.actsOnlyOnANeighbourUpdate': { read: 'actsOnlyOnANeighbourUpdate' },
  'comparator.fillRule': { rule: 'the fill rule (fillSignal)' },
  'comparator.readsThroughConductor': { read: 'readsThroughConductor' },
  'comparator.subtract': { rule: 'back minus the larger side' },
  'comparator.compare': { rule: 'back unless a side is larger' },
  'comparator.fillMeasured': { read: 'fillMeasured' },
  'comparator.otherBlocks': { read: 'otherBlocks' },
  'comparator.copperGolemStatue': { read: 'copperGolemStatue' },
  'comparator.shelf.readFrom': { read: 'shelf.readFrom' },
  'comparator.shelf.slotValues': { read: 'shelf.slotValues' },
  'comparator.shelf.stackSizeCounts': { rule: 'a filled slot counts once, whatever its stack' },
  'comparator.shelf.measured': { rule: 'the shelf readings meet the measured ones' },
  'comparator.itemFrame': { said: 'item frames are entities the preview does not have (RL1)' },
  'comparator.notRead': { rule: 'blocks with no reading give 0' },
  'plates.stone': { read: 'plates' },
  'plates.wood': { read: 'plates' },
  'plates.light_weighted': { read: 'light_weighted' },
  'plates.heavy_weighted': { read: 'heavy_weighted' },
  'target.centre': { said: 'arrows and thrown things hitting a target (RL1)' },
  'target.measured': { said: 'arrows and thrown things hitting a target (RL1)' },
  'target.note': { said: 'arrows and thrown things hitting a target (RL1)' },
  'daylightDetector.measured': { rule: 'the daylight curve meets the measured points' },
  honeySupports: { read: 'honeySupports' },
};

/** The leaves of the facts outside `parts`, grouped at the keys {@link FACTS} names. */
function leaves(facts: RedstoneFacts): string[] {
  const out: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (path === 'parts') return;
    if (path in FACTS) {
      out.push(path);
      return;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const [key, inner] of Object.entries(value))
        walk(inner, path === '' ? key : `${path}.${key}`);
    } else {
      out.push(path);
    }
  };
  walk(facts, '');
  return out;
}

function engineSource(): string {
  const root = fileURLToPath(new URL('../../src/redstone/', import.meta.url));
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts')) files.push(readFileSync(path, 'utf8'));
    }
  };
  walk(root);
  return files.join('\n');
}

describe('redstone schema walk', () => {
  it('handles or says every part family, block and property of each target', async () => {
    for (const target of await builtInTargets()) {
      const facts = (target as Target).redstone as RedstoneFacts;
      const index = new RedstoneFactsIndex(facts);
      for (const [family, part] of Object.entries(facts.parts) as [
        RedstonePartFamily,
        RedstoneFacts['parts'][RedstonePartFamily],
      ][]) {
        expect(PARTS[family], `${target.id}: family ${family} has no part`).toBeDefined();
        const coverage = PART_COVERAGE[family];
        expect(coverage, `${target.id}: family ${family} has no coverage line`).toBeDefined();
        for (const block of part.blocks) {
          expect(index.familyOf(`minecraft:${block}`), `${target.id}: ${block}`).toBe(family);
        }
        for (const property of Object.keys(part.properties)) {
          const handled = coverage.runs.includes(property) || coverage.kept.includes(property);
          expect(handled, `${target.id}: ${family}.${property} is neither run nor kept`).toBe(true);
        }
      }
    }
  });

  it('reads, carries out or says every other redstone fact of each target', async () => {
    const source = engineSource();
    for (const target of await builtInTargets()) {
      const facts = (target as Target).redstone as RedstoneFacts;
      for (const path of leaves(facts)) {
        const treatment = FACTS[path];
        expect(
          treatment,
          `${target.id}: redstone.${path} is neither handled nor said`,
        ).toBeDefined();
        if (treatment !== undefined && 'read' in treatment) {
          expect(
            source.includes(treatment.read),
            `${target.id}: redstone.${path} is not read (${treatment.read})`,
          ).toBe(true);
        }
      }
    }
  });
});
