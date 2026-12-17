/**
 * Game Studio (ADR 0132 D1; B732) for `msm:game`, loaded lazily by `./studios.tsx`: the mock-up's
 * set-up screen (plan section 12). The game's name and its type's sentence, **Try it** and
 * **Play my game** (inside the Game and map Studio), **New here?** for its type, the live round
 * (`RoundView`: practice players play a round on the game's own files, with **What it is made
 * of**), then one section per mechanic in a fixed order (Lifesteal's are the mock-up's: Hearts;
 * When someone has no hearts left; Heart items; World and border), the roles and the lobby when
 * the game has them, **Players and rounds**, and **Add something to this game**. Every section
 * ends with its More options; with all of them open, every field of the game can be changed here.
 *
 * The Studio focuses a field itself (`handlesFocus`): the hub's Areas tab opens the game at a
 * place (`/lobby/spawn`, a base's bed, a generator, a shop, the border's centre) and its Teams
 * tab at a role; a field kept in More options is shown in the main area while it is asked for.
 * The hub's Lobby tab shows the lobby's section alone (`useHub().part`).
 *
 * @packageDocumentation
 */

import { Gamepad2, Play, X } from 'lucide-react';
import { type ComponentType, type RefObject, useEffect, useRef, useState } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { roundScriptFor } from '../../gamehub/rounds';
import { useHub } from '../../gamehub/tabs/shared/hub-context';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import { AddSomething } from './game-sections/AddSomething';
import { BorderSection } from './game-sections/BorderSection';
import { CheckpointsSection } from './game-sections/CheckpointsSection';
import { DisguiseSection } from './game-sections/DisguiseSection';
import { EliminationSection } from './game-sections/EliminationSection';
import { FallOutSection } from './game-sections/FallOutSection';
import { FlagSection } from './game-sections/FlagSection';
import { FloorSection } from './game-sections/FloorSection';
import {
  FocusContext,
  type GameParts,
  gameParts,
  type MechanicProps,
} from './game-sections/fields';
import { GeneratorsSection } from './game-sections/GeneratorsSection';
import { GraceSection } from './game-sections/GraceSection';
import {
  gameNameOf,
  gameTypeSentence,
  gameTypeWords,
  type MechanicType,
  mechanicsOf,
} from './game-sections/game-model';
import { HeadStartSection } from './game-sections/HeadStartSection';
import { HealingSection } from './game-sections/HealingSection';
import { HeartItemsSection, HeartsSection, HeartsZeroSection } from './game-sections/HeartsSection';
import { HillSection } from './game-sections/HillSection';
import { KitChoiceSection } from './game-sections/KitChoiceSection';
import { KitOnSection } from './game-sections/KitOnSection';
import { LobbySection } from './game-sections/LobbySection';
import { LootRefillSection } from './game-sections/LootRefillSection';
import { LISTED as MAGIC_BLOCK_LISTED, MagicBlockSection } from './game-sections/MagicBlockSection';
import { MinesSection } from './game-sections/MinesSection';
import { OwnIslandsSection } from './game-sections/OwnIslandsSection';
import { MECHANIC_OFFERED } from './game-sections/offered';
import { PlotsSection } from './game-sections/PlotsSection';
import { RanksSection } from './game-sections/RanksSection';
import { RolesSection } from './game-sections/RolesSection';
import { RoundSection } from './game-sections/RoundSection';
import { RoundView } from './game-sections/RoundView';
import { SecretRolesSection } from './game-sections/SecretRolesSection';
import { SellingSection } from './game-sections/SellingSection';
import { SeriesSection } from './game-sections/SeriesSection';
import { ShopSection } from './game-sections/ShopSection';
import { StartSpotsSection } from './game-sections/StartSpotsSection';
import { TeamBaseSection } from './game-sections/TeamBaseSection';
import { ThemesSection } from './game-sections/ThemesSection';
import { TrackerSection } from './game-sections/TrackerSection';
import { VanishingFloorSection } from './game-sections/VanishingFloorSection';
import { VotingSection } from './game-sections/VotingSection';
import { LISTED as WORLD_LISTED, WorldSection } from './game-sections/WorldSection';
import { textOf } from './games-model';
import { GamesStudioShell } from './shell';

/**
 * Each mechanic's sections, in order. Batch 2's (B741) and batch 3's (B881) are offered by **Add something to this
 * game** once their section file lists them ({@link MECHANIC_OFFERED}); a game that has one anyway
 * shows its section, so nothing in its data is hidden.
 */
const MECHANIC_VIEWS: Readonly<Record<MechanicType, readonly ComponentType<MechanicProps>[]>> = {
  hearts: [HeartsSection, HeartsZeroSection, HeartItemsSection],
  tracker: [TrackerSection],
  head_start: [HeadStartSection],
  elimination: [EliminationSection],
  fall_out: [FallOutSection],
  floor: [FloorSection],
  team_base: [TeamBaseSection],
  generators: [GeneratorsSection],
  shop: [ShopSection],
  border: [BorderSection],
  kit_on: [KitOnSection],
  start_spots: [StartSpotsSection],
  loot_refill: [LootRefillSection],
  grace: [GraceSection],
  healing: [HealingSection],
  vanishing_floor: [VanishingFloorSection],
  checkpoints: [CheckpointsSection],
  secret_roles: [SecretRolesSection],
  disguise: [DisguiseSection],
  plots: [PlotsSection],
  themes: [ThemesSection],
  voting: [VotingSection],
  flag: [FlagSection],
  hill: [HillSection],
  series: [SeriesSection],
  kit_choice: [KitChoiceSection],
  mines: [MinesSection],
  selling: [SellingSection],
  ranks: [RanksSection],
  own_islands: [OwnIslandsSection],
};

/** The local storage key of the game types whose New here? was dismissed. */
export const GAME_NEW_HERE_KEY = 'msm.game-studio-new-here.v1';

function dismissedTypes(): string[] {
  try {
    const parsed = JSON.parse(
      globalThis.localStorage?.getItem(GAME_NEW_HERE_KEY) ?? '[]',
    ) as unknown;
    return Array.isArray(parsed) ? parsed.filter((one) => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

/** **New here?** for the game's type, until **Got it**. */
function NewHere(props: { type: string }) {
  const [dismissed, setDismissed] = useState(() => dismissedTypes().includes(props.type));
  if (dismissed) return null;
  return (
    <aside
      aria-label="New here?"
      data-testid="game-new-here"
      className="flex items-start gap-2 rounded border border-accent/40 bg-note px-2 py-1.5 text-sm"
    >
      <b className="shrink-0">New here?</b>
      <span className="flex-1">{gameTypeWords(props.type).newHere}</span>
      <button
        type="button"
        className="inline-flex min-h-[24px] shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted hover:bg-bg hover:text-text"
        data-testid="game-new-here-dismiss"
        onClick={() => {
          setDismissed(true);
          try {
            const types = new Set(dismissedTypes());
            types.add(props.type);
            globalThis.localStorage?.setItem(GAME_NEW_HERE_KEY, JSON.stringify([...types].sort()));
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

/** The element under `root` showing `pointer`: the closest place first. */
function placeFor(root: HTMLElement, pointer: string): HTMLElement | undefined {
  let best: HTMLElement | undefined;
  let length = -1;
  for (const node of root.querySelectorAll<HTMLElement>('[data-pointer]')) {
    const at = node.dataset.pointer ?? '';
    const covers = at === pointer || pointer.startsWith(`${at}/`);
    if (covers && at.length > length) {
      best = node;
      length = at.length;
    }
  }
  return best;
}

/** Scrolls to the place asked for and focuses its first control; see the module comment. */
function useFocusPlace(studio: StudioProps): {
  root: RefObject<HTMLDivElement | null>;
  asked: string | null;
} {
  const { focusPointer, onFocused } = studio;
  const root = useRef<HTMLDivElement | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (focusPointer === null) return;
    if (asked !== focusPointer) {
      setAsked(focusPointer);
      return;
    }
    const node = root.current === null ? undefined : placeFor(root.current, focusPointer);
    if (node !== undefined) {
      node.scrollIntoView?.({ block: 'center' });
      node.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    }
    onFocused();
  }, [focusPointer, asked, onFocused]);
  return { root, asked };
}

/** The game's heading: its name, its type's sentence and the hub's buttons. */
function Heading(props: { parts: GameParts }) {
  const hub = useHub();
  const type = textOf(props.parts.game.type) || 'custom';
  const words = gameTypeWords(type);
  // The type's sentence is its library entry's (B1498), as the catalogue and Home say it.
  const sentence = gameTypeSentence(type, hub.library?.starters);
  return (
    <header className="flex flex-col gap-1" data-testid="game-header">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 font-semibold text-lg" data-testid="game-heading">
          {gameNameOf(props.parts.game)}
        </h2>
        {hub.actions.onTryIt !== undefined && (
          <button
            type="button"
            className={buttonClass}
            data-testid="game-try-it"
            onClick={hub.actions.onTryIt}
          >
            <Play size={14} aria-hidden />
            Try it
          </button>
        )}
        {hub.actions.onPlayMyGame !== undefined && (
          <button
            type="button"
            className={buttonClass}
            data-testid="game-play-my-game"
            onClick={hub.actions.onPlayMyGame}
          >
            <Gamepad2 size={14} aria-hidden />
            Play my game
          </button>
        )}
      </div>
      <p className="text-sm" data-testid="game-sentence">
        {sentence === '' ? '' : `${sentence} `}
        {words.round || roundScriptFor(type) !== undefined
          ? 'Change any part below; the live view plays a round as you edit.'
          : 'Change any part below.'}
      </p>
    </header>
  );
}

/** The Game Studio. */
export default function GameStudio(props: StudioProps) {
  const hub = useHub();
  const parts = gameParts(props);
  const { root, asked } = useFocusPlace(props);
  const lobbyOnly = hub.part === 'lobby';
  const mechanics = mechanicsOf(parts.game);
  const hasRoles = Array.isArray(parts.game.roles) && parts.game.roles.length > 0;
  return (
    <FocusContext.Provider value={asked}>
      <div ref={root} className="contents">
        <GamesStudioShell studio={props} label="Game Studio" testId="game">
          {lobbyOnly ? (
            <LobbySection parts={parts} />
          ) : (
            <>
              <Heading parts={parts} />
              <NewHere type={textOf(parts.game.type) || 'custom'} />
              <Section
                title="A round, played as you edit"
                testId="game-live"
                why="Practice players play your game; it plays again after every change."
              >
                <RoundView project={props.project} game={props.element} target={props.target} />
              </Section>
              {/* Skyblock's and One block's own parts (B887), each once its file lists it. */}
              {WORLD_LISTED && <WorldSection parts={parts} />}
              {MAGIC_BLOCK_LISTED && <MagicBlockSection parts={parts} />}
              {mechanics.flatMap((mechanic) =>
                MECHANIC_VIEWS[mechanic.type].map((View, n) => (
                  <View key={`${mechanic.type}-${n}`} parts={parts} mechanic={mechanic} />
                )),
              )}
              {(hasRoles || asked?.startsWith('/roles') === true) && <RolesSection parts={parts} />}
              {parts.game.lobby !== undefined && <LobbySection parts={parts} />}
              <RoundSection parts={parts} />
              <AddSomething parts={parts} />
            </>
          )}
        </GamesStudioShell>
      </div>
    </FocusContext.Provider>
  );
}
