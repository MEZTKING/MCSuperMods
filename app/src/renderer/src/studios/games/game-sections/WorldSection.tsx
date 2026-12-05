/**
 * **The world** (ADR 0132; plan `docs/PLAN-game-studio.md` B887, E6): the world a Skyblock or One
 * block game is played in, read from the mod's `msm:world_setup` (the empty sky, the shared start
 * island, how players start); nothing of it is stored in the game. Shown in the Game Studio of a
 * game of the type `skyblock` or `one_block` ({@link shownFor}).
 *
 * Its live view is the World Setup Studio's own, small: the world in words and the start island
 * from above with where players start on it, following every edit of the world setup; **Open its
 * Studio** opens the world setup (in the hub, beside the game). With **An island each** on and a
 * shared start island still placed, it says so (the game's check says the same,
 * `games.own-islands.shared-start`).
 *
 * @packageDocumentation
 */

import { buttonClass } from '../../../components/ui/Button';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import { useUiStore } from '../../../store/ui-store';
import { Section } from '../../worldgen/parts';
import {
  DIFFICULTY_LABELS,
  elementsOf,
  GAME_MODE_LABELS,
  type JsonObject,
  OTHER_DIMENSION_LABELS,
  objectOf,
  posOf,
  startFootprint,
  textOf,
  WORLD_SETUP_KIND,
  WORLD_TYPE_LABELS,
  worldSetupName,
} from '../games-model';
import type { GameParts } from './fields';
import { mechanicsOf } from './game-model';

/** Whether the Game Studio shows the section: `true` since B887. */
export const LISTED = true;

/** The game types the section is for. */
const TYPES: readonly string[] = ['skyblock', 'one_block'];

/** Whether the section is shown for `parts`' game. */
export const shownFor = (parts: GameParts): boolean => TYPES.includes(textOf(parts.game.type));

/** Opens a thing's Studio: beside the game in the hub, else in the editor. */
export function useOpenThing(): (id: string) => void {
  const hub = useHub();
  return (id) => {
    if (hub.project !== null) hub.onOpen(id, null);
    else useUiStore.getState().select(id as `${string}:${string}`);
  };
}

/** **Open its Studio** for the thing `id`. */
export function OpenItsStudio(props: { id: string; testId: string }) {
  const open = useOpenThing();
  return (
    <button
      type="button"
      className={`${buttonClass} self-start`}
      data-testid={props.testId}
      onClick={() => open(props.id)}
    >
      Open its Studio
    </button>
  );
}

/** The world setup in words: "Empty sky; the Nether as normal; players start in survival." */
export function worldWords(data: JsonObject): string {
  const world = objectOf(data.world);
  const type = WORLD_TYPE_LABELS[textOf(world.type)] ?? 'As normal';
  const nether = OTHER_DIMENSION_LABELS[textOf(world.nether)] ?? 'As normal';
  const end = OTHER_DIMENSION_LABELS[textOf(world.end)] ?? 'As normal';
  const mode = GAME_MODE_LABELS[textOf(data.game_mode)] ?? 'Survival';
  const difficulty = DIFFICULTY_LABELS[textOf(data.difficulty)] ?? 'Normal';
  return `${type}; the Nether ${nether.toLowerCase()}, the End ${end.toLowerCase()}; players start in ${mode.toLowerCase()} on ${difficulty.toLowerCase()}.`;
}

/** The start island from above with where players start, small. */
function StartFromAbove(props: { parts: GameParts; data: JsonObject }) {
  const footprint = startFootprint(props.parts.studio.project, props.data);
  if (footprint === null) {
    return (
      <p className="text-muted text-xs" data-testid="game-sky-world-no-start">
        No shared start island: players start where the world puts them.
      </p>
    );
  }
  const at = posOf(objectOf(props.data.start).at, [0, 64, 0]);
  if (footprint.size === null) {
    return (
      <p className="text-muted text-xs" data-testid="game-sky-world-start">
        The start is {footprint.structure}, placed at {at.join(' ')}.
      </p>
    );
  }
  const [sx, , sz] = footprint.size;
  const cell = Math.max(3, Math.min(10, Math.floor(120 / Math.max(sx, sz, 1))));
  const [px, , pz] = footprint.spawn;
  return (
    <figure className="flex flex-col gap-1">
      <svg
        role="img"
        aria-label="The start island from above"
        data-testid="game-sky-world-start-picture"
        width={sx * cell}
        height={sz * cell}
        className="rounded bg-[#2b3a24]"
      >
        {Array.from({ length: sx * sz }, (_unused, n) => (
          <rect
            key={n}
            x={(n % sx) * cell}
            y={Math.floor(n / sx) * cell}
            width={cell}
            height={cell}
            fill="rgba(140, 200, 120, 0.35)"
            stroke="rgba(0, 0, 0, 0.2)"
          />
        ))}
        {px >= 0 && px < sx && pz >= 0 && pz < sz && (
          <circle
            cx={(px + 0.5) * cell}
            cy={(pz + 0.5) * cell}
            r={Math.max(1.5, cell / 3)}
            fill="#ffdc78"
            data-testid="game-sky-world-spawn"
          />
        )}
      </svg>
      <figcaption className="text-muted text-xs" data-testid="game-sky-world-start">
        The shared start island, {footprint.size.join(' × ')} blocks, placed at {at.join(' ')} when
        the first player joins; the dot is where players start.
      </figcaption>
    </figure>
  );
}

/** **The world**. */
export function WorldSection(props: { parts: GameParts }) {
  const hub = useHub();
  if (!shownFor(props.parts)) return null;
  const { project } = props.parts.studio;
  const setup = elementsOf(project, WORLD_SETUP_KIND)[0];
  const islands = mechanicsOf(props.parts.game).some((one) => one.type === 'own_islands');
  return (
    <Section
      title="The world"
      testId="game-sky-world"
      why="The world your game is played in, from your world setup."
    >
      {setup === undefined ? (
        <div className="flex flex-col gap-2" data-testid="game-sky-world-none">
          <p className="text-muted text-sm">
            Your mod has no world setup, so the game is played in the world you put it in.
          </p>
          {hub.project !== null && (
            <button
              type="button"
              className={`${buttonClass} self-start`}
              data-testid="game-sky-world-make"
              onClick={() => hub.onMakeNew(WORLD_SETUP_KIND)}
            >
              Make a world setup
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2" data-testid="game-sky-world-live">
          <p className="text-sm" data-testid="game-sky-world-words">
            <span className="font-medium">{worldSetupName(setup.id)}</span>:{' '}
            {worldWords(objectOf(setup.data))}
          </p>
          <StartFromAbove parts={props.parts} data={objectOf(setup.data)} />
          {islands && objectOf(setup.data).start !== undefined && (
            <p className="text-xs" data-testid="game-sky-world-shared">
              Every player gets an island of their own, but your world setup still places its shared
              start island: players land there first. Take the start out in its Studio, or keep it
              as a place to meet.
            </p>
          )}
          <OpenItsStudio id={setup.id} testId="game-sky-world-open" />
        </div>
      )}
    </Section>
  );
}
