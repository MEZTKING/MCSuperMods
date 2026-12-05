/**
 * "Practice players" in the panel "Your game" (B728, ADR 0132 D10): up to seven stand-in players
 * beside you, each with its hearts and team, and what each does now (walk to you or into an area,
 * hit or knock out another, break the block under another, leave, join); and **Watch a round**,
 * which plays the game type's round script on your own game (`gamehub/rounds/`) while you watch
 * from outside it. Everything goes through `source.practice`; the game's own functions answer.
 *
 * B745 adds what batch 2's games need: stop walking; say ready (or not) in a lobby that asks;
 * use or hit the nearest thing (an interaction, a mob) and shoot at it or at another player;
 * `/trigger` the mod's trigger scores; pick in the dialog on your screen (a vote); use an item a
 * score counts (a carrot on a stick); place and break a block beside them.
 *
 * B882 adds a third menu, "Game steps for …", with batch 3's steps from the game's own
 * mechanics (`gameChoicesFor`): take another team's flag home, hold a hill, mine in a mine,
 * sell, rank up, choose a kit, go home and choose a game on the main lobby; they run through
 * the rounds' `GameActions`, which also says the marks as they change (a flag taken, a hill
 * held, a mine emptied), drawn below the rows (`GameMarks.tsx`).
 */

import type { GamesProject, LocalWorldSource, PracticeAction, PracticeView } from '@msm/sim';
import { AREA_KIND, idWords, MAX_PRACTICE_PLAYERS, PREVIEW_PLAYER_NAME } from '@msm/sim';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import {
  flagsOf,
  GameActions,
  hasHome,
  hillsOf,
  kitChoicesOf,
  type MainLobbyFacts,
  mainLobbyOf,
  minesOf,
  type RoundFacts,
  RoundPlayer,
  type RoundRun,
  ranksOf,
  readyObjective,
  roundFactsOf,
  roundScriptFor,
  type ScriptAction,
  sellingOf,
} from '../../gamehub/rounds';
import { CHAT_COLOURS } from '../../liveviews/data/lines/text-component';
import { GameMarks } from './GameMarks';

/** Props of {@link PracticePlayers}. */
export interface PracticePlayersProps {
  readonly source: LocalWorldSource;
  readonly games: GamesProject;
  /** Something changed that the view should draw again. */
  onChanged(): void;
}

/** How often the rows follow the game while it runs (ticks). */
const REFRESH_TICKS = 5;

/** A player's hearts in words: "9 of 10 hearts", or why they have none. */
export function heartsWords(view: PracticeView): string {
  if (!view.online) return 'Away';
  if (view.dead) return 'Dead, back in a moment';
  // Health is in half hearts, as the hearts row counts it.
  const now = Math.ceil(view.health / 2);
  const most = Math.ceil(view.most / 2);
  return `${now} of ${most} ${most === 1 ? 'heart' : 'hearts'}`;
}

/** What else the panel can offer (B745): read from the game and the world as they are now. */
export interface PracticeOffers {
  /** The lobby's ready trigger, when the lobby asks players to say ready. */
  readonly ready?: string;
  /** The mod's trigger scores: scoreboard name and name in words. */
  readonly triggers: readonly { readonly objective: string; readonly name: string }[];
  /** The types of things in the world (interactions, mobs), once each. */
  readonly things: readonly string[];
  /** Items a score counts the use of (`minecraft.used:<item>`). */
  readonly usedItems: readonly string[];
  /** The choices of the dialog on your screen (its first input's options), or `[]` for any. */
  readonly dialog?: readonly { readonly id: string; readonly label: string }[];
}

const NO_OFFERS: PracticeOffers = { triggers: [], things: [], usedItems: [] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A score's scoreboard name from its element id: `<ns>.<path>` with `/` as `.`. */
const scoreName = (id: string): string => id.replace(':', '.').replaceAll('/', '.');

/** {@link PracticeOffers} of a game and its world now. */
export function practiceOffers(source: LocalWorldSource, games: GamesProject): PracticeOffers {
  const facts = roundFactsOf(games.elements);
  const triggers: { objective: string; name: string }[] = [];
  const usedItems: string[] = [];
  for (const element of games.elements) {
    if (element.kind !== 'msm:objective' || !isRecord(element.data)) continue;
    const criterion = typeof element.data.criterion === 'string' ? element.data.criterion : '';
    const name =
      typeof element.data.name === 'string' && element.data.name !== ''
        ? element.data.name
        : idWords(element.id);
    if (criterion === 'trigger') triggers.push({ objective: scoreName(element.id), name });
    const used = /^minecraft\.used:(.+)$/.exec(criterion)?.[1];
    if (used !== undefined) usedItems.push(used.replace('.', ':'));
  }
  const things = [
    ...new Set([...source.functions.state.games.things.values()].map((one) => one.type)),
  ].sort();
  const shown = source.functions.state.dialog;
  const inline = shown?.inline;
  const first = isRecord(inline) && Array.isArray(inline.inputs) ? inline.inputs[0] : undefined;
  const options =
    isRecord(first) && Array.isArray(first.options)
      ? first.options.flatMap((one) => {
          const option = isRecord(one) ? one : { id: one };
          const id = String(option.id ?? '');
          const display = option.display;
          const label =
            typeof display === 'string'
              ? display
              : isRecord(display) && typeof display.text === 'string'
                ? display.text
                : id;
          return id === '' ? [] : [{ id, label }];
        })
      : [];
  const ready = facts?.lobby?.ready === undefined ? undefined : readyObjective(facts);
  return {
    triggers,
    things,
    usedItems: [...new Set(usedItems)],
    ...(ready === undefined ? {} : { ready }),
    ...(shown === null ? {} : { dialog: options }),
  };
}

/** The choices of a row's "What … does" menu. */
export function choicesFor(
  view: PracticeView,
  others: readonly PracticeView[],
  areas: readonly { readonly id: string; readonly name: string }[],
  offers: PracticeOffers = NO_OFFERS,
): { readonly value: string; readonly label: string; readonly action: PracticeAction }[] {
  const who = view.name;
  if (!view.online) {
    return [{ value: 'join', label: 'Joins the game again', action: { do: 'join', who } }];
  }
  const out: { value: string; label: string; action: PracticeAction }[] = [
    {
      value: 'walk:me',
      label: 'Walks to you',
      action: { do: 'walk', who, to: { player: PREVIEW_PLAYER_NAME } },
    },
  ];
  if (view.walking) {
    out.push({ value: 'stop', label: 'Stops walking', action: { do: 'stop', who } });
  }
  if (offers.ready !== undefined) {
    out.push(
      {
        value: 'ready',
        label: 'Says ready',
        action: { do: 'trigger', who, objective: offers.ready, value: 1, how: 'set' },
      },
      {
        value: 'not-ready',
        label: 'Says not ready',
        action: { do: 'trigger', who, objective: offers.ready, value: 2, how: 'set' },
      },
    );
  }
  for (const area of areas) {
    out.push({
      value: `walk:${area.id}`,
      label: `Walks into ${area.name}`,
      action: { do: 'walk', who, to: { area: area.id } },
    });
  }
  for (const other of others) {
    if (other.name === who || !other.online) continue;
    const them = other.name === PREVIEW_PLAYER_NAME ? 'you' : other.name;
    out.push(
      {
        value: `hit:${other.name}`,
        label: `Hits ${them}`,
        action: { do: 'hit', who, target: other.name },
      },
      {
        value: `out:${other.name}`,
        label: `Knocks ${them} out`,
        action: { do: 'knock_out', who: other.name, by: who },
      },
      {
        value: `under:${other.name}`,
        label: `Breaks the block under ${them}`,
        action: { do: 'break_under', who, target: other.name },
      },
    );
  }
  out.push({ value: 'leave', label: 'Leaves the game', action: { do: 'leave', who } });
  return out;
}

/**
 * The choices of a row's second menu, "More for … " (B745): shooting, things, triggers, the
 * dialog, items that count, and placing or breaking a block. A menu of its own so the first
 * stays as short as batch 1 left it.
 */
export function moreChoicesFor(
  view: PracticeView,
  others: readonly PracticeView[],
  offers: PracticeOffers = NO_OFFERS,
): { readonly value: string; readonly label: string; readonly action: PracticeAction }[] {
  const who = view.name;
  if (!view.online) return [];
  const out: { value: string; label: string; action: PracticeAction }[] = [];
  for (const other of others) {
    if (other.name === who || !other.online) continue;
    const them = other.name === PREVIEW_PLAYER_NAME ? 'you' : other.name;
    out.push({
      value: `shoot:${other.name}`,
      label: `Shoots an arrow at ${them}`,
      action: { do: 'shoot', who, target: other.name },
    });
  }
  for (const type of offers.things) {
    const words = idWords(type).toLowerCase();
    out.push(
      {
        value: `use-thing:${type}`,
        label: `Uses the nearest ${words}`,
        action: { do: 'use_thing', who, type },
      },
      {
        value: `hit-thing:${type}`,
        label: `Hits the nearest ${words}`,
        action: { do: 'hit_thing', who, type },
      },
      {
        value: `shoot-thing:${type}`,
        label: `Shoots an arrow at the nearest ${words}`,
        action: { do: 'shoot', who, target: { thing: type } },
      },
    );
  }
  for (const trigger of offers.triggers) {
    if (trigger.objective === offers.ready) continue;
    out.push({
      value: `trigger:${trigger.objective}`,
      label: `Types /trigger for ${trigger.name}`,
      action: { do: 'trigger', who, objective: trigger.objective },
    });
  }
  if (offers.dialog !== undefined) {
    if (offers.dialog.length === 0) {
      out.push({
        value: 'pick',
        label: 'Presses the dialog’s button',
        action: { do: 'pick', who },
      });
    }
    for (const option of offers.dialog) {
      out.push({
        value: `pick:${option.id}`,
        label: `Picks ${option.label} in the dialog`,
        action: { do: 'pick', who, choice: option.id },
      });
    }
  }
  for (const item of offers.usedItems) {
    out.push({
      value: `use:${item}`,
      label: `Uses a ${idWords(item).toLowerCase()}`,
      action: { do: 'use', who, item },
    });
  }
  const [x, y, z] = view.pos;
  const beside: [number, number, number] = [Math.floor(x) + 1, Math.floor(y), Math.floor(z)];
  out.push(
    {
      value: 'place',
      label: 'Places a block beside them',
      action: { do: 'place', who, at: beside, block: 'minecraft:stone' },
    },
    {
      value: 'break',
      label: 'Breaks the block beside them',
      action: { do: 'break', who, at: beside },
    },
  );
  return out;
}

/**
 * The choices of a row's third menu, "Game steps for …" (B882): batch 3's steps, read from the
 * game's mechanics and the main lobby. Each is a round script's step, so the panel and a script
 * do the same thing.
 */
export function gameChoicesFor(
  view: PracticeView,
  facts: RoundFacts | undefined,
  lobby: MainLobbyFacts | undefined,
): { readonly value: string; readonly label: string; readonly action: ScriptAction }[] {
  const who = view.name;
  if (!view.online) return [];
  const out: { value: string; label: string; action: ScriptAction }[] = [];
  if (facts !== undefined) {
    const flags = flagsOf(facts);
    const own = flags.find((one) => one.team === view.team || one.teamId === view.team);
    for (const flag of flags) {
      if (flag.base === undefined || flag === own) continue;
      const words = `the ${flag.teamId.slice(flag.teamId.indexOf(':') + 1).replaceAll('_', ' ')} flag`;
      out.push({
        value: `carry:${flag.teamId}`,
        label: own === undefined ? `Takes ${words}` : `Takes ${words} home`,
        action: {
          do: 'carry',
          who,
          from: { flagOf: flag.teamId },
          to: own === undefined ? { flagOf: flag.teamId } : { baseOf: own.teamId },
          thing: words,
        },
      });
    }
    hillsOf(facts).forEach((hill, index) => {
      if (hill.box === undefined) return;
      out.push({
        value: `hold:${hill.id}`,
        label: `Holds ${hill.name} for 10 seconds`,
        action: { do: 'hold', who, at: { hill: index }, seconds: 10 },
      });
    });
    for (const mine of minesOf(facts)) {
      if (mine.box === undefined) continue;
      out.push({
        value: `mine:${mine.name}`,
        label: `Mines in ${mine.name}`,
        action: { do: 'mine', who, at: { mine: mine.name } },
      });
    }
    const selling = sellingOf(facts);
    if (selling !== undefined) {
      if (selling.ways.includes('trigger')) {
        out.push({ value: 'sell', label: 'Sells (/trigger)', action: { do: 'sell', who } });
      }
      if (selling.ways.includes('area') && selling.area !== undefined) {
        out.push({
          value: 'sell:area',
          label: 'Walks into the sell area',
          action: { do: 'sell', who, by: 'area' },
        });
      }
    }
    if (ranksOf(facts).length > 0) {
      out.push({ value: 'rank-up', label: 'Ranks up', action: { do: 'rank_up', who } });
    }
    for (const kit of kitChoicesOf(facts)) {
      out.push({
        value: `kit:${kit.kit}`,
        label: `Chooses the ${kit.name} kit`,
        action: { do: 'choose_kit', who, kit: kit.kit },
      });
    }
    if (hasHome(facts)) {
      out.push({ value: 'home', label: 'Goes home', action: { do: 'go_home', who } });
    }
  }
  for (const game of lobby?.games ?? []) {
    const how =
      lobby?.choose === 'vote' ? 'Votes for' : lobby?.choose === 'menu' ? 'Picks' : 'Walks onto';
    out.push({
      value: `game:${game.game}`,
      label:
        lobby?.choose === 'walk' || lobby?.choose === 'in_order'
          ? `${how} ${game.name}’s pad`
          : `${how} ${game.name}`,
      action: { do: 'choose_game', who, game: game.game },
    });
  }
  return out;
}

/** The practice players' rows and Watch a round; see the module comment. */
export function PracticePlayers(props: PracticePlayersProps) {
  const { source, games, onChanged } = props;
  const [, setVersion] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const [watching, setWatching] = useState<RoundPlayer | null>(null);
  const [result, setResult] = useState<RoundRun | null>(null);
  const watchRef = useRef<RoundPlayer | null>(null);
  watchRef.current = watching;
  const actionsRef = useRef<GameActions | null>(null);
  const refresh = (): void => {
    setVersion((n) => n + 1);
    onChanged();
  };

  // The rows follow the game every few ticks; a round being watched does its steps each tick.
  useEffect(() => {
    let ticks = 0;
    return source.subscribe((event) => {
      if (event.type !== 'entities') return;
      const round = watchRef.current;
      if (round !== null && !round.done) {
        round.afterTick();
        if (round.done) {
          setResult(round.result());
          setVersion((n) => n + 1);
          return;
        }
      } else actionsRef.current?.afterTick();
      ticks += 1;
      if (ticks % REFRESH_TICKS === 0) setVersion((n) => n + 1);
    });
  }, [source]);

  // Leaving Try it (or another project) stops a round being watched.
  useEffect(() => () => watchRef.current?.stop(), []);

  const facts = useMemo(() => roundFactsOf(games.elements), [games]);
  const lobby = useMemo(() => mainLobbyOf(games.elements), [games]);
  const script = facts === undefined ? undefined : roundScriptFor(facts.type);
  // B882: batch 3's steps from the menus, and the marks' lines while no round is watched.
  const actions = useMemo(() => {
    if (facts === undefined) return null;
    const made = new GameActions(source, facts, lobby);
    made.watchMarks();
    return made;
  }, [source, facts, lobby]);
  actionsRef.current = actions;
  const areas = useMemo(
    () =>
      games.elements
        .filter((element) => element.kind === AREA_KIND)
        .map((element) => {
          const data = element.data as { readonly name?: unknown };
          return {
            id: element.id,
            name:
              typeof data.name === 'string' && data.name !== '' ? data.name : idWords(element.id),
          };
        }),
    [games],
  );
  const views = source.practice.views();
  const offers = practiceOffers(source, games);
  const practice = views.filter((view) => view.name !== PREVIEW_PLAYER_NAME);
  const full = practice.length >= MAX_PRACTICE_PLAYERS;

  const act = (action: PracticeAction): void => {
    const outcome = source.practice.act(action);
    setSaid(outcome.ok ? null : outcome.said);
    refresh();
  };

  const watch = (): void => {
    if (facts === undefined || script === undefined) return;
    source.practice.removeAll();
    const round = new RoundPlayer(source, script, facts, lobby);
    round.begin();
    setResult(null);
    setWatching(round);
    refresh();
  };

  const stopWatching = (): void => {
    watching?.stop();
    setWatching(null);
    setResult(null);
    refresh();
  };

  return (
    <div data-testid="tryit-practice" className="flex flex-col gap-1 border-t border-border pt-1">
      <h4 className="font-medium">Practice players</h4>
      <p className="text-muted">
        Stand-ins who play beside you, so a kill, a team at work or a win can be seen here.
      </p>
      {views.map((view) => {
        const colour = view.colour === null ? undefined : CHAT_COLOURS[view.colour];
        const me = view.name === PREVIEW_PLAYER_NAME;
        const choices = me ? [] : choicesFor(view, views, areas, offers);
        const more = me ? [] : moreChoicesFor(view, views, offers);
        const steps = me ? [] : gameChoicesFor(view, facts, lobby);
        return (
          <div key={view.name} data-testid="tryit-practice-row" className="flex flex-col">
            <p className="flex justify-between gap-2">
              <span style={colour === undefined ? {} : { color: colour }}>
                {me ? 'You' : view.name}
                {view.team === null ? '' : ` (${view.team})`}
              </span>
              <span data-testid="tryit-practice-hearts">{heartsWords(view)}</span>
            </p>
            {!me && watching === null && (
              <span className="flex items-center gap-1">
                <select
                  aria-label={`What ${view.name} does`}
                  data-testid="tryit-practice-do"
                  className="min-w-0 flex-1 rounded border border-border bg-bg px-1"
                  value=""
                  onChange={(event) => {
                    const choice = choices.find((one) => one.value === event.target.value);
                    if (choice !== undefined) act(choice.action);
                  }}
                >
                  <option value="">What {view.name} does…</option>
                  {choices.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
                {more.length > 0 && (
                  <select
                    aria-label={`More for ${view.name}`}
                    data-testid="tryit-practice-more"
                    className="min-w-0 flex-1 rounded border border-border bg-bg px-1"
                    value=""
                    onChange={(event) => {
                      const choice = more.find((one) => one.value === event.target.value);
                      if (choice !== undefined) act(choice.action);
                    }}
                  >
                    <option value="">More for {view.name}…</option>
                    {more.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                )}
                {steps.length > 0 && (
                  <select
                    aria-label={`Game steps for ${view.name}`}
                    data-testid="tryit-practice-game"
                    className="min-w-0 flex-1 rounded border border-border bg-bg px-1"
                    value=""
                    onChange={(event) => {
                      const choice = steps.find((one) => one.value === event.target.value);
                      if (choice === undefined || actions === null) return;
                      setSaid(null);
                      actions.act(choice.action);
                      refresh();
                    }}
                  >
                    <option value="">Game steps for {view.name}…</option>
                    {steps.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  aria-label={`Send ${view.name} away`}
                  data-testid="tryit-practice-remove"
                  onClick={() => {
                    source.practice.remove(view.name);
                    refresh();
                  }}
                >
                  Remove
                </Button>
              </span>
            )}
          </div>
        );
      })}
      {actions?.hasMarks === true && (
        <GameMarks marks={watching === null ? actions.currentMarks() : watching.marks()} />
      )}
      {said !== null && (
        <p data-testid="tryit-practice-said" className="text-muted">
          {said}
        </p>
      )}
      {watching === null ? (
        <span className="flex flex-wrap gap-1">
          <Button
            data-testid="tryit-practice-add"
            disabled={full}
            onClick={() => {
              source.practice.add();
              refresh();
            }}
          >
            Add a practice player
          </Button>
          {script !== undefined && (
            <Button data-testid="tryit-practice-watch" onClick={watch}>
              Watch a round
            </Button>
          )}
        </span>
      ) : (
        <div data-testid="tryit-practice-round" className="flex flex-col gap-1">
          <p>
            {result === null
              ? (watching.caption ?? 'The round is starting…')
              : result.winners.length > 0
                ? `Round over: ${result.winners.join(' and ')} won.`
                : 'Round over.'}
          </p>
          <Button data-testid="tryit-practice-stop" onClick={stopWatching}>
            {result === null ? 'Stop watching' : 'Done'}
          </Button>
        </div>
      )}
      {full && watching === null && (
        <p className="text-muted">Seven practice players is the most Try it stands in.</p>
      )}
    </div>
  );
}
