/**
 * The hub's tab "Lobby" (ADR 0132; B732): where players wait before a round and how teams are
 * made: the game's Studio showing its lobby section alone (the hub's context says `part:
 * 'lobby'` to the Game Studio, so the hub imports no Studio file). A mod without a game is
 * handled by the shell.
 *
 * B889 (ADR 0132 D10, E2): once a mod has two or more games, the tab has two parts, the main lobby
 * first: **The main lobby** shows the Main lobby Studio (the mod's `msm:main_lobby`; with none yet,
 * **Make a main lobby** makes one listing every game, its platform and a pad a game, in one undo
 * step), and **<game>'s own lobby** the chosen game's lobby as before. Each part selects its thing
 * when it is opened; another thing opened from it brings a **Back to** button.
 *
 * B908 (F9, ADR 0132 D14 draft): above a game's own lobby, **A button that starts the round**: the
 * Redstone showroom's Start button (a stone button, two pieces of dust and a command block)
 * placed in the lobby's building at a picked place (or, with no lobby building, in a small
 * building of its own set as the lobby's), its command block running the game's start function;
 * one undo step. **Try the button** runs the building's redstone on the signal engine (the lazy
 * `StartRun` chunk). Nothing of `msm:game`'s lowering changes.
 *
 * Test ids: `game-hub-tab-lobby-view`, `game-hub-lobby-parts`, `game-hub-lobby-part-main`,
 * `game-hub-lobby-part-game`, `game-hub-make-main-lobby`, `game-hub-no-main-lobby`,
 * `game-hub-main-lobby-studio`, `game-hub-back-to-main-lobby`, `game-hub-lobby-studio`,
 * `game-hub-back-to-lobby`; B908: `lobby-start-button` (the part), `lobby-start-button-state`,
 * `lobby-start-button-place` (the place picker), `lobby-start-button-add`,
 * `lobby-start-button-make` (no lobby building yet), `lobby-start-button-error`,
 * `lobby-start-button-try` and `lobby-start-button-run` (the run, `StartRun`'s ids).
 *
 * @packageDocumentation
 */

import { ArrowLeft, Plus } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { buttonClass, tabTriggerClass } from '../../components/ui/Button';
import { inputClass } from '../../forms';
import { displayNameOf } from '../../session/plain-problems';
import { useBlocksItemsStudioHost } from '../../studios/blocks-items/host';
import { mainLobbyPlan } from '../add-game';
import {
  hasLobby,
  lobbyBuildingOf,
  lobbyButtonPlaces,
  lobbyButtonPlan,
  startButtonsIn,
} from '../command-blocks-model';
import { gamesOf, mainLobbyOf } from '../hub-model';
import { HubProvider, useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** The run of **Try the button**: a lazy chunk (it brings the signal engine). */
const StartRun = lazy(() => import('../redstone/StartRun'));

/** The "Lobby" tab. */
export function LobbyTab() {
  const hub = useHub();
  const games = useMemo(() => gamesOf(hub.project), [hub.project]);
  const [part, setPart] = useState<'main' | 'game'>('main');
  const several = games.length >= 2;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-lobby-view">
      <TabIntro tab="lobby" />
      {several && (
        <div
          role="tablist"
          aria-label="Lobbies"
          className="flex flex-wrap border-border border-b"
          data-testid="game-hub-lobby-parts"
        >
          <button
            type="button"
            role="tab"
            aria-selected={part === 'main'}
            data-state={part === 'main' ? 'active' : 'inactive'}
            className={tabTriggerClass}
            data-testid="game-hub-lobby-part-main"
            onClick={() => setPart('main')}
          >
            The main lobby
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={part === 'game'}
            data-state={part === 'game' ? 'active' : 'inactive'}
            className={tabTriggerClass}
            data-testid="game-hub-lobby-part-game"
            onClick={() => setPart('game')}
          >
            {hub.game === null ? 'A game’s own lobby' : `${displayNameOf(hub.game)}’s own lobby`}
          </button>
        </div>
      )}
      {several && part === 'main' ? <MainLobbyPart /> : <OwnLobbyPart several={several} />}
    </div>
  );
}

/** The chosen game's own lobby: its Studio's lobby section. */
function OwnLobbyPart(props: { several: boolean }) {
  const hub = useHub();
  const { game } = hub;
  const showing = game !== null && hub.selectedId === game.id;
  // With several games the part selects its game itself (the shell selects it otherwise).
  useEffect(() => {
    if (props.several && game !== null && hub.selectedId !== game.id) hub.onOpen(game.id, '/lobby');
  }, [props.several, game?.id]);
  return (
    <>
      {game !== null && hasLobby(game) && <LobbyStartButton />}
      {game !== null && !showing ? (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-hub-back-to-lobby"
          onClick={() => hub.onOpen(game.id, '/lobby')}
        >
          <ArrowLeft size={14} aria-hidden />
          Back to the lobby
        </button>
      ) : (
        <div className="min-w-0 flex-1" data-testid="game-hub-lobby-studio">
          <HubProvider value={{ ...hub, part: 'lobby' }}>{hub.studio}</HubProvider>
        </div>
      )}
    </>
  );
}

/** The run's one block: the start button's command block. */
const START_BLOCK_WORDS: readonly string[] = Object.freeze([
  'The command block that starts the round',
]);

const placeWords = (pos: readonly number[]): string => `On the floor at ${pos.join(', ')}`;

/** **A button that starts the round** (B908); see the module comment. */
function LobbyStartButton() {
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const placeId = useId();
  const { game } = hub;
  const facts = hub.library?.target ?? null;
  const building = useMemo(() => lobbyBuildingOf(hub.project, game), [hub.project, game]);
  const places = useMemo(() => (building === null ? [] : lobbyButtonPlaces(building)), [building]);
  const buttons = useMemo(
    () => (building === null || game === null ? [] : startButtonsIn(building, game)),
    [building, game],
  );
  const [place, setPlace] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [trying, setTrying] = useState(false);
  const canAdd = host?.applyChanges !== undefined && facts !== null && game !== null;
  const watch = buttons[0]?.pos;
  if (game === null) return null;
  const add = (at?: readonly number[]): void => {
    if (facts === null || host?.applyChanges === undefined) return;
    setFailed(null);
    try {
      const plan = lobbyButtonPlan(hub.project, game, facts, at);
      host.applyChanges(plan.items, plan.label, []).catch((error: unknown) => {
        setFailed(error instanceof Error ? error.message : String(error));
      });
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    }
  };
  const name = displayNameOf(game);
  return (
    <section
      aria-label="A button that starts the round"
      className="flex max-w-3xl flex-col gap-2 rounded border border-border p-3"
      data-testid="lobby-start-button"
    >
      <h3 className="font-semibold text-sm">A button that starts the round</h3>
      <p className="text-muted text-xs">
        The Redstone showroom’s start button: a stone button and two pieces of redstone dust lead to
        a command block that starts a round of {name} when the button is pressed. It is built into
        the lobby’s building, so it is placed with the lobby.
      </p>
      <p className="text-sm" data-testid="lobby-start-button-state">
        {building === null
          ? 'Your lobby has no building yet.'
          : buttons.length === 0
            ? 'The lobby’s building has no start button yet.'
            : buttons.length === 1
              ? 'The lobby’s building has a start button.'
              : `The lobby’s building has ${buttons.length} start buttons.`}
      </p>
      {canAdd && building === null && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="lobby-start-button-make"
          onClick={() => add()}
        >
          <Plus size={14} aria-hidden />
          Make a lobby building with the button
        </button>
      )}
      {canAdd && building !== null && places.length === 0 && (
        <p className="text-sm">
          There is no free floor 4 blocks long in the lobby’s building. Make room in its Studio
          first.
        </p>
      )}
      {canAdd && building !== null && places.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-0.5 text-xs">
            <label htmlFor={placeId} className="text-muted">
              Where it goes (the row runs east from the button)
            </label>
            <select
              id={placeId}
              className={inputClass}
              data-testid="lobby-start-button-place"
              value={Math.min(place, places.length - 1)}
              onChange={(event) => setPlace(Number(event.target.value))}
            >
              {places.map((pos, index) => (
                <option key={pos.join(',')} value={index}>
                  {placeWords(pos)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={buttonClass}
            data-testid="lobby-start-button-add"
            onClick={() => add(places[Math.min(place, places.length - 1)])}
          >
            <Plus size={14} aria-hidden />
            Put the button here
          </button>
        </div>
      )}
      {failed !== null && (
        <p className="text-error text-sm" role="alert" data-testid="lobby-start-button-error">
          The button was not added: {failed}
        </p>
      )}
      {building !== null && watch !== undefined && facts?.redstone !== undefined && (
        <>
          <button
            type="button"
            className={`${buttonClass} self-start`}
            aria-expanded={trying}
            data-testid="lobby-start-button-try"
            onClick={() => setTrying((before) => !before)}
          >
            {trying ? 'Stop trying it' : 'Try the button'}
          </button>
          {trying && (
            <Suspense fallback={<p className="text-muted text-sm">Loading the redstone…</p>}>
              <StartRun
                facts={facts.redstone}
                data={building.data}
                watch={watch}
                blocks={START_BLOCK_WORDS}
                {...(hub.project === null ? {} : { project: hub.project })}
                testId="lobby-start-button-run"
              />
            </Suspense>
          )}
        </>
      )}
    </section>
  );
}

/** The main lobby: its Studio, or **Make a main lobby** while the mod has none. */
function MainLobbyPart() {
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const lobby = useMemo(() => mainLobbyOf(hub.project), [hub.project]);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (lobby !== null && hub.selectedId !== lobby.id) hub.onOpen(lobby.id, null);
  }, [lobby?.id]);
  if (lobby === null) {
    const first = gamesOf(hub.project)[0];
    const plan =
      hub.project === null || first === undefined
        ? null
        : mainLobbyPlan(hub.project, first.id.slice(0, first.id.indexOf(':')));
    return (
      <div className="flex max-w-3xl flex-col gap-2" data-testid="game-hub-no-main-lobby">
        <p className="text-sm">
          Your mod has {gamesOf(hub.project).length} games. A main lobby is where players arrive and
          choose which one to play next; one game plays at a time.
        </p>
        {plan !== null && host?.applyChanges !== undefined && (
          <button
            type="button"
            className={`${buttonClass} self-start`}
            data-testid="game-hub-make-main-lobby"
            onClick={() => {
              host.applyChanges?.(plan.items, 'Make a main lobby', []).then(
                () => hub.onOpen(plan.mainLobbyId, null),
                (error: unknown) =>
                  setFailed(error instanceof Error ? error.message : String(error)),
              );
            }}
          >
            <Plus size={14} aria-hidden />
            Make a main lobby
          </button>
        )}
        {failed !== null && (
          <p className="text-error text-sm" role="alert">
            The main lobby was not made: {failed}
          </p>
        )}
      </div>
    );
  }
  return hub.selectedId !== lobby.id ? (
    <button
      type="button"
      className={`${buttonClass} self-start`}
      data-testid="game-hub-back-to-main-lobby"
      onClick={() => hub.onOpen(lobby.id, null)}
    >
      <ArrowLeft size={14} aria-hidden />
      Back to the main lobby
    </button>
  ) : (
    <div className="min-w-0 flex-1" data-testid="game-hub-main-lobby-studio">
      {hub.studio}
    </div>
  );
}
