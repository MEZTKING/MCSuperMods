/**
 * Main lobby Studio (ADR 0132 D10; plan `docs/PLAN-game-studio.md` B889) for `msm:main_lobby`,
 * loaded lazily by `./studios.tsx` once the games plugin lists the kind (`MAIN_LOBBY_KIND_LISTED`):
 * the place a mod with several games starts from.
 *
 * - The heading: the main lobby's name, **Watch a round** (in Try it, inside the hub) and **New
 *   here?**.
 * - **The lobby, played as you edit** (`main-lobby/LobbyView.tsx`): four practice players visit
 *   the lobby on its own files after each edit and choose the game named above the view.
 * - **Where it is**: its name, where players arrive and its building; its area in More options.
 * - **Games**: the games as cards in order, each with its name and its icon, moved up or down,
 *   taken out or added; a game's pad is picked on the view from above (a click on an area makes it
 *   the pad, a click on open floor moves the pad there) or from the list. Ids are in More options.
 * - **How players choose**: the four ways in plain words, with the menu's item or the vote's time.
 * - **After a round**: where everyone goes, the board on the sidebar and the welcome line.
 *
 * Every field of the kind is reachable with every More options open (`data-field` names the
 * schema's paths, as the Game Studio's do). Each game's `behind` is written from this list by the
 * plugin's expander, never here.
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import { ArrowDown, ArrowUp, Eye, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { InMore } from '../../components/ui/MoreOptions';
import { typingKey } from '../../forms/context';
import { createItem, gameIcon, updateItem } from '../../gamehub/add-game';
import { useHub } from '../../gamehub/tabs/shared/hub-context';
import { asObject, pathSetter } from '../blocks-items/blocks-items-model';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { CheckField, TextField } from '../blocks-items/parts';
import { ChoiceField } from '../entities/MobKindSection';
import { NumberField } from '../structures/pickers';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import { At } from './game-sections/fields';
import { elementsOf, objectOf, textOf } from './games-model';
import { LobbyView, padColour } from './main-lobby/LobbyView';
import {
  AFTER_LABELS,
  AFTER_ROUND,
  areaAt,
  CHOOSE_LABELS,
  CHOOSE_WAYS,
  CHOOSE_WORDS,
  type ChooseWayName,
  listedOf,
  lobbySceneOf,
  MENU_ITEM_DEFAULT,
  movedBox,
  NEW_PAD_SIZE,
  VOTE_SECONDS_DEFAULT,
} from './main-lobby/lobby-model';
import { NamedIdField, PosField, ThingField } from './pickers';
import { GamesStudioShell } from './shell';

/** The local storage key: whether the main lobby's New here? was dismissed. */
export const MAIN_LOBBY_NEW_HERE_KEY = 'msm.main-lobby-studio-new-here.v1';

/** The most games a main lobby lists (the schema's). */
const MOST_GAMES = 12;

type Setter = ReturnType<typeof pathSetter>;

/** A game's name as players see it in the main lobby. */
function shownName(entry: { game: string; name: string }, games: readonly Element[]): string {
  if (entry.name !== '') return entry.name;
  const game = games.find((one) => one.id === entry.game);
  return textOf(objectOf(game?.data).name) || entry.game.slice(entry.game.indexOf(':') + 1);
}

function NewHere() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return globalThis.localStorage?.getItem(MAIN_LOBBY_NEW_HERE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  if (dismissed) return null;
  return (
    <aside
      aria-label="New here?"
      data-testid="main-lobby-new-here"
      className="flex items-start gap-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm"
    >
      <b className="shrink-0">New here?</b>
      <span className="flex-1">
        A main lobby is where players arrive when your mod has several games. They choose the next
        game here, play its round and come back; one game plays at a time.
      </span>
      <button
        type="button"
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted hover:bg-bg hover:text-text"
        data-testid="main-lobby-new-here-dismiss"
        onClick={() => {
          setDismissed(true);
          try {
            globalThis.localStorage?.setItem(MAIN_LOBBY_NEW_HERE_KEY, 'true');
          } catch {
            // Storage is unavailable: the tip comes back next time.
          }
        }}
      >
        <X size={12} aria-hidden />
        Got it
      </button>
    </aside>
  );
}

/** The Main lobby Studio. */
export default function MainLobbyStudio(props: StudioProps) {
  const { element, project, target } = props;
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const data = asObject(element.data);
  const set = pathSetter(element.data, props.onChange);
  const games = useMemo(() => elementsOf(project, 'msm:game'), [project]);
  const listed = listedOf(element);
  const names = listed.map((entry) => shownName(entry, games));
  const [pick, setPick] = useState(1);
  const [picking, setPicking] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const scene = useMemo(() => lobbySceneOf(project, element), [project, element]);
  const way = (CHOOSE_WAYS as readonly string[]).includes(textOf(data.choose))
    ? (textOf(data.choose) as ChooseWayName)
    : 'walk';
  const shownPick = Math.min(Math.max(1, pick), Math.max(1, listed.length));

  /** A click on the view while a game's pad is being picked. */
  const onPick = (x: number, z: number): void => {
    if (picking === null) return;
    const entry = listed[picking];
    if (entry === undefined) return;
    const hit = areaAt(scene, x, z);
    if (hit !== undefined && hit.id !== entry.pad) {
      set(['games', picking, 'pad'], hit.id);
      setMessage(`${names[picking]}’s pad is now ${hit.name}.`);
      setPicking(null);
      return;
    }
    if (host?.applyChanges === undefined) {
      setMessage('Pick one of the areas drawn on the view.');
      return;
    }
    const all = project.namespaces.flatMap((one) => one.elements);
    const pad = all.find((one) => one.id === entry.pad && one.kind === 'msm:area');
    const y = Array.isArray(data.spawn) && typeof data.spawn[1] === 'number' ? data.spawn[1] : 0;
    if (pad !== undefined) {
      const box = objectOf(pad.data);
      const from = Array.isArray(box.from) ? (box.from as number[]) : [x, y, z];
      const to = Array.isArray(box.to) ? (box.to as number[]) : from;
      const moved = movedBox(
        { from: from as [number, number, number], to: to as [number, number, number] },
        x,
        z,
      );
      host.applyChanges([updateItem(pad, { ...box, ...moved } as Json)], 'Move a pad', []).then(
        () => setMessage(`${names[picking]}’s pad moved.`),
        (error: unknown) => setMessage(error instanceof Error ? error.message : String(error)),
      );
    } else {
      const namespace = element.id.slice(0, element.id.indexOf(':'));
      const path = entry.game.slice(entry.game.indexOf(':') + 1).replaceAll(/[^a-z0-9_]+/g, '_');
      let id = `${namespace}:main_lobby/pad_${path}`;
      for (let n = 2; all.some((one) => one.id === id); n += 1) {
        id = `${namespace}:main_lobby/pad_${path}_${n}`;
      }
      const area = {
        name: `Pad of ${names[picking]}`,
        dimension: 'minecraft:overworld',
        from: [x, y, z],
        to: [x + NEW_PAD_SIZE - 1, y, z + NEW_PAD_SIZE - 1],
      };
      const games2 = listed.map((one, n) => (n === picking ? { ...one, pad: id } : one));
      host
        .applyChanges(
          [
            createItem({ id, kind: 'msm:area', data: area }),
            updateItem(element, { ...data, games: entriesOf(games2) } as Json),
          ],
          'Make a pad',
          [],
        )
        .then(
          () => setMessage(`${names[picking]} has a pad now.`),
          (error: unknown) => setMessage(error instanceof Error ? error.message : String(error)),
        );
    }
    setPicking(null);
  };

  return (
    <GamesStudioShell studio={props} label="Main lobby Studio" testId="main-lobby">
      <header className="flex flex-col gap-1" data-testid="main-lobby-header">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 font-semibold text-lg" data-testid="main-lobby-heading">
            {textOf(data.name) || 'Main lobby'}
          </h2>
          {hub.actions.onWatchMainLobby !== undefined && (
            <button
              type="button"
              className={buttonClass}
              data-testid="main-lobby-watch"
              onClick={() => hub.actions.onWatchMainLobby?.(element.id)}
            >
              <Eye size={14} aria-hidden />
              Watch a round
            </button>
          )}
        </div>
        <p className="text-sm" data-testid="main-lobby-sentence">
          Players arrive here and choose which of your {listed.length} games to play next. Change
          any part below; the live view plays a visit as you edit.
        </p>
      </header>
      <NewHere />
      <Section
        title="The lobby, played as you edit"
        testId="main-lobby-live"
        why="Practice players visit your main lobby; they visit again after every change."
      >
        {listed.length >= 2 && (
          <ChoiceField
            label="The practice players choose"
            value={String(shownPick)}
            choices={listed.map((_unused, n) => String(n + 1))}
            labels={Object.fromEntries(names.map((name, n) => [String(n + 1), name]))}
            testId="main-lobby-pick"
            onChange={(value) => setPick(Number(value ?? '1'))}
          />
        )}
        <LobbyView
          project={project}
          lobby={element}
          target={target}
          pick={shownPick}
          names={names}
          picking={picking !== null}
          onPick={onPick}
        />
        {picking !== null && (
          <p className="text-sm" data-testid="main-lobby-picking" role="status">
            Click an area on the view to make it {names[picking]}’s pad, or open floor to move the
            pad there.{' '}
            <button
              type="button"
              className="underline"
              data-testid="main-lobby-picking-cancel"
              onClick={() => setPicking(null)}
            >
              Stop
            </button>
          </p>
        )}
        {message !== null && (
          <p className="text-muted text-sm" data-testid="main-lobby-message" role="status">
            {message}
          </p>
        )}
      </Section>
      <PlaceSection studio={props} set={set} />
      <Section
        title="Games"
        testId="main-lobby-games"
        why="The games players choose from, in order."
      >
        <ol
          className="flex flex-col gap-2"
          data-testid="main-lobby-game-list"
          data-pointer="/games"
        >
          {listed.map((entry, n) => (
            <GameCard
              key={`${entry.game}-${n}`}
              studio={props}
              set={set}
              listed={listed}
              n={n}
              name={names[n] ?? ''}
              games={games}
              picking={picking === n}
              onPicking={() => setPicking(picking === n ? null : n)}
            />
          ))}
        </ol>
        <AddGame studio={props} set={set} listed={listed} games={games} />
      </Section>
      <ChooseSection studio={props} set={set} way={way} />
      <AfterSection studio={props} set={set} />
    </GamesStudioShell>
  );
}

/** The listed entries as the data holds them (empty parts left out). */
function entriesOf(
  listed: readonly { game: string; name: string; icon: string; pad: string }[],
): Json[] {
  return listed.map((one) => ({
    game: one.game,
    ...(one.name === '' ? {} : { name: one.name }),
    icon: one.icon === '' ? 'minecraft:compass' : one.icon,
    ...(one.pad === '' ? {} : { pad: one.pad }),
  }));
}

/** **Where it is**: name, spawn, building; the area in More options. */
function PlaceSection(props: { studio: StudioProps; set: Setter }) {
  const { studio, set } = props;
  const data = asObject(studio.element.data);
  const building = objectOf(data.building);
  return (
    <Section title="Where it is" testId="main-lobby-place" why="Where players arrive and wait.">
      <At field="name" pointer="/name">
        <TextField
          label="Name players see"
          value={data.name}
          testId="main-lobby-name"
          placeholder="Main lobby"
          onCommit={(value) => set(['name'], value ?? 'Main lobby', typingKey('/name'))}
        />
      </At>
      <At field="spawn" pointer="/spawn">
        <PosField
          label="Where players arrive"
          value={data.spawn}
          testId="main-lobby-spawn"
          onCommit={(pos) => set(['spawn'], pos)}
        />
      </At>
      <div data-field="building" data-pointer="/building" className="flex flex-col gap-2">
        <At field="building.structure" pointer="/building/structure">
          <NamedIdField
            project={studio.project}
            label="Its building"
            value={textOf(building.structure)}
            registry="minecraft:structure_template"
            kinds={['minecraft:structure_template']}
            testId="main-lobby-building"
            emptyLabel="None: the floor is the land"
            suggest={studio.suggest}
            onChange={(value) =>
              set(
                ['building'],
                value === undefined
                  ? undefined
                  : {
                      structure: value,
                      at: Array.isArray(building.at) ? building.at : (data.spawn ?? [0, 64, 0]),
                    },
              )
            }
          />
        </At>
        {data.building !== undefined && (
          <At field="building.at" pointer="/building/at">
            <PosField
              label="Its corner"
              value={building.at}
              testId="main-lobby-building-at"
              onCommit={(pos) => set(['building', 'at'], pos)}
            />
          </At>
        )}
      </div>
      <InMore fallbackKey="main-lobby-place">
        <At field="area" pointer="/area">
          <NamedIdField
            project={studio.project}
            label="Players who walk out of this area are put back"
            value={textOf(data.area)}
            registry="msm:area"
            kinds={['msm:area']}
            testId="main-lobby-area"
            emptyLabel="Nowhere: they may walk away"
            suggest={studio.suggest}
            onChange={(value) => set(['area'], value)}
          />
        </At>
        {data.building === undefined && (
          <At field="building.at" pointer="/building/at">
            <p className="text-muted text-xs">Choose a building first to set its corner.</p>
          </At>
        )}
      </InMore>
    </Section>
  );
}

/** One game's card: its name, icon and pad; moved, taken out; its id in More options. */
function GameCard(props: {
  studio: StudioProps;
  set: Setter;
  listed: readonly { game: string; name: string; icon: string; pad: string }[];
  n: number;
  name: string;
  games: readonly Element[];
  picking: boolean;
  onPicking(): void;
}) {
  const { studio, set, listed, n } = props;
  const entry = listed[n];
  if (entry === undefined) return null;
  const all = studio.project.namespaces.flatMap((one) => one.elements);
  const pad = all.find((one) => one.id === entry.pad);
  const move = (to: number) => {
    const next = [...listed];
    const [taken] = next.splice(n, 1);
    if (taken === undefined) return;
    next.splice(to, 0, taken);
    set(['games'], entriesOf(next));
  };
  return (
    <li
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid={`main-lobby-game-${n}`}
      data-pointer={`/games/${n}`}
      data-game-id={entry.game}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden
          className="inline-block size-3 rounded-sm"
          style={{ background: padColour(n) }}
        />
        <b className="flex-1" data-testid={`main-lobby-game-${n}-title`}>
          {n + 1}. {props.name}
        </b>
        <button
          type="button"
          className={buttonClass}
          aria-label={`Move ${props.name} up`}
          disabled={n === 0}
          data-testid={`main-lobby-game-${n}-up`}
          onClick={() => move(n - 1)}
        >
          <ArrowUp size={14} aria-hidden />
        </button>
        <button
          type="button"
          className={buttonClass}
          aria-label={`Move ${props.name} down`}
          disabled={n === listed.length - 1}
          data-testid={`main-lobby-game-${n}-down`}
          onClick={() => move(n + 1)}
        >
          <ArrowDown size={14} aria-hidden />
        </button>
        <button
          type="button"
          className={buttonClass}
          aria-label={`Take ${props.name} out`}
          disabled={listed.length <= 2}
          title={listed.length <= 2 ? 'A main lobby needs two games.' : undefined}
          data-testid={`main-lobby-game-${n}-remove`}
          onClick={() => set(['games'], entriesOf(listed.filter((_unused, at) => at !== n)))}
        >
          <Trash2 size={14} aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <At field="games[].name" pointer={`/games/${n}/name`}>
          <TextField
            label="Name players see"
            value={entry.name}
            placeholder={props.name}
            testId={`main-lobby-game-${n}-name`}
            onCommit={(value) =>
              set(
                ['games', n, 'name'],
                value === '' ? undefined : value,
                typingKey(`/games/${n}/name`),
              )
            }
          />
        </At>
        <At field="games[].icon" pointer={`/games/${n}/icon`}>
          <ThingField
            project={studio.project}
            target={studio.target}
            sort="item"
            label="Its icon"
            value={entry.icon}
            testId={`main-lobby-game-${n}-icon`}
            suggest={studio.suggest}
            onChange={(value) => set(['games', n, 'icon'], value ?? 'minecraft:compass')}
          />
        </At>
      </div>
      <At field="games[].pad" pointer={`/games/${n}/pad`}>
        <div className="flex flex-wrap items-end gap-2">
          <NamedIdField
            project={studio.project}
            label="Its pad"
            value={entry.pad}
            registry="msm:area"
            kinds={['msm:area']}
            testId={`main-lobby-game-${n}-pad`}
            emptyLabel="No pad"
            suggest={studio.suggest}
            onChange={(value) => set(['games', n, 'pad'], value)}
          />
          <button
            type="button"
            className={buttonClass}
            aria-pressed={props.picking}
            data-testid={`main-lobby-game-${n}-pick-pad`}
            onClick={props.onPicking}
          >
            {props.picking ? 'Stop choosing' : 'Choose its pad on the view'}
          </button>
        </div>
        {entry.pad !== '' && pad === undefined && (
          <p className="text-warning text-xs">This pad is not in your mod: choose another.</p>
        )}
      </At>
      <InMore fallbackKey={`main-lobby-game-${n}`}>
        <At field="games[].game" pointer={`/games/${n}/game`}>
          <ChoiceField
            label="The game"
            value={entry.game}
            choices={props.games.map((one) => one.id as string)}
            labels={Object.fromEntries(
              props.games.map((one) => [
                one.id,
                `${textOf(objectOf(one.data).name) || one.id} (${one.id})`,
              ]),
            )}
            testId={`main-lobby-game-${n}-game`}
            onChange={(value) => {
              if (value !== undefined) set(['games', n, 'game'], value);
            }}
          />
        </At>
      </InMore>
    </li>
  );
}

/** **Add a game**: one of the mod's games not listed yet. */
function AddGame(props: {
  studio: StudioProps;
  set: Setter;
  listed: readonly { game: string; name: string; icon: string; pad: string }[];
  games: readonly Element[];
}) {
  const left = props.games.filter((one) => !props.listed.some((entry) => entry.game === one.id));
  if (props.listed.length >= MOST_GAMES) {
    return (
      <p className="text-muted text-xs" data-testid="main-lobby-games-full">
        A main lobby lists twelve games at most.
      </p>
    );
  }
  if (left.length === 0) {
    return (
      <p className="text-muted text-xs" data-testid="main-lobby-games-all">
        Every game in your mod is listed. Make another game in the hub’s Game tab to add it here.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-2" data-testid="main-lobby-add">
      {left.map((game) => (
        <button
          key={game.id}
          type="button"
          className={buttonClass}
          data-testid="main-lobby-add-game"
          data-game-id={game.id}
          onClick={() =>
            props.set(
              ['games'],
              entriesOf([
                ...props.listed,
                { game: game.id, name: '', icon: gameIcon(game as never), pad: '' },
              ]),
            )
          }
        >
          <Plus size={14} aria-hidden />
          Add {textOf(objectOf(game.data).name) || game.id}
        </button>
      ))}
    </div>
  );
}

/** **How players choose**: the four ways, and the menu's item or the vote's time. */
function ChooseSection(props: { studio: StudioProps; set: Setter; way: ChooseWayName }) {
  const { studio, set, way } = props;
  const data = asObject(studio.element.data);
  const menu = objectOf(data.menu_item);
  const menuFields = (
    <div className="flex flex-wrap items-end gap-3" data-testid="main-lobby-menu-item">
      <At field="menu_item.name" pointer="/menu_item/name">
        <TextField
          label="The menu item’s name"
          value={menu.name}
          placeholder={MENU_ITEM_DEFAULT.name}
          testId="main-lobby-menu-name"
          onCommit={(value) =>
            set(
              ['menu_item'],
              value === undefined || value === ''
                ? undefined
                : {
                    name: value,
                    slot: typeof menu.slot === 'number' ? menu.slot : MENU_ITEM_DEFAULT.slot,
                  },
              typingKey('/menu_item/name'),
            )
          }
        />
      </At>
      <At field="menu_item.slot" pointer="/menu_item/slot">
        <NumberField
          label="Hotbar slot (1 to 9)"
          value={(typeof menu.slot === 'number' ? menu.slot : MENU_ITEM_DEFAULT.slot) + 1}
          integer
          testId="main-lobby-menu-slot"
          onCommit={(value) => {
            if (value === undefined) return;
            set(['menu_item'], {
              name: textOf(menu.name) || MENU_ITEM_DEFAULT.name,
              slot: Math.min(8, Math.max(0, value - 1)),
            });
          }}
        />
      </At>
    </div>
  );
  const voteField = (
    <At field="vote_seconds" pointer="/vote_seconds">
      <NumberField
        label="Seconds to vote"
        value={typeof data.vote_seconds === 'number' ? data.vote_seconds : VOTE_SECONDS_DEFAULT}
        integer
        testId="main-lobby-vote-seconds"
        onCommit={(value) =>
          set(['vote_seconds'], value === undefined ? undefined : Math.min(300, Math.max(5, value)))
        }
      />
    </At>
  );
  return (
    <Section
      title="How players choose"
      testId="main-lobby-choose"
      why="How the next game is picked."
    >
      <At field="choose" pointer="/choose">
        <fieldset className="flex flex-col gap-1.5" data-testid="main-lobby-ways">
          <legend className="sr-only">How players choose</legend>
          {CHOOSE_WAYS.map((one) => (
            <label key={one} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name={`main-lobby-choose-${studio.element.id}`}
                checked={way === one}
                data-testid={`main-lobby-way-${one}`}
                onChange={() => set(['choose'], one)}
                className="mt-1"
              />
              <span className="flex flex-col">
                <b>{CHOOSE_LABELS[one]}</b>
                <span className="text-muted text-xs">{CHOOSE_WORDS[one]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </At>
      {way === 'menu' && menuFields}
      {way === 'vote' && voteField}
      <InMore fallbackKey="main-lobby-choose">
        {way !== 'menu' && menuFields}
        {way !== 'vote' && voteField}
      </InMore>
    </Section>
  );
}

/** **After a round**: where everyone goes, the board and the welcome line. */
function AfterSection(props: { studio: StudioProps; set: Setter }) {
  const { studio, set } = props;
  const data = asObject(studio.element.data);
  const board = objectOf(data.board);
  const after = textOf(data.after_round) || 'back_here';
  const boardTitle = (
    <At field="board.title" pointer="/board/title">
      <TextField
        label="The board’s title"
        value={board.title}
        placeholder="Games"
        testId="main-lobby-board-title"
        onCommit={(value) =>
          set(
            ['board'],
            value === undefined || value === '' ? undefined : { title: value },
            typingKey('/board/title'),
          )
        }
      />
    </At>
  );
  return (
    <Section title="After a round" testId="main-lobby-after" why="What happens when a round ends.">
      <At field="after_round" pointer="/after_round">
        <ChoiceField
          label="When a round ends"
          value={after}
          choices={AFTER_ROUND}
          labels={AFTER_LABELS}
          testId="main-lobby-after-round"
          onChange={(value) => set(['after_round'], value ?? 'back_here')}
        />
      </At>
      <div data-field="board" data-pointer="/board" className="flex flex-col gap-1">
        <CheckField
          label="Show a board on the sidebar with each game and its players or votes"
          checked={data.board !== undefined}
          testId="main-lobby-board"
          onChange={(checked) => set(['board'], checked ? { title: 'Games' } : undefined)}
        />
        {data.board !== undefined && boardTitle}
      </div>
      <At field="welcome" pointer="/welcome">
        <TextField
          label="Said to each player who arrives"
          value={data.welcome}
          placeholder="Walk onto a game’s pad to choose it."
          testId="main-lobby-welcome"
          onCommit={(value) =>
            set(['welcome'], value === '' ? undefined : value, typingKey('/welcome'))
          }
        />
      </At>
      {data.board === undefined && <InMore fallbackKey="main-lobby-after">{boardTitle}</InMore>}
    </Section>
  );
}
