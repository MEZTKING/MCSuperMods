/**
 * B903 item 8: Try it's main lobby visit moves the test area round the main lobby and places its
 * building there, so the visit is watched on the platform the hub made (ADR 0132 batch 3's open
 * follow-up: "Part of …main_lobby/platform lies outside the test area"); a building bigger than
 * the area is placed as far as it fits round the spawn and the pads, and the cut is said once in
 * plain words.
 */
import type { OutputFile } from '@msm/plugin-api';
import { type LocalSourceTarget, LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { forbiddenIn } from '../../../../src/renderer/src/components/ai/ai-words';
import { mainLobbyOf } from '../../../../src/renderer/src/gamehub/rounds';
import { MainLobbyRun } from '../../../../src/renderer/src/gamehub/rounds/main-lobby';
import { lowerRoundFiles } from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import { lobbyElements } from '../../../../src/renderer/src/studios/games/main-lobby/lobby-play';
import {
  fitMainLobby,
  mainLobbyPlace,
  visitCorner,
} from '../../../../src/renderer/src/tryit/games/main-lobby-visit';
import { gamesProjectOf } from '../../../../src/renderer/src/tryit/grounds';
import { modOf } from '../../gamehub/add-game-support';

const target = builtInTargets[0]?.target;
if (target === undefined) throw new Error('no target');

function simFiles(files: readonly OutputFile[]): Map<string, string | Uint8Array> {
  return new Map(
    files.map((file) => [
      file.path,
      file.contents instanceof Uint8Array ? file.contents : JSON.stringify(file.contents),
    ]),
  );
}

/** Try it on Empty sky over a mod with Spleef, King of the hill and the main lobby the hub made. */
async function tryItOnTheNight() {
  const project = await modOf(['spleef', 'king-of-the-hill'], target as never);
  const all = project.namespaces.flatMap((one) => one.elements);
  const lobbyElement = all.find((one) => one.kind === 'msm:main_lobby');
  if (lobbyElement === undefined) throw new Error('no main lobby');
  const elements = lobbyElements(project, lobbyElement);
  const files = await lowerRoundFiles(elements, target as never);
  const games = gamesProjectOf(project);
  const source = new LocalWorldSource({
    files: simFiles(files),
    target: target as unknown as LocalSourceTarget,
    games: { elements: [], templates: games.templates },
    seed: 7,
    logLimit: 50_000,
  });
  source.tick();
  const lobby = mainLobbyOf(elements as never);
  if (lobby === undefined) throw new Error('no main lobby facts');
  const spawn = (lobbyElement.data as { spawn: [number, number, number] }).spawn;
  return { source, lobby, lobbyElement, spawn, games };
}

const lines = (source: LocalWorldSource): string[] => source.lines.map((line) => line.text);

describe("Try it's main lobby visit (B903)", () => {
  it('watches the visit on the main lobby’s own platform, placed whole', async () => {
    const { source, lobby, lobbyElement, spawn, games } = await tryItOnTheNight();
    const place = mainLobbyPlace(lobby, spawn, lobbyElement.data);
    expect(place.building?.structure).toBe('demo:main_lobby/platform');
    const before = lines(source).length;
    const corner = fitMainLobby(source, place);
    // Every block of the platform stands in the area where the game puts it.
    const template = games.templates.get('demo:main_lobby/platform');
    if (template === undefined || place.building === undefined) throw new Error('no platform');
    const [bx, by, bz] = place.building.at;
    for (const [x, y, z] of template.blocks) {
      const pos = { x: bx + x - corner.x, y: by + y - corner.y, z: bz + z - corner.z };
      expect(source.world.inBounds(pos), `${x} ${y} ${z}`).toBe(true);
    }
    const under = { x: spawn[0] - corner.x, y: spawn[1] - 1 - corner.y, z: spawn[2] - corner.z };
    expect(source.world.get(under)).not.toBeNull();
    // No cut is said for the platform once the visit is in place.
    expect(
      lines(source)
        .slice(before)
        .filter((line) => line.includes('Platform')),
    ).toEqual([]);
    // The visit plays to everyone back in the main lobby.
    const run = new MainLobbyRun(source, lobby, spawn, { pick: 1 });
    run.begin();
    run.playToEnd();
    expect(run.step).toBe('back');
    run.stop();
  }, 120_000);

  it('a building bigger than the area: placed round the spawn and pads, its cut said once in plain words', async () => {
    const { source, lobby, lobbyElement, spawn } = await tryItOnTheNight();
    const place = mainLobbyPlace(lobby, spawn, lobbyElement.data);
    if (place.building === undefined) throw new Error('no building');
    const size = { x: source.world.sizeX, y: source.world.sizeY, z: source.world.sizeZ };
    // A platform as wide as the area pushes the corner back round the spawn and the pads.
    const wide = visitCorner(place, [size.x + 20, 3, 22], size);
    const fits = visitCorner(place, [24, 3, 22], size);
    expect(wide).not.toEqual(fits);
    expect(wide).toEqual(visitCorner({ spawn: place.spawn, pads: place.pads }, undefined, size));
    // The real platform with the area moved away from its east part: said once, in plain words.
    source.clear();
    const before = lines(source).length;
    const [x, y, z] = place.building.at;
    // The area's east edge two blocks short of the platform's (24 blocks across).
    source.functions.state.corner = { ...fits, x: x + 22 - size.x };
    source.functions.runLine(`place template ${place.building.structure} ${x} ${y} ${z}`, {
      quiet: true,
    });
    source.functions.runLine(`place template ${place.building.structure} ${x} ${y} ${z}`, {
      quiet: true,
    });
    const said = lines(source)
      .slice(before)
      .filter((line) => line.includes('Platform'));
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(
      /^Part of Platform is not placed here: the east 2 blocks of it lie outside the test area \(48 by 48 blocks across and 32 high\)\. In the game all of it is placed\.$/,
    );
    expect(forbiddenIn(said[0] ?? '')).toEqual([]);
  }, 120_000);
});
